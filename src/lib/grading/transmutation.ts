import type { GradeBracket, GradingProfile } from '../../types/models';

export interface TransmutationBracket {
  min: number;
  max: number;
  transmuted: number;
}

export type GradeDescriptor =
  | 'Advancing'
  | 'Benchmarking'
  | 'Connecting'
  | 'Developing'
  | 'Emerging';

/**
 * Official 2026 Revised K-12 Trimester Transmutation Table (2026_v1.0).
 * Passing initial grade is 70.00 -> 75.
 */
export const DEPED_TRANSMUTATION_TABLE: ReadonlyArray<TransmutationBracket> = [
  { min: 99.5, max: 100.0, transmuted: 100 },
  { min: 98.32, max: 99.49, transmuted: 99 },
  { min: 97.14, max: 98.31, transmuted: 98 },
  { min: 95.96, max: 97.13, transmuted: 97 },
  { min: 94.78, max: 95.95, transmuted: 96 },
  { min: 93.6, max: 94.77, transmuted: 95 },
  { min: 92.42, max: 93.59, transmuted: 94 },
  { min: 91.24, max: 92.41, transmuted: 93 },
  { min: 90.06, max: 91.23, transmuted: 92 },
  { min: 88.88, max: 90.05, transmuted: 91 },
  { min: 87.7, max: 88.87, transmuted: 90 },
  { min: 86.52, max: 87.69, transmuted: 89 },
  { min: 85.34, max: 86.51, transmuted: 88 },
  { min: 84.16, max: 85.33, transmuted: 87 },
  { min: 82.98, max: 84.15, transmuted: 86 },
  { min: 81.8, max: 82.97, transmuted: 85 },
  { min: 80.62, max: 81.79, transmuted: 84 },
  { min: 79.44, max: 80.61, transmuted: 83 },
  { min: 78.26, max: 79.43, transmuted: 82 },
  { min: 77.08, max: 78.25, transmuted: 81 },
  { min: 75.9, max: 77.07, transmuted: 80 },
  { min: 74.72, max: 75.89, transmuted: 79 },
  { min: 73.54, max: 74.71, transmuted: 78 },
  { min: 72.36, max: 73.53, transmuted: 77 },
  { min: 71.18, max: 72.35, transmuted: 76 },
  { min: 70.0, max: 71.17, transmuted: 75 },
  { min: 65.34, max: 69.99, transmuted: 74 },
  { min: 60.67, max: 65.33, transmuted: 73 },
  { min: 56.01, max: 60.66, transmuted: 72 },
  { min: 51.34, max: 56.0, transmuted: 71 },
  { min: 46.67, max: 51.33, transmuted: 70 },
  { min: 42.01, max: 46.66, transmuted: 69 },
  { min: 37.34, max: 42.0, transmuted: 68 },
  { min: 32.68, max: 37.33, transmuted: 67 },
  { min: 28.01, max: 32.67, transmuted: 66 },
  { min: 23.35, max: 28.0, transmuted: 65 },
  { min: 18.68, max: 23.34, transmuted: 64 },
  { min: 14.01, max: 18.67, transmuted: 63 },
  { min: 9.35, max: 14.0, transmuted: 62 },
  { min: 4.68, max: 9.34, transmuted: 61 },
  { min: 0.0, max: 4.67, transmuted: 60 },
];

function roundToTwoDecimals(value: number): number {
  return Math.round((value + 1e-9) * 100) / 100;
}

/**
 * Transmutes an initial grade using the official 2026 Revised K-12 Trimester table.
 * Clamps to [0, 100] and rounds to 2 decimal places before matching brackets.
 */
export function transmuteDepEd(initialGrade: number): number {
  if (!Number.isFinite(initialGrade)) {
    return 60;
  }

  const clamped = Math.min(100, Math.max(0, initialGrade));
  const rounded = roundToTwoDecimals(clamped);

  for (const bracket of DEPED_TRANSMUTATION_TABLE) {
    if (rounded >= bracket.min && rounded <= bracket.max) {
      return bracket.transmuted;
    }
  }

  return 60;
}

/**
 * Returns the 2026 Revised K-12 performance descriptor for a transmuted grade.
 */
export function getGradeDescriptor(grade: number): GradeDescriptor {
  if (grade >= 90) return 'Advancing';
  if (grade >= 80) return 'Benchmarking';
  if (grade >= 75) return 'Connecting';
  if (grade >= 65) return 'Developing';
  return 'Emerging';
}

/**
 * Transmutes an initial grade using custom descending score brackets.
 */
export function transmuteCustom(initialGrade: number, brackets: GradeBracket[]): number {
  if (!Number.isFinite(initialGrade)) {
    return 0;
  }

  const rounded = roundToTwoDecimals(initialGrade);
  if (!brackets || brackets.length === 0) {
    return Math.round(rounded);
  }

  const sorted = [...brackets].sort((a, b) => b.minScore - a.minScore);
  for (const bracket of sorted) {
    if (rounded >= bracket.minScore) {
      return bracket.transmutedGrade;
    }
  }

  return sorted[sorted.length - 1].transmutedGrade;
}

/**
 * Applies the grading profile's configured transmutation strategy.
 * - `deped`: DO 015, s. 2026 Adjusted Transmutation Table (SY 2026–2027, 70.00 -> 75, floor 60)
 * - `zero_based`: DO 015, s. 2026 Zero-Based Grading (SY 2027–2028+, rounded IG, floor 60)
 * - `custom`: User-defined descending score brackets
 * - `none`: Direct percentage rounded to 2 decimal places
 */
export function applyTransmutation(initialGrade: number, profile: GradingProfile): number {
  switch (profile.transmutationMode) {
    case 'deped':
      return transmuteDepEd(initialGrade);
    case 'zero_based': {
      if (!Number.isFinite(initialGrade)) {
        return 60;
      }
      const clamped = Math.min(100, Math.max(0, initialGrade));
      return Math.max(60, Math.round(clamped));
    }
    case 'custom':
      return transmuteCustom(initialGrade, profile.customBrackets ?? []);
    case 'none':
      return Number.isFinite(initialGrade) ? roundToTwoDecimals(initialGrade) : 0;
  }
}
