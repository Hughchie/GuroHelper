import { describe, expect, it } from 'vitest';
import type { Assessment, GradingProfile, Submission } from '../../../types/models';
import {
  applyTransmutation,
  computeDomainPointsFromItems,
  computeDomainScoresFromScan,
  computeStudentFinalSummary,
  computeStudentQuarterGrade,
  DEFAULT_GRADING_PRESETS,
  DEPED_TRANSMUTATION_TABLE,
  evaluateFormulaExpression,
  getRecommendedPresetKey,
  getStarterAssessmentsForClass,
  getSubjectsForGradeLevel,
  isGmrcProfile,
  transmuteCustom,
  transmuteDepEd,
  validateFormulaExpression,
} from '../index';

const BASE_META = {
  createdAt: '2025-01-01T00:00:00.000Z',
  updatedAt: '2025-01-01T00:00:00.000Z',
  deletedAt: null,
  syncStatus: 'local' as const,
};

function makeAssessment(
  id: string,
  categoryId: string,
  totalPoints: number,
  orderIndex = 0,
): Assessment {
  return {
    ...BASE_META,
    id,
    classId: 'class-1',
    quarter: 1,
    categoryId,
    title: `Item ${id}`,
    date: '2025-06-15',
    totalPoints,
    orderIndex,
  };
}

function makeSubmission(
  assessmentId: string,
  studentId: string,
  score: number | null,
  status: Submission['status'] = 'graded',
): Submission {
  return {
    ...BASE_META,
    id: `sub-${assessmentId}-${studentId}`,
    assessmentId,
    studentId,
    score,
    status,
    scanMethod: 'manual',
  };
}

describe('2026 Revised K-12 Trimester Transmutation Table (2026_v1.0)', () => {
  it('covers 0.00 to 100.00 with 41 contiguous brackets', () => {
    expect(DEPED_TRANSMUTATION_TABLE).toHaveLength(41);
    expect(DEPED_TRANSMUTATION_TABLE[0]).toEqual({ min: 99.5, max: 100, transmuted: 100 });
    expect(DEPED_TRANSMUTATION_TABLE[DEPED_TRANSMUTATION_TABLE.length - 1]).toEqual({
      min: 0,
      max: 4.67,
      transmuted: 60,
    });
  });

  it('transmutes exact 2026 Revised K-12 boundaries and handles float precision', () => {
    expect(transmuteDepEd(100)).toBe(100);
    expect(transmuteDepEd(99.5)).toBe(100);
    expect(transmuteDepEd(99.49)).toBe(99);
    expect(transmuteDepEd(70.0)).toBe(75);
    expect(transmuteDepEd(69.99)).toBe(74);
    expect(transmuteDepEd(4.68)).toBe(61);
    expect(transmuteDepEd(4.67)).toBe(60);
    expect(transmuteDepEd(0)).toBe(60);

    // Floating-point precision edge case: 81.7999999 rounds to 81.80 -> 85 (81.80-82.97)
    expect(transmuteDepEd(81.7999999)).toBe(85);
    expect(transmuteDepEd(81.79)).toBe(84);

    // Clamping outside [0, 100]
    expect(transmuteDepEd(-10)).toBe(60);
    expect(transmuteDepEd(105)).toBe(100);
  });

  it('supports custom brackets and direct percentage mode', () => {
    const brackets = [
      { minScore: 90, transmutedGrade: 95 },
      { minScore: 80, transmutedGrade: 85 },
      { minScore: 70, transmutedGrade: 75 },
      { minScore: 0, transmutedGrade: 65 },
    ];

    expect(transmuteCustom(92, brackets)).toBe(95);
    expect(transmuteCustom(89.99, brackets)).toBe(85);
    expect(transmuteCustom(80, brackets)).toBe(85);
    expect(transmuteCustom(50, brackets)).toBe(65);

    const customProfile: GradingProfile = {
      ...DEFAULT_GRADING_PRESETS[0],
      id: 'custom-1',
      isPreset: false,
      transmutationMode: 'custom',
      customBrackets: brackets,
    };
    expect(applyTransmutation(84.5, customProfile)).toBe(85);

    const directProfile: GradingProfile = {
      ...DEFAULT_GRADING_PRESETS[0],
      id: 'direct-1',
      isPreset: false,
      transmutationMode: 'none',
    };
    expect(applyTransmutation(84.567, directProfile)).toBe(84.57);
  });
});

