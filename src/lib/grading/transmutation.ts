import type { GradeBracket, GradingProfile } from '../../types/models';

export interface TransmutationBracket {
  min: number;
  max: number;
  transmuted: number;
}

/**
 * Canonical DepEd Order No. 8, s. 2015 Transmutation Table.
 * Covers 0.00 to 100.00 with 41 contiguous brackets:
 * - 100.00 -> 100
 * - 98.40–99.99 down to 60.00–61.59 (step 1.60) -> 99 down to 75
 * - 56.00–59.99 down to 0.00–3.99 (step 4.00) -> 74 down to 60
 */
function buildDepEdTransmutationTable(): ReadonlyArray<TransmutationBracket> {
  const table: TransmutationBracket[] = [{ min: 100, max: 100, transmuted: 100 }];

  // 99 down to 75 (25 brackets, each spanning 1.60 points = 160 hundredths)
  for (let i = 1; i <= 25; i++) {
    const minHundredths = 10000 - i * 160;
    const maxHundredths = 10000 - (i - 1) * 160 - 1;
    table.push({
      min: minHundredths / 100,
      max: maxHundredths / 100,
      transmuted: 100 - i,
    });
  }

  // 74 down to 60 (15 brackets, each spanning 4.00 points = 400 hundredths)
  for (let j = 1; j <= 15; j++) {
    const minHundredths = 6000 - j * 400;
    const maxHundredths = 6000 - (j - 1) * 400 - 1;
    table.push({
      min: minHundredths / 100,
      max: maxHundredths / 100,
      transmuted: 75 - j,
    });
  }

  return table;
}

export const DEPED_TRANSMUTATION_TABLE: ReadonlyArray<TransmutationBracket> =
  buildDepEdTransmutationTable();

function roundToTwoDecimals(value: number): number {
  return Math.round((value + 1e-9) * 100) / 100;
}

/**
 * Transmutes an initial grade using the official DepEd Order No. 8, s. 2015 table.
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
 */
export function applyTransmutation(initialGrade: number, profile: GradingProfile): number {
  switch (profile.transmutationMode) {
    case 'deped':
      return transmuteDepEd(initialGrade);
    case 'custom':
      return transmuteCustom(initialGrade, profile.customBrackets ?? []);
    case 'none':
      return Number.isFinite(initialGrade) ? roundToTwoDecimals(initialGrade) : 0;
  }
}
