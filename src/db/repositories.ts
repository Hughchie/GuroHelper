import type {
  AppSettings,
  Assessment,
  BaseEntity,
  ClassSection,
  Gender,
  GradingProfile,
  Quarter,
  SchoolProfile,
  Student,
  Submission,
} from '../types/models';
import { createDefaultAppSettings, db, seedDefaultData } from './database';

function nowIso(): string {
  return new Date().toISOString();
}

function createBaseMeta(now = nowIso()): BaseEntity {
  return {
    id: crypto.randomUUID(),
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
    syncStatus: 'local',
  };
}

// ---------------------------------------------------------------------------
// App Settings
// ---------------------------------------------------------------------------

export async function getOrInitSettings(): Promise<AppSettings> {
  const existing = await db.appSettings.get('singleton');
  if (existing) {
    return existing;
  }

  await seedDefaultData();
  const seeded = await db.appSettings.get('singleton');
  if (seeded) {
    return seeded;
  }

  const fallback = createDefaultAppSettings();
  await db.appSettings.put(fallback);
  return fallback;
}

export async function updateSettings(
  patch: Partial<Omit<AppSettings, 'id'>>,
): Promise<AppSettings> {
  return db.transaction('rw', db.appSettings, async () => {
    const current = (await db.appSettings.get('singleton')) ?? createDefaultAppSettings();
    const updated: AppSettings = {
      ...current,
      ...patch,
      id: 'singleton',
      updatedAt: nowIso(),
    };
    await db.appSettings.put(updated);
    return updated;
  });
}

// ---------------------------------------------------------------------------
// School Profile
// ---------------------------------------------------------------------------

export type SaveSchoolProfileInput = Omit<SchoolProfile, keyof BaseEntity> & {
  id?: string;
};

export async function saveSchoolProfile(
  data: SaveSchoolProfileInput,
): Promise<SchoolProfile> {
  const now = nowIso();
  const existing = data.id
    ? await db.schoolProfiles.get(data.id)
    : await db.schoolProfiles.filter((p) => p.deletedAt === null).first();

  if (existing) {
    const updated: SchoolProfile = {
      ...existing,
      schoolName: data.schoolName,
      schoolId: data.schoolId,
      region: data.region,
      division: data.division,
      schoolYear: data.schoolYear,
      teacherName: data.teacherName,
      deletedAt: null,
      updatedAt: now,
    };
    await db.schoolProfiles.put(updated);
    return updated;
  }

  const created: SchoolProfile = {
    ...createBaseMeta(now),
    schoolName: data.schoolName,
    schoolId: data.schoolId,
    region: data.region,
    division: data.division,
    schoolYear: data.schoolYear,
    teacherName: data.teacherName,
  };
  await db.schoolProfiles.add(created);
  return created;
}

// ---------------------------------------------------------------------------
// Classes
// ---------------------------------------------------------------------------

export type CreateClassInput = Omit<ClassSection, keyof BaseEntity | 'name' | 'currentQuarter'> & {
  name?: string;
  currentQuarter?: Quarter;
};

export async function createClass(data: CreateClassInput): Promise<ClassSection> {
  const now = nowIso();
  const created: ClassSection = {
    ...createBaseMeta(now),
    name: data.name ?? `Grade ${data.gradeLevel} - ${data.section}`,
    gradeLevel: data.gradeLevel,
    section: data.section,
    subject: data.subject,
    schoolYear: data.schoolYear,
    gradingProfileId: data.gradingProfileId,
    currentQuarter: data.currentQuarter ?? 1,
  };
  await db.classes.add(created);
  return created;
}

export async function updateClass(
  id: string,
  patch: Partial<Omit<ClassSection, keyof BaseEntity>>,
): Promise<ClassSection> {
  const existing = await db.classes.get(id);
  if (!existing) {
    throw new Error(`ClassSection "${id}" not found`);
  }

  const updated: ClassSection = {
    ...existing,
    ...patch,
    id: existing.id,
    createdAt: existing.createdAt,
    updatedAt: nowIso(),
  };
  await db.classes.put(updated);
  return updated;
}