describe('2026 Revised K-12 G1-10 Presets & Term Grade Calculation', () => {
  it('defines the 3 canonical 2026 Revised K-12 presets with passingGrade 75', () => {
    expect(DEFAULT_GRADING_PRESETS).toHaveLength(3);

    const [core, applied, gmrc] = DEFAULT_GRADING_PRESETS;
    expect(core.categories.map((c) => [c.code, c.weight])).toEqual([
      ['WW', 20],
      ['PT', 50],
      ['EX', 30],
    ]);
    expect(applied.categories.map((c) => [c.code, c.weight])).toEqual([
      ['WW', 20],
      ['PT', 60],
      ['EX', 20],
    ]);
    expect(gmrc.categories.map((c) => [c.code, c.weight])).toEqual([
      ['WWC', 10],
      ['WWA', 10],
      ['PTC', 10],
      ['PTA', 10],
      ['PTB', 30],
      ['EX', 30],
    ]);
    for (const preset of DEFAULT_GRADING_PRESETS) {
      expect(preset.passingGrade).toBe(75);
      expect(preset.transmutationMode).toBe('deped');
    }
  });

  it('computes accurate weighted grades across 2026 Revised K-12 presets', () => {
    const assessments = [
      makeAssessment('ww1', 'ww', 20, 0),
      makeAssessment('pt1', 'pt', 50, 1),
      makeAssessment('ex1', 'ex', 40, 2),
    ];
    // Student scores: WW 18/20 (90%), PT 40/50 (80%), EX 30/40 (75%)
    const submissions = [
      makeSubmission('ww1', 'stu-1', 18),
      makeSubmission('pt1', 'stu-1', 40),
      makeSubmission('ex1', 'stu-1', 30),
    ];

    // Core (20/50/30): 90*0.2 + 80*0.5 + 75*0.3 = 18 + 40 + 22.5 = 80.50 -> 83
    const coreRes = computeStudentQuarterGrade(
      'stu-1',
      assessments,
      submissions,
      DEFAULT_GRADING_PRESETS[0],
    );
    expect(coreRes.hasAnyScores).toBe(true);
    expect(coreRes.initialGrade).toBe(80.5);
    expect(coreRes.transmutedGrade).toBe(83);
    expect(coreRes.isPassing).toBe(true);

    // Applied (20/60/20): 90*0.2 + 80*0.6 + 75*0.2 = 18 + 48 + 15 = 81.00 -> 84
    const appliedRes = computeStudentQuarterGrade(
      'stu-1',
      assessments,
      submissions,
      DEFAULT_GRADING_PRESETS[1],
    );
    expect(appliedRes.initialGrade).toBe(81);
    expect(appliedRes.transmutedGrade).toBe(84);
  });

  it('excludes excused and ungraded submissions from studentMax and handles empty records', () => {
    const assessments = [
      makeAssessment('ww1', 'ww', 20, 0),
      makeAssessment('ww2', 'ww', 20, 1),
      makeAssessment('ww3', 'ww', 10, 2),
      makeAssessment('pt1', 'pt', 50, 3),
      makeAssessment('ex1', 'ex', 40, 4),
    ];

    // No scores at all
    const emptyRes = computeStudentQuarterGrade(
      'stu-empty',
      assessments,
      [makeSubmission('ww2', 'stu-empty', null, 'excused')],
      DEFAULT_GRADING_PRESETS[0],
    );
    expect(emptyRes.hasAnyScores).toBe(false);
    expect(emptyRes.transmutedGrade).toBeNull();
    expect(emptyRes.isPassing).toBeNull();

    // ww1 graded (16/20 = 80%), ww2 excused, ww3 ungraded; pt1 graded (45/50 = 90%), ex1 graded (32/40 = 80%)
    const submissions = [
      makeSubmission('ww1', 'stu-1', 16, 'graded'),
      makeSubmission('ww2', 'stu-1', null, 'excused'),
      makeSubmission('ww3', 'stu-1', null, 'missing'),
      makeSubmission('pt1', 'stu-1', 45, 'graded'),
      makeSubmission('ex1', 'stu-1', 32, 'graded'),
    ];
    const res = computeStudentQuarterGrade(
      'stu-1',
      assessments,
      submissions,
      DEFAULT_GRADING_PRESETS[0],
    );

    expect(res.categories.ww.hps).toBe(50);
    expect(res.categories.ww.studentMax).toBe(20);
    expect(res.categories.ww.total).toBe(16);
    expect(res.categories.ww.ps).toBe(80);
    expect(res.categories.ww.gradedCount).toBe(1);
    // 80*0.2 + 90*0.5 + 80*0.3 = 16 + 45 + 24 = 85.00 -> 87
    expect(res.initialGrade).toBe(85);
    expect(res.transmutedGrade).toBe(87);
    expect(res.isPassing).toBe(true);
  });

  it('supports points and expression grading modes', () => {
    const assessments = [
      makeAssessment('ww1', 'ww', 20, 0),
      makeAssessment('pt1', 'pt', 30, 1),
    ];
    const submissions = [
      makeSubmission('ww1', 'stu-1', 18),
      makeSubmission('pt1', 'stu-1', 27),
    ];

    const pointsProfile: GradingProfile = {
      ...DEFAULT_GRADING_PRESETS[0],
      id: 'points-profile',
      isPreset: false,
      mode: 'points',
      transmutationMode: 'none',
    };
    const pointsRes = computeStudentQuarterGrade('stu-1', assessments, submissions, pointsProfile);
    // (18 + 27) / (20 + 30) = 45 / 50 = 90%
    expect(pointsRes.initialGrade).toBe(90);
    expect(pointsRes.transmutedGrade).toBe(90);

    const exprProfile: GradingProfile = {
      ...DEFAULT_GRADING_PRESETS[0],
      id: 'expr-profile',
      isPreset: false,
      mode: 'expression',
      formulaExpression: '(ww * 0.4) + (pt * 0.6)',
      transmutationMode: 'none',
    };
    const exprRes = computeStudentQuarterGrade('stu-1', assessments, submissions, exprProfile);
    // WW = 90%, PT = 90% -> 90
    expect(exprRes.initialGrade).toBe(90);
    expect(exprRes.transmutedGrade).toBe(90);
  });
});

