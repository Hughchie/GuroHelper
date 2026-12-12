import { createDefaultAiSettings, createDefaultAppSettings, db } from '../../db/database';
import { DEFAULT_GRADING_PRESETS } from '../grading/presets';
import type {
  AnswerKey,
  AppSettings,
  Assessment,
  ClassSection,
  Competency,
  GradingProfile,
  LessonPlan,
  ScanQueueItem,
  SchoolProfile,
  Student,
  Submission,
} from '../../types/models';

export const BACKUP_APP_ID = 'GuroHelper';
export const BACKUP_SCHEMA_VERSION = 1;

export interface BackupTableData {
  schoolProfiles: SchoolProfile[];
  appSettings: AppSettings[];
  gradingProfiles: GradingProfile[];
  classes: ClassSection[];
  students: Student[];
  assessments: Assessment[];
  submissions: Submission[];
  answerKeys?: AnswerKey[];
  scanQueue?: ScanQueueItem[];
  competencies?: Competency[];
  lessonPlans?: LessonPlan[];
}

export interface GuroHelperBackup {
  app: typeof BACKUP_APP_ID;
  schemaVersion: number;
  exportedAt: string;
  data: BackupTableData;
}

export interface BackupSummary {
  exportedAt: string;
  schoolProfiles: number;
  classes: number;
  students: number;
  assessments: number;
  submissions: number;
  customGradingProfiles: number;
  answerKeys: number;
  scanQueue: number;
  competencies: number;
  lessonPlans: number;
  totalRecords: number;
}

export type BackupValidationResult =
  | { ok: true; backup: GuroHelperBackup; summary: BackupSummary }
  | { ok: false; error: string };

export type RestoreMode = 'merge' | 'replace';

export interface RestoreResult {
  mode: RestoreMode;
  schoolProfiles: number;
  classes: number;
  students: number;
  assessments: number;
  submissions: number;
  customGradingProfiles: number;
  answerKeys: number;
  scanQueue: number;
  competencies: number;
  lessonPlans: number;
  restoredSettings: AppSettings;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function hasStringId(value: unknown): value is { id: string } {
  return isRecord(value) && typeof value.id === 'string' && value.id.length > 0;
}

function isActiveRecord(record: { deletedAt?: string | null }): boolean {
  return record.deletedAt === null || record.deletedAt === undefined;
}

function summarizeTables(data: BackupTableData, exportedAt: string): BackupSummary {
  const schoolProfiles = data.schoolProfiles.filter(isActiveRecord).length;
  const classes = data.classes.filter(isActiveRecord).length;
  const students = data.students.filter(isActiveRecord).length;
  const assessments = data.assessments.filter(isActiveRecord).length;
  const submissions = data.submissions.filter(isActiveRecord).length;
  const customGradingProfiles = data.gradingProfiles.filter(
    (p) => isActiveRecord(p) && !p.isPreset,
  ).length;
  const answerKeys = (data.answerKeys ?? []).filter(isActiveRecord).length;
  const scanQueue = (data.scanQueue ?? []).filter(isActiveRecord).length;
  const competencies = (data.competencies ?? []).filter(isActiveRecord).length;
  const lessonPlans = (data.lessonPlans ?? []).filter(isActiveRecord).length;

  return {
    exportedAt,
    schoolProfiles,
    classes,
    students,
    assessments,
    submissions,
    customGradingProfiles,
    answerKeys,
    scanQueue,
    competencies,
    lessonPlans,
    totalRecords:
      schoolProfiles +
      classes +
      students +
      assessments +
      submissions +
      customGradingProfiles +
      answerKeys +
      scanQueue +
      competencies +
      lessonPlans,
  };
}

/**
 * Reads all Dexie tables inside a read transaction and builds a versioned backup object.
 */
export async function createBackupPayload(): Promise<GuroHelperBackup> {
  const data = await db.transaction(
    'r',
    [
      db.schoolProfiles,
      db.appSettings,
      db.gradingProfiles,
      db.classes,
      db.students,
      db.assessments,
      db.submissions,
      db.answerKeys,
      db.scanQueue,
      db.competencies,
      db.lessonPlans,
    ],
    async (): Promise<BackupTableData> => {
      const [
        schoolProfiles,
        appSettings,
        gradingProfiles,
        classes,
        students,
        assessments,
        submissions,
        answerKeys,
        scanQueue,
        competencies,
        lessonPlans,
      ] = await Promise.all([
        db.schoolProfiles.toArray(),
        db.appSettings.toArray(),
        db.gradingProfiles.toArray(),
        db.classes.toArray(),
        db.students.toArray(),
        db.assessments.toArray(),
        db.submissions.toArray(),
        db.answerKeys.toArray(),
        db.scanQueue.toArray(),
        db.competencies.toArray(),
        db.lessonPlans.toArray(),
      ]);

      const sanitizedSettings = appSettings.map((setting) =>
        setting.ai
          ? {
              ...setting,
              ai: {
                ...setting.ai,
                enabled: false,
                consentAcceptedAt: null,
                apiKey: '',
              },
            }
          : setting,
      );

      return {
        schoolProfiles,
        appSettings: sanitizedSettings,
        gradingProfiles,
        classes,
        students,
        assessments,
        submissions,
        answerKeys,
        scanQueue,
        competencies,
        lessonPlans,
      };
    },
  );

  return {
    app: BACKUP_APP_ID,
    schemaVersion: BACKUP_SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    data,
  };
}

/**
 * Generates and downloads a local JSON backup (`gurohelper-backup-YYYY-MM-DD.json`).
 */
export async function downloadJsonBackup(): Promise<{
  filename: string;
  backup: GuroHelperBackup;
}> {
  const backup = await createBackupPayload();
  const datePart = backup.exportedAt.slice(0, 10);
  const filename = `gurohelper-backup-${datePart}.json`;
  const json = JSON.stringify(backup, null, 2);
  const blob = new Blob([json], { type: 'application/json' });

  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);

