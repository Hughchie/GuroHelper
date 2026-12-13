import type { GradingProfile } from '../../types/models';

export interface PresetBlueprint {
  presetKey: string;
  name: string;
  description: string;
  categories: Array<{
    id: string;
    code: string;
    name: string;
    weight: number;
    color: string;
  }>;
  passingGrade: number;
}

export interface StarterAssessmentTemplate {
  categoryId: string;
  title: string;
  totalPoints: number;
  subWeight?: number;
  orderIndex: number;
}

export interface GradeSubjectOption {
  name: string;
  defaultSelected: boolean;
  recommendedPresetKey: string;
}

/**
 * Returns the official 2026 Revised K-12 (MATATAG) learning areas for a given grade level (1-10).
 * For Grades 4-10, includes combined `MAPEH` (defaultSelected: true) plus optional split
 * `Music and Arts` and `Physical Education and Health` (defaultSelected: false).
 */
export function getSubjectsForGradeLevel(gradeLevel: number): GradeSubjectOption[] {
  const make = (name: string, defaultSelected = true): GradeSubjectOption => ({
    name,
    defaultSelected,
    recommendedPresetKey: getRecommendedPresetKey(name, gradeLevel),
  });

  if (gradeLevel === 1) {
    return [
      make('Language'),
      make('Reading and Literacy'),
      make('Mathematics'),
      make('Makabansa'),
      make('GMRC'),
    ];
  }

  if (gradeLevel === 2) {
    return [
      make('Filipino'),
      make('English'),
      make('Mathematics'),
      make('Makabansa'),
      make('GMRC'),
    ];
  }

  if (gradeLevel === 3) {
    return [
      make('Filipino'),
      make('English'),
      make('Mathematics'),
      make('Science'),
      make('Makabansa'),
      make('GMRC'),
    ];
  }

  if (gradeLevel >= 4 && gradeLevel <= 6) {
    return [
      make('English'),
      make('Filipino'),
      make('Mathematics'),
      make('Science'),
      make('Araling Panlipunan'),
      make('GMRC'),
      make('EPP'),
      make('MAPEH', true),
      make('Music and Arts', false),
      make('Physical Education and Health', false),
    ];
  }

  // Grades 7-10 (Junior High School)
  return [
    make('English'),
    make('Filipino'),
    make('Mathematics'),
    make('Science'),
    make('Araling Panlipunan'),
    make('Values Education'),
    make('TLE'),
    make('MAPEH', true),
    make('Music and Arts', false),
    make('Physical Education and Health', false),
  ];
}

/**
 * Official 2026 Revised K-12 Trimester Grading Presets (2026_v1.0).
 */
export const DEPED_PRESETS: ReadonlyArray<PresetBlueprint> = [
  {
    presetKey: 'revised-core-20-50-30',
    name: 'Revised K-12 Core (Languages, Math, Science, AP, Makabansa)',
    description: 'Written/Oral Works 20% • Performance Tasks 50% • Examinations 30%',
    categories: [
      { id: 'ww', code: 'WW', name: 'Written / Oral Works', weight: 20, color: '#0284c7' },
      { id: 'pt', code: 'PT', name: 'Product / Performance Tasks', weight: 50, color: '#059669' },
      { id: 'ex', code: 'EX', name: 'Examinations (ST1 / ST2 / TE)', weight: 30, color: '#d97706' },
    ],
    passingGrade: 75,
  },
  {
    presetKey: 'revised-applied-20-60-20',
    name: 'Revised K-12 Applied (EPP / TLE, MAPEH)',
    description: 'Written/Oral Works 20% • Performance Tasks 60% • Examinations 20%',
    categories: [
      { id: 'ww', code: 'WW', name: 'Written / Oral Works', weight: 20, color: '#0284c7' },
      { id: 'pt', code: 'PT', name: 'Product / Performance Tasks', weight: 60, color: '#059669' },
      { id: 'ex', code: 'EX', name: 'Examinations (ST1 / ST2 / TE)', weight: 20, color: '#d97706' },
    ],
    passingGrade: 75,
  },
  {
    presetKey: 'revised-gmrc-20-50-30',
    name: 'Revised K-12 GMRC / Values Education (Domain-Based)',
    description: 'WW (Cog 10%, Aff 10%) • PT (Cog 10%, Aff 10%, Beh 30%) • Examinations 30%',
    categories: [
      { id: 'ww_cog', code: 'WWC', name: 'WW - Cognitive', weight: 10, color: '#0284c7' },
      { id: 'ww_aff', code: 'WWA', name: 'WW - Affective', weight: 10, color: '#0ea5e9' },
      { id: 'pt_cog', code: 'PTC', name: 'PT - Cognitive', weight: 10, color: '#059669' },
      { id: 'pt_aff', code: 'PTA', name: 'PT - Affective', weight: 10, color: '#10b981' },
      { id: 'pt_beh', code: 'PTB', name: 'PT - Behavioral', weight: 30, color: '#14b8a6' },
      { id: 'ex', code: 'EX', name: 'Examinations (ST1 / ST2 / TE)', weight: 30, color: '#d97706' },
    ],
    passingGrade: 75,
  },
];

