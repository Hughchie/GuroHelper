import type { GradingProfile } from '../../types/models';

const PRESET_TIMESTAMP = '2025-01-01T00:00:00.000Z';

function buildDepEdCategories(wwWeight: number, ptWeight: number, qaWeight: number) {
  return [
    {
      id: 'ww',
      code: 'WW',
      name: 'Written Work',
      weight: wwWeight,
      color: '#0038A8',
    },
    {
      id: 'pt',
      code: 'PT',
      name: 'Performance Task',
      weight: ptWeight,
      color: '#0D9488',
    },
    {
      id: 'qa',
      code: 'QA',
      name: 'Quarterly Assessment',
      weight: qaWeight,
      color: '#D97706',
    },
  ];
}

/**
 * Official DepEd Order No. 8, s. 2015 Grades 1–10 grading component weights.
 */
export const DEFAULT_GRADING_PRESETS: GradingProfile[] = [
  {
    id: 'preset-deped-lang-ap-esp',
    name: 'DepEd G1–10: Languages / AP / EsP (30/50/20)',
    isPreset: true,
    presetKey: 'deped-lang-ap-esp',
    mode: 'weighted',
    categories: buildDepEdCategories(30, 50, 20),
    transmutationMode: 'deped',
    passingGrade: 75,
    createdAt: PRESET_TIMESTAMP,
    updatedAt: PRESET_TIMESTAMP,
    deletedAt: null,
    syncStatus: 'local',
  },
  {
    id: 'preset-deped-sci-math',
    name: 'DepEd G1–10: Science / Mathematics (40/40/20)',
    isPreset: true,
    presetKey: 'deped-sci-math',
    mode: 'weighted',
    categories: buildDepEdCategories(40, 40, 20),
    transmutationMode: 'deped',
    passingGrade: 75,
    createdAt: PRESET_TIMESTAMP,
    updatedAt: PRESET_TIMESTAMP,
    deletedAt: null,
    syncStatus: 'local',
  },
  {
    id: 'preset-deped-mapeh-epp-tle',
    name: 'DepEd G1–10: MAPEH / EPP / TLE (20/60/20)',
    isPreset: true,
    presetKey: 'deped-mapeh-epp-tle',
    mode: 'weighted',
    categories: buildDepEdCategories(20, 60, 20),
    transmutationMode: 'deped',
    passingGrade: 75,
    createdAt: PRESET_TIMESTAMP,
    updatedAt: PRESET_TIMESTAMP,
    deletedAt: null,
    syncStatus: 'local',
  },
];