describe('Safe Recursive-Descent Formula Parser', () => {
  it('validates allowed category codes and rejects unknown variables or bad syntax', () => {
    expect(validateFormulaExpression('0.3 * WW + 0.5 * pt + 0.2 * Qa', ['WW', 'PT', 'QA'])).toEqual({
      valid: true,
    });

    const unknownVar = validateFormulaExpression('0.5 * WW + 0.5 * EXAM', ['WW', 'PT', 'QA']);
    expect(unknownVar.valid).toBe(false);
    expect(unknownVar.error).toContain('EXAM');

    expect(validateFormulaExpression('', ['WW']).valid).toBe(false);
    expect(validateFormulaExpression('(WW + PT', ['WW', 'PT']).valid).toBe(false);
    expect(validateFormulaExpression('WW + * PT', ['WW', 'PT']).valid).toBe(false);
    expect(validateFormulaExpression('WW; alert(1)', ['WW']).valid).toBe(false);
  });

  it('evaluates precedence, parentheses, unary minus, decimals, and case-insensitive vars', () => {
    const vars = { WW: 80, PT: 90, QA: 70 };
    expect(evaluateFormulaExpression('WW + PT * 2', vars)).toBe(260);
    expect(evaluateFormulaExpression('(WW + PT) * 2', vars)).toBe(340);
    expect(evaluateFormulaExpression('0.3 * ww + 0.5 * pt + 0.2 * qa', vars)).toBeCloseTo(83, 6);
    expect(evaluateFormulaExpression('-WW + 100', vars)).toBe(20);
    expect(evaluateFormulaExpression('-(10 + 5) / 3', vars)).toBe(-5);
  });

  it('throws on unknown variables and division by zero', () => {
    expect(() => evaluateFormulaExpression('WW + UNKNOWN', { WW: 80 })).toThrow();
    expect(() => evaluateFormulaExpression('WW / 0', { WW: 80 })).toThrow(/zero/i);
    expect(() => evaluateFormulaExpression('WW / (PT - PT)', { WW: 80, PT: 90 })).toThrow(
      /zero/i,
    );
  });
});

describe('Final Term 1-3 Grade Summary', () => {
  it('returns IN PROGRESS when any term is null', () => {
    const summary = computeStudentFinalSummary(
      'stu-1',
      { 1: 88, 2: 90, 3: null },
      75,
    );
    expect(summary.finalGrade).toBeNull();
    expect(summary.remark).toBe('IN PROGRESS');
  });

  it('computes rounded final grade and PASSED / FAILED remarks', () => {
    const passed = computeStudentFinalSummary(
      'stu-1',
      { 1: 85, 2: 87, 3: 89 },
      75,
    );
    expect(passed.finalGrade).toBe(87);
    expect(passed.remark).toBe('PASSED');

    const failed = computeStudentFinalSummary(
      'stu-2',
      { 1: 72, 2: 74, 3: 75 },
      75,
    );
    expect(failed.finalGrade).toBe(74);
    expect(failed.remark).toBe('FAILED');
  });
});