export async function softDeleteClass(id: string): Promise<void> {
  const now = nowIso();
  await db.transaction('rw', [db.classes, db.appSettings], async () => {
    const existing = await db.classes.get(id);
    if (existing && existing.deletedAt === null) {
      await db.classes.update(id, { deletedAt: now, updatedAt: now });
    }

    const settings = await db.appSettings.get('singleton');
    if (settings && settings.activeClassId === id) {
      await db.appSettings.update('singleton', {
        activeClassId: null,
        updatedAt: now,
      });
    }
  });
}

// ---------------------------------------------------------------------------
// Students
// ---------------------------------------------------------------------------

export interface CreateStudentInput {
  classId: string;
  lrn?: string;
  lastName: string;
  firstName: string;
  middleInitial?: string;
  gender: Gender;
  studentNumber?: number;
  notes?: string;
}

export async function addStudent(data: CreateStudentInput): Promise<Student> {
  const now = nowIso();
  let studentNumber = data.studentNumber;
  if (studentNumber === undefined) {
    const existing = await db.students
      .where('classId')
      .equals(data.classId)
      .filter((s) => s.deletedAt === null)
      .toArray();
    studentNumber = existing.reduce((max, s) => Math.max(max, s.studentNumber || 0), 0) + 1;
  }

  const created: Student = {
    ...createBaseMeta(now),
    classId: data.classId,
    lrn: data.lrn ?? '',
    lastName: data.lastName,
    firstName: data.firstName,
    middleInitial: data.middleInitial ?? '',
    gender: data.gender,
    studentNumber,
    notes: data.notes ?? '',
  };
  await db.students.add(created);
  return created;
}

export type BulkStudentItem = Omit<CreateStudentInput, 'classId'>;

export async function bulkAddStudents(
  classId: string,
  students: BulkStudentItem[],
): Promise<Student[]>;
export async function bulkAddStudents(
  students: CreateStudentInput[],
): Promise<Student[]>;
export async function bulkAddStudents(
  classIdOrStudents: string | CreateStudentInput[],
  maybeStudents?: BulkStudentItem[],
): Promise<Student[]> {
  const items: CreateStudentInput[] =
    typeof classIdOrStudents === 'string'
      ? (maybeStudents ?? []).map((item) => ({ ...item, classId: classIdOrStudents }))
      : classIdOrStudents;

  if (items.length === 0) {
    return [];
  }

  return db.transaction('rw', db.students, async () => {
    const now = nowIso();
    const maxByClass = new Map<string, number>();
    const classIds = Array.from(new Set(items.map((i) => i.classId)));

    for (const cid of classIds) {
      const existing = await db.students
        .where('classId')
        .equals(cid)
        .filter((s) => s.deletedAt === null)
        .toArray();
      const maxNum = existing.reduce((max, s) => Math.max(max, s.studentNumber || 0), 0);
      maxByClass.set(cid, maxNum);
    }

    const createdList: Student[] = items.map((item) => {
      let studentNumber = item.studentNumber;
      if (studentNumber === undefined) {
        const nextNum = (maxByClass.get(item.classId) ?? 0) + 1;
        maxByClass.set(item.classId, nextNum);
        studentNumber = nextNum;
      }

      return {
        ...createBaseMeta(now),
        classId: item.classId,
        lrn: item.lrn ?? '',
        lastName: item.lastName,
        firstName: item.firstName,
        middleInitial: item.middleInitial ?? '',
        gender: item.gender,
        studentNumber,
        notes: item.notes ?? '',
      };
    });

    await db.students.bulkAdd(createdList);
    return createdList;
  });
}

export async function updateStudent(
  id: string,
  patch: Partial<Omit<Student, keyof BaseEntity>>,
): Promise<Student> {
  const existing = await db.students.get(id);
  if (!existing) {
    throw new Error(`Student "${id}" not found`);
  }

  const updated: Student = {
    ...existing,
    ...patch,
    id: existing.id,
    createdAt: existing.createdAt,
    updatedAt: nowIso(),
  };
  await db.students.put(updated);
  return updated;
}

export async function softDeleteStudent(id: string): Promise<void> {
  const now = nowIso();
  await db.students.update(id, { deletedAt: now, updatedAt: now });
}

// ---------------------------------------------------------------------------
// Assessments
// ---------------------------------------------------------------------------

export type CreateAssessmentInput = Omit<Assessment, keyof BaseEntity | 'orderIndex'> & {
  orderIndex?: number;
};

