import type {
  AnswerKey,
  AppSettings,
  Assessment,
  BaseEntity,
  ClassSection,
  Competency,
  CompetencyStatus,
  Gender,
  GradingProfile,
  LessonPlan,
  LessonPlanProcedures,
  LessonPlanStatus,
  LessonPlanType,
  Quarter,
  ScanItemStatus,
  ScanQueueItem,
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

/**
 * Re-numbers all active students in a class 1..N alphabetically by Last Name, First Name.
 */
export async function renumberStudentsAlphabetically(classId: string): Promise<Student[]> {
  const active = await db.students
    .where('classId')
    .equals(classId)
    .filter((s) => s.deletedAt === null)
    .toArray();

  active.sort((a, b) => {
    const lastCmp = a.lastName.localeCompare(b.lastName, undefined, { sensitivity: 'base' });
    if (lastCmp !== 0) return lastCmp;
    return a.firstName.localeCompare(b.firstName, undefined, { sensitivity: 'base' });
  });

  const now = nowIso();
  const toUpdate: Student[] = [];
  active.forEach((student, idx) => {
    const expectedNumber = idx + 1;
    if (student.studentNumber !== expectedNumber) {
      student.studentNumber = expectedNumber;
      student.updatedAt = now;
      toUpdate.push(student);
    }
  });

  if (toUpdate.length > 0) {
    await db.students.bulkPut(toUpdate);
  }

  return active;
}

export async function addStudent(data: CreateStudentInput): Promise<Student> {
  return db.transaction('rw', db.students, async () => {
    const now = nowIso();
    const created: Student = {
      ...createBaseMeta(now),
      classId: data.classId,
      lrn: data.lrn ?? '',
      lastName: data.lastName,
      firstName: data.firstName,
      middleInitial: data.middleInitial ?? '',
      gender: data.gender,
      studentNumber: data.studentNumber ?? 0,
      notes: data.notes ?? '',
    };
    await db.students.add(created);
    const renumbered = await renumberStudentsAlphabetically(data.classId);
    return renumbered.find((s) => s.id === created.id) ?? created;
  });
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
    const updatedById = new Map<string, Student>();
    for (const cid of classIds) {
      const renumbered = await renumberStudentsAlphabetically(cid);
      for (const s of renumbered) {
        updatedById.set(s.id, s);
      }
    }
    return createdList.map((c) => updatedById.get(c.id) ?? c);
  });
}

export async function updateStudent(
  id: string,
  patch: Partial<Omit<Student, keyof BaseEntity>>,
): Promise<Student> {
  return db.transaction('rw', db.students, async () => {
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
    const renumbered = await renumberStudentsAlphabetically(updated.classId);
    return renumbered.find((s) => s.id === updated.id) ?? updated;
  });
}

