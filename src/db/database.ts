import Dexie, { type Table } from 'dexie';
import { DEFAULT_GRADING_PRESETS, getRecommendedPresetKey } from '../lib/grading/presets';
import type {
  AiSettings,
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
} from '../types/models';

export class GuroHelperDB extends Dexie {
  schoolProfiles!: Table<SchoolProfile, string>;
  appSettings!: Table<AppSettings, 'singleton'>;
  gradingProfiles!: Table<GradingProfile, string>;
  classes!: Table<ClassSection, string>;
  students!: Table<Student, string>;
  assessments!: Table<Assessment, string>;
  submissions!: Table<Submission, string>;
  answerKeys!: Table<AnswerKey, string>;
  scanQueue!: Table<ScanQueueItem, string>;
  competencies!: Table<Competency, string>;
  lessonPlans!: Table<LessonPlan, string>;

  constructor(name = 'GuroHelperDB') {
    super(name);
    this.version(1).stores({
      schoolProfiles: 'id, deletedAt',
      appSettings: 'id',
      gradingProfiles: 'id, isPreset, presetKey, deletedAt',
      classes: 'id, schoolYear, gradingProfileId, deletedAt',
      students: 'id, classId, lrn, studentNumber, deletedAt',
      assessments: 'id, classId, quarter, categoryId, [classId+quarter], deletedAt',
      submissions: 'id, assessmentId, studentId, [assessmentId+studentId], deletedAt',
    });
    this.version(2).stores({
      schoolProfiles: 'id, deletedAt',
      appSettings: 'id',
      gradingProfiles: 'id, isPreset, presetKey, deletedAt',
      classes: 'id, schoolYear, gradingProfileId, deletedAt',
      students: 'id, classId, lrn, studentNumber, deletedAt',
      assessments: 'id, classId, quarter, categoryId, [classId+quarter], deletedAt',
      submissions: 'id, assessmentId, studentId, [assessmentId+studentId], deletedAt',
      answerKeys: 'id, classId, assessmentId, quarter, deletedAt',
      scanQueue: 'id, classId, answerKeyId, assessmentId, studentId, status, deletedAt',
    });
    this.version(3).stores({
      schoolProfiles: 'id, deletedAt',
      appSettings: 'id',
      gradingProfiles: 'id, isPreset, presetKey, deletedAt',
      classes: 'id, schoolYear, gradingProfileId, deletedAt',
      students: 'id, classId, lrn, studentNumber, deletedAt',
      assessments: 'id, classId, quarter, categoryId, [classId+quarter], deletedAt',
      submissions: 'id, assessmentId, studentId, [assessmentId+studentId], deletedAt',
      answerKeys: 'id, classId, assessmentId, quarter, deletedAt',
      scanQueue: 'id, classId, answerKeyId, assessmentId, studentId, status, deletedAt',
      competencies: 'id, classId, quarter, code, status, [classId+quarter], deletedAt',
      lessonPlans: 'id, classId, quarter, planType, status, [classId+quarter], deletedAt',
    });
  }
}

export const db = new GuroHelperDB();

export function createDefaultAiSettings(): AiSettings {
  return {
    enabled: false,
    consentAcceptedAt: null,
    provider: 'gemini',
    apiKey: '',
    model: 'gemini-3.5-flash-lite',
    customBaseUrl: '',
    visionScanEnabled: true,
    narrativeCommentsEnabled: true,
  };
}

export function createDefaultAppSettings(now = new Date().toISOString()): AppSettings {
  return {
    id: 'singleton',
    acceptedLegalAt: null,
    acceptedLegalVersion: '1.0.0',
    largeText: false,
    theme: 'light',
    dismissedGuides: [],
    activeClassId: null,
    activeQuarter: 1,
    lastExportedAt: null,
    ai: createDefaultAiSettings(),
    updatedAt: now,
  };
}

/**
 * Ensures the 3 canonical 2026 Revised K-12 presets exist with up-to-date definitions,
 * remaps any classes referencing legacy DO 8 presets, and deletes legacy preset rows.
 * Must be called inside a Dexie transaction covering `gradingProfiles` and `classes`.
 */
export async function syncCanonicalPresetsAndCleanLegacy(): Promise<void> {
  const currentPresetIds = new Set(DEFAULT_GRADING_PRESETS.map((p) => p.id));

  for (const preset of DEFAULT_GRADING_PRESETS) {
    const existingPreset = await db.gradingProfiles.get(preset.id);
    if (!existingPreset) {
      await db.gradingProfiles.put({
        ...preset,
        categories: preset.categories.map((cat) => ({ ...cat })),
      });
    } else if (
      existingPreset.name !== preset.name ||
      existingPreset.presetKey !== preset.presetKey ||
      existingPreset.deletedAt !== null
    ) {
      await db.gradingProfiles.put({
        ...existingPreset,
        name: preset.name,
        isPreset: true,
        presetKey: preset.presetKey,
        categories: preset.categories.map((cat) => ({ ...cat })),
        deletedAt: null,
        updatedAt: new Date().toISOString(),
      });
    }
  }

  const allProfiles = await db.gradingProfiles.toArray();
  const legacyPresets = allProfiles.filter(
    (profile) => profile.isPreset && !currentPresetIds.has(profile.id),
  );

  if (legacyPresets.length > 0) {
    const legacyIdSet = new Set(legacyPresets.map((p) => p.id));
    const allClasses = await db.classes.toArray();
    const nowIso = new Date().toISOString();

    for (const cls of allClasses) {
      if (legacyIdSet.has(cls.gradingProfileId)) {
        const recKey = getRecommendedPresetKey(cls.subject, cls.gradeLevel);
        const mappedId = `preset-${recKey}`;
        const targetId = currentPresetIds.has(mappedId)
          ? mappedId
          : 'preset-revised-core-20-50-30';
        await db.classes.update(cls.id, {
          gradingProfileId: targetId,
          updatedAt: nowIso,
        });
      }
    }

    await db.gradingProfiles.bulkDelete(legacyPresets.map((p) => p.id));
  }
}

async function seedDefaultsInTransaction(): Promise<void> {
  const existingSettings = await db.appSettings.get('singleton');
  if (!existingSettings) {
    await db.appSettings.put(createDefaultAppSettings());
  }

  await syncCanonicalPresetsAndCleanLegacy();
}

/**
 * Seeds the 3 DepEd Revised K-12 grading presets, cleans up any legacy DO 8 presets,
 * and initializes singleton AppSettings if missing. Safe to call repeatedly or concurrently.
 */
export async function seedDefaultData(): Promise<void> {
  await db.transaction('rw', [db.appSettings, db.gradingProfiles, db.classes], async () => {
    await seedDefaultsInTransaction();
  });
}

/**
 * Permanently clears all local IndexedDB tables inside a single transaction
 * and re-seeds default presets and settings.
 */
export async function clearAllLocalData(): Promise<void> {
  await db.transaction(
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
    async () => {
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
      await seedDefaultsInTransaction();
    },
  );
}