describe('DO 015, s. 2026 Grade-Level Subjects, Starter Caps, & Zero-Based Mode', () => {
  it('returns grade-appropriate MATATAG learning areas with MAPEH default and split Music/PE optional', () => {
    const g1 = getSubjectsForGradeLevel(1);
    expect(g1.map((s) => s.name)).toEqual([
      'Language',
      'Reading and Literacy',
      'Mathematics',
      'Makabansa',
      'GMRC',
    ]);
    expect(g1.every((s) => s.defaultSelected)).toBe(true);

    const g3 = getSubjectsForGradeLevel(3);
    expect(g3.map((s) => s.name)).toContain('Science');
    expect(g3.map((s) => s.name)).toContain('Makabansa');

    const g5 = getSubjectsForGradeLevel(5);
    expect(g5.find((s) => s.name === 'EPP')?.recommendedPresetKey).toBe('revised-applied-20-60-20');
    expect(g5.find((s) => s.name === 'GMRC')?.recommendedPresetKey).toBe('revised-gmrc-20-50-30');
    expect(g5.find((s) => s.name === 'MAPEH')?.defaultSelected).toBe(true);
    expect(g5.find((s) => s.name === 'Music and Arts')?.defaultSelected).toBe(false);
    expect(g5.find((s) => s.name === 'Physical Education and Health')?.defaultSelected).toBe(false);

    const g8 = getSubjectsForGradeLevel(8);
    expect(g8.find((s) => s.name === 'TLE')?.recommendedPresetKey).toBe('revised-applied-20-60-20');
    expect(g8.find((s) => s.name === 'Values Education')?.recommendedPresetKey).toBe(
      'revised-gmrc-20-50-30',
    );
    expect(getRecommendedPresetKey('Makabansa', 2)).toBe('revised-core-20-50-30');
  });

  it('caps starter ST item counts at <= half of TE and supports zero_based mode (floor 60)', () => {
    const g5Starters = getStarterAssessmentsForClass(5, DEFAULT_GRADING_PRESETS[0]);
    const g5St1 = g5Starters.find((t) => t.title.includes('ST1'));
    const g5Te = g5Starters.find((t) => t.title.includes('(TE)'));
    expect(g5St1?.totalPoints).toBe(20);
    expect(g5Te?.totalPoints).toBe(40);
    expect((g5St1?.totalPoints ?? 0) <= (g5Te?.totalPoints ?? 0) / 2).toBe(true);

    const g8Starters = getStarterAssessmentsForClass(8, DEFAULT_GRADING_PRESETS[0]);
    const g8St1 = g8Starters.find((t) => t.title.includes('ST1'));
    const g8Te = g8Starters.find((t) => t.title.includes('(TE)'));
    expect(g8St1?.totalPoints).toBe(25);
    expect(g8Te?.totalPoints).toBe(50);

    const zeroBasedProfile: GradingProfile = {
      ...DEFAULT_GRADING_PRESETS[0],
      transmutationMode: 'zero_based',
    };
    expect(applyTransmutation(83.6, zeroBasedProfile)).toBe(84);
    expect(applyTransmutation(45.2, zeroBasedProfile)).toBe(60);
  });

  it('rounds each term grade to a whole number before computing the Final Grade mean', () => {
    // 84.4 -> 84, 84.4 -> 84, 84.7 -> 85 => mean (84+84+85)/3 = 84.33 => 84
    // (Whereas unrounded mean would be (84.4+84.4+84.7)/3 = 84.5 => 85)
    const summary = computeStudentFinalSummary(
      'stu-round',
      { 1: 84.4, 2: 84.4, 3: 84.7 },
      75,
    );
    expect(summary.quarterGrades).toEqual({ 1: 84, 2: 84, 3: 85 });
    expect(summary.finalGrade).toBe(84);
    expect(summary.remark).toBe('PASSED');
  });

  it('computes GMRC domain max points and scan scores from per-item domain tags', () => {
    expect(isGmrcProfile(DEFAULT_GRADING_PRESETS[2])).toBe(true);
    expect(isGmrcProfile(DEFAULT_GRADING_PRESETS[0])).toBe(false);

    const items = [
      { number: 1, type: 'mcq4' as const, correctAnswer: 'A', points: 2, domainCategoryId: 'ww_cog' as const },
      { number: 2, type: 'mcq4' as const, correctAnswer: 'B', points: 3, domainCategoryId: 'ww_aff' as const },
      { number: 3, type: 'tf' as const, correctAnswer: 'T', points: 1 }, // defaults to ww_cog
    ];
    expect(computeDomainPointsFromItems(items, 'ww')).toEqual({
      ww_cog: 3,
      ww_aff: 3,
      pt_cog: 0,
      pt_aff: 0,
      pt_beh: 0,
    });

    const scanResults = [
      { itemNumber: 1, pointsEarned: 2 },
      { itemNumber: 2, pointsEarned: 0 },
      { itemNumber: 3, pointsEarned: 1 },
    ];
    expect(computeDomainScoresFromScan(items, scanResults, 'ww')).toEqual({
      ww_cog: 3,
      ww_aff: 0,
      pt_cog: 0,
      pt_aff: 0,
      pt_beh: 0,
    });
  });
});