  return { filename, backup };
}

/**
 * Parses and validates raw JSON backup text before previewing or restoring.
 */
export function parseAndValidateBackup(rawText: string): BackupValidationResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return {
      ok: false,
      error: 'The selected file is not valid JSON. Please choose a GuroHelper .json backup file.',
    };
  }

  if (!isRecord(parsed)) {
    return { ok: false, error: 'Backup file must contain a JSON object.' };
  }

  if (parsed.app !== BACKUP_APP_ID) {
    return {
      ok: false,
      error: 'Unrecognized backup file. Expected a GuroHelper backup ("app": "GuroHelper").',
    };
  }

  if (parsed.schemaVersion !== BACKUP_SCHEMA_VERSION) {
    return {
      ok: false,
      error: `Unsupported backup schema version (${String(parsed.schemaVersion)}). Expected version ${BACKUP_SCHEMA_VERSION}.`,
    };
  }

  if (typeof parsed.exportedAt !== 'string' || Number.isNaN(Date.parse(parsed.exportedAt))) {
    return { ok: false, error: 'Backup file is missing a valid exportedAt timestamp.' };
  }

  if (!isRecord(parsed.data)) {
    return { ok: false, error: 'Backup file is missing the "data" tables payload.' };
  }

  const requiredTables: Array<keyof BackupTableData> = [
    'schoolProfiles',
    'appSettings',
    'gradingProfiles',
    'classes',
    'students',
    'assessments',
    'submissions',
  ];

  for (const table of requiredTables) {
    if (!Array.isArray(parsed.data[table])) {
      return {
        ok: false,
        error: `Backup file is missing or malformed "${table}" table array.`,
      };
    }
  }

  const data = parsed.data as unknown as BackupTableData;

  for (const sp of data.schoolProfiles) {
    if (!hasStringId(sp)) {
      return { ok: false, error: 'Invalid record found in "schoolProfiles" (missing id).' };
    }
  }

  for (const s of data.appSettings) {
    if (!isRecord(s) || s.id !== 'singleton') {
      return {
        ok: false,
        error: 'Invalid record found in "appSettings" (expected id "singleton").',
      };
    }
  }

  for (const gp of data.gradingProfiles) {
    if (
      !hasStringId(gp) ||
      typeof gp.name !== 'string' ||
      !Array.isArray(gp.categories)
    ) {
      return {
        ok: false,
        error: 'Invalid record found in "gradingProfiles" (missing id, name, or categories).',
      };
    }
  }

  for (const cls of data.classes) {
    if (!hasStringId(cls) || typeof cls.section !== 'string' || typeof cls.subject !== 'string') {
      return {
        ok: false,
        error: 'Invalid record found in "classes" (missing id, section, or subject).',
      };
    }
  }

  for (const stu of data.students) {
    if (
      !hasStringId(stu) ||
      typeof stu.classId !== 'string' ||
      typeof stu.lastName !== 'string' ||
      typeof stu.firstName !== 'string' ||
      (stu.gender !== 'M' && stu.gender !== 'F')
    ) {
      return {
        ok: false,
        error: 'Invalid record found in "students" (missing required learner fields).',
      };
    }
  }

  for (const asm of data.assessments) {
    if (
      !hasStringId(asm) ||
      typeof asm.classId !== 'string' ||
      typeof asm.quarter !== 'number' ||
      typeof asm.totalPoints !== 'number'
    ) {
      return {
        ok: false,
        error: 'Invalid record found in "assessments" (missing required assessment fields).',
      };
    }
  }

  for (const sub of data.submissions) {
    if (
      !hasStringId(sub) ||
      typeof sub.assessmentId !== 'string' ||
      typeof sub.studentId !== 'string' ||
      (sub.status !== 'graded' && sub.status !== 'missing' && sub.status !== 'excused')
    ) {
      return {
        ok: false,
        error: 'Invalid record found in "submissions" (missing required submission fields).',
      };
    }
  }

  // Optional Phase 3 tables for v1 backward compatibility
  if (parsed.data.answerKeys !== undefined && !Array.isArray(parsed.data.answerKeys)) {
    return {
      ok: false,
      error: 'Backup file has malformed "answerKeys" table array.',
    };
  }
  const answerKeys = (parsed.data.answerKeys ?? []) as AnswerKey[];
  for (const ak of answerKeys) {
    if (
      !hasStringId(ak) ||
      typeof ak.classId !== 'string' ||
      typeof ak.title !== 'string' ||
      !Array.isArray(ak.items)
    ) {
      return {
        ok: false,
        error: 'Invalid record found in "answerKeys" (missing required answer key fields).',
      };
    }
  }

  if (parsed.data.scanQueue !== undefined && !Array.isArray(parsed.data.scanQueue)) {
    return {
      ok: false,
      error: 'Backup file has malformed "scanQueue" table array.',
    };
  }
  const scanQueue = (parsed.data.scanQueue ?? []) as ScanQueueItem[];
  for (const sq of scanQueue) {
    if (
      !hasStringId(sq) ||
      typeof sq.classId !== 'string' ||
      typeof sq.answerKeyId !== 'string' ||
      !Array.isArray(sq.answers)
    ) {
      return {
        ok: false,
        error: 'Invalid record found in "scanQueue" (missing required scan queue fields).',
      };
    }
  }

  // Optional Phase 4 tables for v1 backward compatibility
  if (parsed.data.competencies !== undefined && !Array.isArray(parsed.data.competencies)) {
    return {
      ok: false,
      error: 'Backup file has malformed "competencies" table array.',
    };
  }
  const competencies = (parsed.data.competencies ?? []) as Competency[];
  for (const comp of competencies) {
    if (
      !hasStringId(comp) ||
      typeof comp.classId !== 'string' ||
      typeof comp.quarter !== 'number' ||
      typeof comp.code !== 'string' ||
      typeof comp.title !== 'string'
    ) {
      return {
        ok: false,
        error: 'Invalid record found in "competencies" (missing required competency fields).',
      };
    }
  }

  if (parsed.data.lessonPlans !== undefined && !Array.isArray(parsed.data.lessonPlans)) {
    return {
      ok: false,
      error: 'Backup file has malformed "lessonPlans" table array.',
    };
  }
  const lessonPlans = (parsed.data.lessonPlans ?? []) as LessonPlan[];
  for (const lp of lessonPlans) {
    if (
      !hasStringId(lp) ||
      typeof lp.classId !== 'string' ||
      typeof lp.quarter !== 'number' ||
      typeof lp.title !== 'string' ||
      (lp.planType !== 'dll' && lp.planType !== 'dlp')
    ) {
      return {
        ok: false,
        error: 'Invalid record found in "lessonPlans" (missing required lesson plan fields).',
      };
    }
  }

  const normalizedData: BackupTableData = {
    ...data,
    answerKeys,
    scanQueue,
    competencies,
    lessonPlans,
  };

  const backup: GuroHelperBackup = {
    app: BACKUP_APP_ID,
    schemaVersion: BACKUP_SCHEMA_VERSION,
    exportedAt: parsed.exportedAt,
    data: normalizedData,
  };

  return {
    ok: true,
    backup,
    summary: summarizeTables(normalizedData, parsed.exportedAt),
  };
}