export function buildPresetProfiles(nowIso: string): GradingProfile[] {
  return DEPED_PRESETS.map((preset) => ({
    id: `preset-${preset.presetKey}`,
    name: preset.name,
    isPreset: true,
    presetKey: preset.presetKey,
    mode: 'weighted',
    categories: preset.categories.map((cat) => ({ ...cat })),
    transmutationMode: 'deped',
    passingGrade: preset.passingGrade,
    createdAt: nowIso,
    updatedAt: nowIso,
    deletedAt: null,
    syncStatus: 'local',
  }));
}

export const DEFAULT_GRADING_PRESETS: ReadonlyArray<GradingProfile> = buildPresetProfiles(
  '2026-01-01T00:00:00.000Z',
);

/**
 * Recommends the official 2026 Revised K-12 preset key for a given subject & grade level.
 */
export function getRecommendedPresetKey(subject: string, _gradeLevel?: number): string {
  const s = subject.trim().toLowerCase();
  if (
    s.includes('gmrc') ||
    s.includes('values') ||
    s.includes('esp') ||
    s.includes('edukasyon sa pagpapakatao')
  ) {
    return 'revised-gmrc-20-50-30';
  }
  if (
    s.includes('epp') ||
    s.includes('tle') ||
    s.includes('mapeh') ||
    s.includes('music') ||
    s.includes('arts') ||
    s.includes('pe') ||
    s.includes('health')
  ) {
    return 'revised-applied-20-60-20';
  }
  return 'revised-core-20-50-30';
}

/**
 * Generates age-appropriate starter assessments per term for a class based on grade level & grading profile.
 * - G1-G3 (Early Elementary): WW=10 pts, PT=20 pts, ST=15 pts, TE=30 pts
 * - G4-G6 (Upper Elementary): WW=15 pts, PT=25 pts, ST=20 pts, TE=40 pts (ST <= half of TE)
 * - G7-G10 (Junior High):     WW=20 pts, PT=30 pts, ST=25 pts, TE=50 pts (ST <= half of TE)
 */
export function getStarterAssessmentsForClass(
  gradeLevel: number,
  profile: GradingProfile,
): StarterAssessmentTemplate[] {
  const isEarlyElem = gradeLevel <= 3;
  const isUpperElem = gradeLevel >= 4 && gradeLevel <= 6;

  const wwPts = isEarlyElem ? 10 : isUpperElem ? 15 : 20;
  const ptPts = isEarlyElem ? 20 : isUpperElem ? 25 : 30;
  const stPts = isEarlyElem ? 15 : isUpperElem ? 20 : 25;
  const tePts = isEarlyElem ? 30 : isUpperElem ? 40 : 50;

  const templates: StarterAssessmentTemplate[] = [];

  for (const cat of profile.categories) {
    if (cat.id === 'ex' || cat.code === 'EX') {
      templates.push(
        { categoryId: cat.id, title: 'Summative Test 1 (ST1)', totalPoints: stPts, subWeight: 30, orderIndex: 0 },
        { categoryId: cat.id, title: 'Summative Test 2 (ST2)', totalPoints: stPts, subWeight: 30, orderIndex: 1 },
        { categoryId: cat.id, title: 'Term Examination (TE)', totalPoints: tePts, subWeight: 40, orderIndex: 2 },
      );
    } else if (cat.id.startsWith('pt') || cat.code.startsWith('PT')) {
      const label = cat.code === 'PT' ? 'PT' : cat.code;
      templates.push(
        { categoryId: cat.id, title: `${label} 1`, totalPoints: ptPts, orderIndex: 0 },
        { categoryId: cat.id, title: `${label} 2`, totalPoints: ptPts, orderIndex: 1 },
        { categoryId: cat.id, title: `${label} 3`, totalPoints: ptPts, orderIndex: 2 },
      );
    } else {
      const label = cat.code === 'WW' ? 'WW' : cat.code;
      templates.push(
        { categoryId: cat.id, title: `${label} 1`, totalPoints: wwPts, orderIndex: 0 },
        { categoryId: cat.id, title: `${label} 2`, totalPoints: wwPts, orderIndex: 1 },
        { categoryId: cat.id, title: `${label} 3`, totalPoints: wwPts, orderIndex: 2 },
      );
    }
  }

  return templates;
}