export async function softDeleteStudent(id: string): Promise<void> {
  await db.transaction('rw', db.students, async () => {
    const existing = await db.students.get(id);
    const now = nowIso();
    await db.students.update(id, { deletedAt: now, updatedAt: now });
    if (existing) {
      await renumberStudentsAlphabetically(existing.classId);
    }
  });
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
    ...(data.subWeight !== undefined ? { subWeight: data.subWeight } : {}),
    ...(data.domainGroupId !== undefined ? { domainGroupId: data.domainGroupId } : {}),
    ...(data.domainGroupType !== undefined ? { domainGroupType: data.domainGroupType } : {}),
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

// ---------------------------------------------------------------------------
// Answer Keys (Phase 3)
// ---------------------------------------------------------------------------

export type CreateAnswerKeyInput = Omit<
  AnswerKey,
  keyof BaseEntity | 'assessmentId' | 'domainGroupId' | 'choiceCount' | 'totalPoints'
> & {
  assessmentId?: string | null;
  domainGroupId?: string | null;
  choiceCount?: 4 | 5;
  totalPoints?: number;
};

export async function createAnswerKey(data: CreateAnswerKeyInput): Promise<AnswerKey> {
  const now = nowIso();
  const items = data.items.map((item) => ({ ...item }));
  const totalPoints =
    data.totalPoints ?? items.reduce((sum, item) => sum + (Number(item.points) || 0), 0);
  const choiceCount = data.choiceCount ?? (items.some((item) => item.type === 'mcq5') ? 5 : 4);

  const created: AnswerKey = {
    ...createBaseMeta(now),
    classId: data.classId,
    assessmentId: data.assessmentId ?? null,
    ...(data.domainGroupId !== undefined ? { domainGroupId: data.domainGroupId } : {}),
    quarter: data.quarter,
    title: data.title,
    choiceCount,
    items,
    totalPoints,
  };
  await db.answerKeys.add(created);
  return created;
}

export async function updateAnswerKey(
  id: string,
  patch: Partial<Omit<AnswerKey, keyof BaseEntity>>,
): Promise<AnswerKey> {
  const existing = await db.answerKeys.get(id);
  if (!existing) {
    throw new Error(`AnswerKey "${id}" not found`);
  }

  const nextItems = patch.items ? patch.items.map((item) => ({ ...item })) : existing.items;
  const nextTotalPoints =
    patch.totalPoints !== undefined
      ? patch.totalPoints
      : patch.items
        ? nextItems.reduce((sum, item) => sum + (Number(item.points) || 0), 0)
        : existing.totalPoints;

  const updated: AnswerKey = {
    ...existing,
    ...patch,
    items: nextItems,
    totalPoints: nextTotalPoints,
    id: existing.id,
    createdAt: existing.createdAt,
    updatedAt: nowIso(),
  };
  await db.answerKeys.put(updated);
  return updated;
}

export async function softDeleteAnswerKey(id: string): Promise<void> {
  const now = nowIso();
  await db.answerKeys.update(id, { deletedAt: now, updatedAt: now });
}

// ---------------------------------------------------------------------------
// Scan Queue & Class Record Sync (Phase 3)
// ---------------------------------------------------------------------------

export type EnqueueScanItemInput = Omit<
  ScanQueueItem,
  | keyof BaseEntity
  | 'assessmentId'
  | 'studentId'
  | 'detectedStudentNumber'
  | 'detectedQuad'
  | 'entryMode'
  | 'aiNotes'
  | 'status'
  | 'syncedAt'
> & {
  assessmentId?: string | null;
  studentId?: string | null;
  detectedStudentNumber?: number | null;
  detectedQuad?: ScanQueueItem['detectedQuad'];
  entryMode?: 'omr' | 'manual' | 'vision_ai';
  aiNotes?: string;
  status?: ScanItemStatus;
  syncedAt?: string | null;
};

export async function enqueueScanItem(data: EnqueueScanItemInput): Promise<ScanQueueItem> {
  const now = nowIso();
  const created: ScanQueueItem = {
    ...createBaseMeta(now),
    classId: data.classId,
    answerKeyId: data.answerKeyId,
    assessmentId: data.assessmentId ?? null,
    studentId: data.studentId ?? null,
    detectedStudentNumber: data.detectedStudentNumber ?? null,
    detectedQuad: data.detectedQuad,
    entryMode: data.entryMode ?? 'omr',
    ...(data.aiNotes !== undefined ? { aiNotes: data.aiNotes } : {}),
    imageDataUrl: data.imageDataUrl,
    status: data.status ?? (data.flaggedCount > 0 ? 'needs_review' : 'graded'),
    answers: data.answers.map((a) => ({ ...a })),
    totalScore: data.totalScore,
    maxScore: data.maxScore,
    flaggedCount: data.flaggedCount,
    syncedAt: data.syncedAt ?? null,
  };
  await db.scanQueue.add(created);
  return created;
}

export async function updateScanItem(
  id: string,
  patch: Partial<Omit<ScanQueueItem, keyof BaseEntity>>,
): Promise<ScanQueueItem> {
  const existing = await db.scanQueue.get(id);
  if (!existing) {
    throw new Error(`ScanQueueItem "${id}" not found`);
  }

  const updated: ScanQueueItem = {
    ...existing,
    ...patch,
    answers: patch.answers ? patch.answers.map((a) => ({ ...a })) : existing.answers,
    id: existing.id,
    createdAt: existing.createdAt,
    updatedAt: nowIso(),
  };
  await db.scanQueue.put(updated);
  return updated;
}

export async function softDeleteScanItem(id: string): Promise<void> {
  const now = nowIso();
  await db.scanQueue.update(id, { deletedAt: now, updatedAt: now });
}

export async function syncScanItemToClassRecord(
  scanItemId: string,
  studentId: string,
  assessmentId: string,
): Promise<{ scanItem: ScanQueueItem; submission: Submission }> {
  return db.transaction('rw', [db.scanQueue, db.submissions], async () => {
    const now = nowIso();
    const scanItem = await db.scanQueue.get(scanItemId);
    if (!scanItem || scanItem.deletedAt !== null) {
      throw new Error(`ScanQueueItem "${scanItemId}" not found`);
    }

    const existingSub = await db.submissions
      .where('[assessmentId+studentId]')
      .equals([assessmentId, studentId])
      .filter((s) => s.deletedAt === null)
      .first();

    const scanMethod: Submission['scanMethod'] =
      scanItem.entryMode === 'manual'
        ? 'manual'
        : scanItem.entryMode === 'vision_ai'
          ? 'ai'
          : 'omr';

    let submission: Submission;
    if (existingSub) {
      submission = {
        ...existingSub,
        score: scanItem.totalScore,
        status: 'graded',
        scanMethod,
        updatedAt: now,
      };
      await db.submissions.put(submission);
    } else {
      submission = {
        ...createBaseMeta(now),
        assessmentId,
        studentId,
        score: scanItem.totalScore,
        status: 'graded',
        scanMethod,
      };
      await db.submissions.add(submission);
    }

    const updatedScanItem: ScanQueueItem = {
      ...scanItem,
      studentId,
      assessmentId,
      status: 'synced',
      syncedAt: now,
      updatedAt: now,
    };
    await db.scanQueue.put(updatedScanItem);

    return { scanItem: updatedScanItem, submission };
  });
}

export async function syncGmrcDomainScanItemToClassRecord(
  scanItemId: string,
  studentId: string,
  domainGroupId: string,
): Promise<{ scanItem: ScanQueueItem; submissions: Submission[] }> {
  const { computeDomainScoresFromScan } = await import('../lib/grading/gmrc');
  return db.transaction(
    'rw',
    [db.scanQueue, db.submissions, db.assessments, db.answerKeys],
    async () => {
      const now = nowIso();
      const scanItem = await db.scanQueue.get(scanItemId);
      if (!scanItem || scanItem.deletedAt !== null) {
        throw new Error(`ScanQueueItem "${scanItemId}" not found`);
      }

      const answerKey = await db.answerKeys.get(scanItem.answerKeyId);
      if (!answerKey || answerKey.deletedAt !== null) {
        throw new Error(`AnswerKey "${scanItem.answerKeyId}" not found`);
      }

      const groupAssessments = await db.assessments
        .where('classId')
        .equals(scanItem.classId)
        .filter(
          (a) => a.deletedAt === null && a.domainGroupId === domainGroupId,
        )
        .toArray();

      if (groupAssessments.length === 0) {
        throw new Error(`No domain assessments found for group "${domainGroupId}"`);
      }

      const groupType = groupAssessments[0].domainGroupType ?? 'ww';
      const domainScores = computeDomainScoresFromScan(
        answerKey.items,
        scanItem.answers,
        groupType,
      );

      const scanMethod: Submission['scanMethod'] =
        scanItem.entryMode === 'manual'
          ? 'manual'
          : scanItem.entryMode === 'vision_ai'
            ? 'ai'
            : 'omr';

      const submissions: Submission[] = [];
      let primaryAssessmentId = scanItem.assessmentId;

      for (const assessment of groupAssessments) {
        if (assessment.totalPoints <= 0) continue;
        if (!primaryAssessmentId) {
          primaryAssessmentId = assessment.id;
        }
        const domainScore =
          domainScores[assessment.categoryId as keyof typeof domainScores] ?? 0;

        const existingSub = await db.submissions
          .where('[assessmentId+studentId]')
          .equals([assessment.id, studentId])
          .filter((s) => s.deletedAt === null)
          .first();

        let submission: Submission;
        if (existingSub) {
          submission = {
            ...existingSub,
            score: domainScore,
            status: 'graded',
            scanMethod,
            updatedAt: now,
          };
          await db.submissions.put(submission);
        } else {
          submission = {
            ...createBaseMeta(now),
            assessmentId: assessment.id,
            studentId,
            score: domainScore,
            status: 'graded',
            scanMethod,
          };
          await db.submissions.add(submission);
        }
        submissions.push(submission);
      }

      const updatedScanItem: ScanQueueItem = {
        ...scanItem,
        studentId,
        assessmentId: primaryAssessmentId ?? groupAssessments[0].id,
        status: 'synced',
        syncedAt: now,
        updatedAt: now,
      };
      await db.scanQueue.put(updatedScanItem);

      return { scanItem: updatedScanItem, submissions };
    },
  );
}

// ---------------------------------------------------------------------------
// Competencies / MELCs (Phase 4)
// ---------------------------------------------------------------------------

export interface CreateCompetencyInput {
  classId: string;
  quarter: Quarter;
  code: string;
  title: string;
  domain?: string;
  weekLabel?: string;
  status?: CompetencyStatus;
  linkedAssessmentIds?: string[];
  notes?: string;
  orderIndex?: number;
}

export type BulkCompetencyItem = Omit<CreateCompetencyInput, 'classId' | 'quarter'>;

export async function createCompetency(
  data: CreateCompetencyInput,
): Promise<Competency> {
  return db.transaction('rw', db.competencies, async () => {
    const now = nowIso();
    let orderIndex = data.orderIndex;
    if (orderIndex === undefined) {
      const existing = await db.competencies
        .where('[classId+quarter]')
        .equals([data.classId, data.quarter])
        .filter((c) => c.deletedAt === null)
        .toArray();
      orderIndex = existing.reduce((max, c) => Math.max(max, c.orderIndex), -1) + 1;
    }

    const created: Competency = {
      ...createBaseMeta(now),
      classId: data.classId,
      quarter: data.quarter,
      code: data.code.trim(),
      title: data.title.trim(),
      domain: data.domain ?? '',
      weekLabel: data.weekLabel ?? '',
      status: data.status ?? 'planned',
      linkedAssessmentIds: data.linkedAssessmentIds ? [...data.linkedAssessmentIds] : [],
      notes: data.notes ?? '',
      orderIndex,
    };
    await db.competencies.add(created);
    return created;
  });
}

export async function bulkCreateCompetencies(
  classId: string,
  quarter: Quarter,
  items: BulkCompetencyItem[],
  options?: { skipDuplicateCodes?: boolean },
): Promise<Competency[]> {
  if (items.length === 0) {
    return [];
  }

  return db.transaction('rw', db.competencies, async () => {
    const now = nowIso();
    const existing = await db.competencies
      .where('[classId+quarter]')
      .equals([classId, quarter])
      .filter((c) => c.deletedAt === null)
      .toArray();

    let nextOrderIndex = existing.reduce((max, c) => Math.max(max, c.orderIndex), -1) + 1;
    const skipDuplicates = options?.skipDuplicateCodes ?? false;
    const seenCodes = new Set(
      existing
        .map((c) => c.code.trim().toUpperCase())
        .filter((code) => code.length > 0),
    );

    const createdList: Competency[] = [];
    for (const item of items) {
      const trimmedCode = item.code.trim();
      const normalizedCode = trimmedCode.toUpperCase();
      if (skipDuplicates && normalizedCode.length > 0 && seenCodes.has(normalizedCode)) {
        continue;
      }
      if (normalizedCode.length > 0) {
        seenCodes.add(normalizedCode);
      }

      const orderIndex = item.orderIndex ?? nextOrderIndex++;
      createdList.push({
        ...createBaseMeta(now),
        classId,
        quarter,
        code: trimmedCode,
        title: item.title.trim(),
        domain: item.domain ?? '',
        weekLabel: item.weekLabel ?? '',
        status: item.status ?? 'planned',
        linkedAssessmentIds: item.linkedAssessmentIds ? [...item.linkedAssessmentIds] : [],
        notes: item.notes ?? '',
        orderIndex,
      });
    }

    if (createdList.length > 0) {
      await db.competencies.bulkAdd(createdList);
    }
    return createdList;
  });
}

export async function updateCompetency(
  id: string,
  patch: Partial<Omit<Competency, keyof BaseEntity>>,
): Promise<Competency> {
  const existing = await db.competencies.get(id);
  if (!existing) {
    throw new Error(`Competency "${id}" not found`);
  }

  const updated: Competency = {
    ...existing,
    ...patch,
    code: patch.code !== undefined ? patch.code.trim() : existing.code,
    title: patch.title !== undefined ? patch.title.trim() : existing.title,
    linkedAssessmentIds: patch.linkedAssessmentIds
      ? [...patch.linkedAssessmentIds]
      : existing.linkedAssessmentIds,
    id: existing.id,
    createdAt: existing.createdAt,
    updatedAt: nowIso(),
  };
  await db.competencies.put(updated);
  return updated;
}

export async function softDeleteCompetency(id: string): Promise<void> {
  const now = nowIso();
  await db.competencies.update(id, { deletedAt: now, updatedAt: now });
}

// ---------------------------------------------------------------------------
// Lesson Plans — DLL / DLP (Phase 4)
// ---------------------------------------------------------------------------

export interface CreateLessonPlanInput {
  classId: string;
  quarter: Quarter;
  planType: LessonPlanType;
  title: string;
  weekLabel?: string;
  teachingDate?: string;
  competencyIds?: string[];
  contentStandards?: string;
  performanceStandards?: string;
  learningObjectives?: string;
  contentTopic?: string;
  learningResources?: string;
  procedures?: Partial<LessonPlanProcedures>;
  remarks?: string;
  reflection?: string;
  status?: LessonPlanStatus;
}

function normalizeLessonProcedures(
  partial?: Partial<LessonPlanProcedures>,
): LessonPlanProcedures {
  return {
    review: partial?.review ?? '',
    motivation: partial?.motivation ?? '',
    presentation: partial?.presentation ?? '',
    discussion: partial?.discussion ?? '',
    application: partial?.application ?? '',
    generalization: partial?.generalization ?? '',
    evaluation: partial?.evaluation ?? '',
    assignment: partial?.assignment ?? '',
  };
}

export async function createLessonPlan(
  data: CreateLessonPlanInput,
): Promise<LessonPlan> {
  const now = nowIso();
  const created: LessonPlan = {
    ...createBaseMeta(now),
    classId: data.classId,
    quarter: data.quarter,
    planType: data.planType,
    title: data.title.trim(),
    weekLabel: data.weekLabel ?? '',
    teachingDate: data.teachingDate ?? '',
    competencyIds: data.competencyIds ? [...data.competencyIds] : [],
    contentStandards: data.contentStandards ?? '',
    performanceStandards: data.performanceStandards ?? '',
    learningObjectives: data.learningObjectives ?? '',
    contentTopic: data.contentTopic ?? '',
    learningResources: data.learningResources ?? '',
    procedures: normalizeLessonProcedures(data.procedures),
    remarks: data.remarks ?? '',
    reflection: data.reflection ?? '',
    status: data.status ?? 'draft',
  };
  await db.lessonPlans.add(created);
  return created;
}

export async function updateLessonPlan(
  id: string,
  patch: Partial<Omit<LessonPlan, keyof BaseEntity>>,
): Promise<LessonPlan> {
  const existing = await db.lessonPlans.get(id);
  if (!existing) {
    throw new Error(`LessonPlan "${id}" not found`);
  }

  const updated: LessonPlan = {
    ...existing,
    ...patch,
    title: patch.title !== undefined ? patch.title.trim() : existing.title,
    competencyIds: patch.competencyIds
      ? [...patch.competencyIds]
      : existing.competencyIds,
    procedures: patch.procedures
      ? { ...existing.procedures, ...patch.procedures }
      : existing.procedures,
    id: existing.id,
    createdAt: existing.createdAt,
    updatedAt: nowIso(),
  };
  await db.lessonPlans.put(updated);
  return updated;
}

export async function duplicateLessonPlan(id: string): Promise<LessonPlan> {
  const existing = await db.lessonPlans.get(id);
  if (!existing || existing.deletedAt !== null) {
    throw new Error(`LessonPlan "${id}" not found`);
  }

  const now = nowIso();
  const duplicated: LessonPlan = {
    ...createBaseMeta(now),
    classId: existing.classId,
    quarter: existing.quarter,
    planType: existing.planType,
    title: `${existing.title} (Copy)`,
    weekLabel: existing.weekLabel,
    teachingDate: existing.teachingDate,
    competencyIds: [...existing.competencyIds],
    contentStandards: existing.contentStandards,
    performanceStandards: existing.performanceStandards,
    learningObjectives: existing.learningObjectives,
    contentTopic: existing.contentTopic,
    learningResources: existing.learningResources,
    procedures: { ...existing.procedures },
    remarks: existing.remarks,
    reflection: existing.reflection,
    status: 'draft',
  };
  await db.lessonPlans.add(duplicated);
  return duplicated;
}

export async function softDeleteLessonPlan(id: string): Promise<void> {
  const now = nowIso();
  await db.lessonPlans.update(id, { deletedAt: now, updatedAt: now });
}