export async function createAssessment(
  data: CreateAssessmentInput,
): Promise<Assessment> {
  const now = nowIso();
  let orderIndex = data.orderIndex;
  if (orderIndex === undefined) {
    const existing = await db.assessments
      .where('[classId+quarter]')
      .equals([data.classId, data.quarter])
      .filter((a) => a.deletedAt === null)
      .toArray();
    orderIndex = existing.reduce((max, a) => Math.max(max, a.orderIndex), -1) + 1;
  }

  const created: Assessment = {
    ...createBaseMeta(now),
    classId: data.classId,
    quarter: data.quarter,
    categoryId: data.categoryId,
    title: data.title,
    date: data.date,
    totalPoints: data.totalPoints,
    orderIndex,
  };
  await db.assessments.add(created);
  return created;
}

export async function updateAssessment(
  id: string,
  patch: Partial<Omit<Assessment, keyof BaseEntity>>,
): Promise<Assessment> {
  const existing = await db.assessments.get(id);
  if (!existing) {
    throw new Error(`Assessment "${id}" not found`);
  }

  const updated: Assessment = {
    ...existing,
    ...patch,
    id: existing.id,
    createdAt: existing.createdAt,
    updatedAt: nowIso(),
  };
  await db.assessments.put(updated);
  return updated;
}

export async function softDeleteAssessment(id: string): Promise<void> {
  const now = nowIso();
  await db.assessments.update(id, { deletedAt: now, updatedAt: now });
}

// ---------------------------------------------------------------------------
// Submissions
// ---------------------------------------------------------------------------

export interface UpsertSubmissionInput {
  assessmentId: string;
  studentId: string;
  score: number | null;
  status: Submission['status'];
  scanMethod?: Submission['scanMethod'];
}

export async function upsertSubmission(
  data: UpsertSubmissionInput,
): Promise<Submission> {
  return db.transaction('rw', db.submissions, async () => {
    const now = nowIso();
    const existing = await db.submissions
      .where('[assessmentId+studentId]')
      .equals([data.assessmentId, data.studentId])
      .filter((s) => s.deletedAt === null)
      .first();

    if (existing) {
      const updated: Submission = {
        ...existing,
        score: data.score,
        status: data.status,
        scanMethod: data.scanMethod ?? existing.scanMethod,
        updatedAt: now,
      };
      await db.submissions.put(updated);
      return updated;
    }

    const created: Submission = {
      ...createBaseMeta(now),
      assessmentId: data.assessmentId,
      studentId: data.studentId,
      score: data.score,
      status: data.status,
      scanMethod: data.scanMethod ?? 'manual',
    };
    await db.submissions.add(created);
    return created;
  });
}

// ---------------------------------------------------------------------------
// Grading Profiles
// ---------------------------------------------------------------------------

export type CreateGradingProfileInput = Omit<GradingProfile, keyof BaseEntity | 'isPreset'> & {
  isPreset?: boolean;
};

export async function createGradingProfile(
  data: CreateGradingProfileInput,
): Promise<GradingProfile> {
  const now = nowIso();
  const created: GradingProfile = {
    ...createBaseMeta(now),
    name: data.name,
    isPreset: data.isPreset ?? false,
    presetKey: data.presetKey,
    mode: data.mode,
    categories: data.categories.map((cat) => ({ ...cat })),
    formulaExpression: data.formulaExpression,
    transmutationMode: data.transmutationMode,
    customBrackets: data.customBrackets?.map((b) => ({ ...b })),
    passingGrade: data.passingGrade,
  };
  await db.gradingProfiles.add(created);
  return created;
}

export async function updateGradingProfile(
  id: string,
  patch: Partial<Omit<GradingProfile, keyof BaseEntity>>,
): Promise<GradingProfile> {
  const existing = await db.gradingProfiles.get(id);
  if (!existing) {
    throw new Error(`GradingProfile "${id}" not found`);
  }

  const updated: GradingProfile = {
    ...existing,
    ...patch,
    id: existing.id,
    createdAt: existing.createdAt,
    updatedAt: nowIso(),
  };
  await db.gradingProfiles.put(updated);
  return updated;
}

export async function softDeleteGradingProfile(id: string): Promise<void> {
  const now = nowIso();
  await db.gradingProfiles.update(id, { deletedAt: now, updatedAt: now });
}