/**
 * Restores a validated backup into IndexedDB using either "merge" or "replace" mode.
 */
export async function restoreBackup(
  backup: GuroHelperBackup,
  mode: RestoreMode,
): Promise<RestoreResult> {
  return db.transaction(
    'rw',
    [
      db.schoolProfiles,
      db.appSettings,
      db.gradingProfiles,
      db.classes,
      db.students,
      db.assessments,
      db.submissions,
      db.answerKeys,
      db.scanQueue,
      db.competencies,
      db.lessonPlans,
    ],
    async (): Promise<RestoreResult> => {
      const { data } = backup;
      const answerKeysInput = data.answerKeys ?? [];
      const scanQueueInput = data.scanQueue ?? [];
      const competenciesInput = data.competencies ?? [];
      const lessonPlansInput = data.lessonPlans ?? [];

      if (mode === 'replace') {
        await Promise.all([
          db.schoolProfiles.clear(),
          db.appSettings.clear(),
          db.gradingProfiles.clear(),
          db.classes.clear(),
          db.students.clear(),
          db.assessments.clear(),
          db.submissions.clear(),
          db.answerKeys.clear(),
          db.scanQueue.clear(),
          db.competencies.clear(),
          db.lessonPlans.clear(),
        ]);

        if (data.schoolProfiles.length > 0) await db.schoolProfiles.bulkPut(data.schoolProfiles);
        if (data.gradingProfiles.length > 0) await db.gradingProfiles.bulkPut(data.gradingProfiles);
        if (data.classes.length > 0) await db.classes.bulkPut(data.classes);
        if (data.students.length > 0) await db.students.bulkPut(data.students);
        if (data.assessments.length > 0) await db.assessments.bulkPut(data.assessments);
        if (data.submissions.length > 0) await db.submissions.bulkPut(data.submissions);
        if (answerKeysInput.length > 0) await db.answerKeys.bulkPut(answerKeysInput);
        if (scanQueueInput.length > 0) await db.scanQueue.bulkPut(scanQueueInput);
        if (competenciesInput.length > 0) await db.competencies.bulkPut(competenciesInput);
        if (lessonPlansInput.length > 0) await db.lessonPlans.bulkPut(lessonPlansInput);

        const backupSettings = data.appSettings[0];
        const baseSettings = createDefaultAppSettings();
        const defaultAi = createDefaultAiSettings();
        const sanitizedBackupAi = backupSettings?.ai
          ? {
              ...defaultAi,
              ...backupSettings.ai,
              apiKey: '',
              enabled: false,
              consentAcceptedAt: null,
            }
          : defaultAi;
        const nextSettings: AppSettings = {
          ...baseSettings,
          ...backupSettings,
          id: 'singleton',
          ai: sanitizedBackupAi,
          acceptedLegalAt: backupSettings?.acceptedLegalAt ?? new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };
        await db.appSettings.put(nextSettings);
      } else {
        if (data.schoolProfiles.length > 0) await db.schoolProfiles.bulkPut(data.schoolProfiles);
        if (data.gradingProfiles.length > 0) await db.gradingProfiles.bulkPut(data.gradingProfiles);
        if (data.classes.length > 0) await db.classes.bulkPut(data.classes);
        if (data.students.length > 0) await db.students.bulkPut(data.students);
        if (data.assessments.length > 0) await db.assessments.bulkPut(data.assessments);
        if (data.submissions.length > 0) await db.submissions.bulkPut(data.submissions);
        if (answerKeysInput.length > 0) await db.answerKeys.bulkPut(answerKeysInput);
        if (scanQueueInput.length > 0) await db.scanQueue.bulkPut(scanQueueInput);
        if (competenciesInput.length > 0) await db.competencies.bulkPut(competenciesInput);
        if (lessonPlansInput.length > 0) await db.lessonPlans.bulkPut(lessonPlansInput);

        const existingSettings = await db.appSettings.get('singleton');
        const backupSettings = data.appSettings[0];
        if (!existingSettings) {
          const baseSettings = createDefaultAppSettings();
          const defaultAi = createDefaultAiSettings();
          const sanitizedBackupAi = backupSettings?.ai
            ? {
                ...defaultAi,
                ...backupSettings.ai,
                apiKey: '',
                enabled: false,
                consentAcceptedAt: null,
              }
            : defaultAi;
          await db.appSettings.put({
            ...baseSettings,
            ...backupSettings,
            id: 'singleton',
            ai: sanitizedBackupAi,
            acceptedLegalAt: backupSettings?.acceptedLegalAt ?? new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          });
        } else if (!existingSettings.activeClassId && backupSettings?.activeClassId) {
          await db.appSettings.put({
            ...existingSettings,
            activeClassId: backupSettings.activeClassId,
            updatedAt: new Date().toISOString(),
          });
        }
      }

      // Ensure the 3 canonical DepEd presets are always present
      for (const preset of DEFAULT_GRADING_PRESETS) {
        const existingPreset = await db.gradingProfiles.get(preset.id);
        if (!existingPreset) {
          await db.gradingProfiles.put({
            ...preset,
            categories: preset.categories.map((c) => ({ ...c })),
          });
        }
      }

      const [
        schoolProfiles,
        classes,
        students,
        assessments,
        submissions,
        gradingProfiles,
        answerKeys,
        scanQueue,
        competencies,
        lessonPlans,
        restoredSettings,
      ] = await Promise.all([
        db.schoolProfiles.filter((r) => r.deletedAt === null).count(),
        db.classes.filter((r) => r.deletedAt === null).count(),
        db.students.filter((r) => r.deletedAt === null).count(),
        db.assessments.filter((r) => r.deletedAt === null).count(),
        db.submissions.filter((r) => r.deletedAt === null).count(),
        db.gradingProfiles.filter((r) => r.deletedAt === null && !r.isPreset).count(),
        db.answerKeys.filter((r) => r.deletedAt === null).count(),
        db.scanQueue.filter((r) => r.deletedAt === null).count(),
        db.competencies.filter((r) => r.deletedAt === null).count(),
        db.lessonPlans.filter((r) => r.deletedAt === null).count(),
        db.appSettings.get('singleton'),
      ]);

      return {
        mode,
        schoolProfiles,
        classes,
        students,
        assessments,
        submissions,
        customGradingProfiles: gradingProfiles,
        answerKeys,
        scanQueue,
        competencies,
        lessonPlans,
        restoredSettings: restoredSettings ?? createDefaultAppSettings(),
      };
    },
  );
}
