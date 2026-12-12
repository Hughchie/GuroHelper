import { describe, expect, it } from 'vitest';
import type { Assessment, GradingProfile, Submission } from '../../../types/models';
import {
  applyTransmutation,
  computeStudentFinalSummary,
  computeStudentQuarterGrade,
  DEFAULT_GRADING_PRESETS,
  DEPED_TRANSMUTATION_TABLE,
  evaluateFormulaExpression,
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

describe('DepEd Transmutation Table (DO 8, s. 2015)', () => {
  it('covers 0.00 to 100.00 with 41 contiguous brackets', () => {
    expect(DEPED_TRANSMUTATION_TABLE).toHaveLength(41);
    expect(DEPED_TRANSMUTATION_TABLE[0]).toEqual({ min: 100, max: 100, transmuted: 100 });
    expect(DEPED_TRANSMUTATION_TABLE[DEPED_TRANSMUTATION_TABLE.length - 1]).toEqual({
      min: 0,
      max: 3.99,
      transmuted: 60,
    });
  });

  it('transmutes exact DepEd boundaries and handles float precision', () => {
    expect(transmuteDepEd(100)).toBe(100);
    expect(transmuteDepEd(98.4)).toBe(99);
    expect(transmuteDepEd(98.39)).toBe(98);
    expect(transmuteDepEd(60.0)).toBe(75);
    expect(transmuteDepEd(59.99)).toBe(74);
    expect(transmuteDepEd(56.0)).toBe(74);
    expect(transmuteDepEd(4.0)).toBe(61);
    expect(transmuteDepEd(3.99)).toBe(60);
    expect(transmuteDepEd(0)).toBe(60);

    // Floating-point precision edge case: 74.3999999 rounds to 74.40 -> 84 (74.40-75.99)
    expect(transmuteDepEd(74.3999999)).toBe(84);
    expect(transmuteDepEd(74.39)).toBe(83);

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

describe('DepEd G1-10 Presets & Quarter Grade Calculation', () => {
  it('defines the 3 canonical DepEd G1-10 presets with passingGrade 75', () => {
    expect(DEFAULT_GRADING_PRESETS).toHaveLength(3);

    const [lang, sciMath, mapeh] = DEFAULT_GRADING_PRESETS;
    expect(lang.categories.map((c) => [c.code, c.weight])).toEqual([
      ['WW', 30],
      ['PT', 50],
      ['QA', 20],
    ]);
    expect(sciMath.categories.map((c) => [c.code, c.weight])).toEqual([
      ['WW', 40],
      ['PT', 40],
      ['QA', 20],
    ]);
    expect(mapeh.categories.map((c) => [c.code, c.weight])).toEqual([
      ['WW', 20],
      ['PT', 60],
      ['QA', 20],
    ]);
    for (const preset of DEFAULT_GRADING_PRESETS) {
      expect(preset.passingGrade).toBe(75);
      expect(preset.transmutationMode).toBe('deped');
    }
  });

  it('computes accurate weighted grades across all 3 DepEd presets', () => {
    const assessments = [
      makeAssessment('ww1', 'ww', 20, 0),
      makeAssessment('pt1', 'pt', 50, 1),
      makeAssessment('qa1', 'qa', 40, 2),
    ];
    // Student scores: WW 18/20 (90%), PT 40/50 (80%), QA 30/40 (75%)
    const submissions = [
      makeSubmission('ww1', 'stu-1', 18),
      makeSubmission('pt1', 'stu-1', 40),
      makeSubmission('qa1', 'stu-1', 30),
    ];

    // Languages (30/50/20): 90*0.3 + 80*0.5 + 75*0.2 = 27 + 40 + 15 = 82.00 -> 88
    const langRes = computeStudentQuarterGrade(
      'stu-1',
      assessments,
      submissions,
      DEFAULT_GRADING_PRESETS[0],
    );
    expect(langRes.hasAnyScores).toBe(true);
    expect(langRes.initialGrade).toBe(82);
    expect(langRes.transmutedGrade).toBe(88);
    expect(langRes.isPassing).toBe(true);

    // Science/Math (40/40/20): 90*0.4 + 80*0.4 + 75*0.2 = 36 + 32 + 15 = 83.00 -> 89
    const sciRes = computeStudentQuarterGrade(
      'stu-1',
      assessments,
      submissions,
      DEFAULT_GRADING_PRESETS[1],
    );
    expect(sciRes.initialGrade).toBe(83);
    expect(sciRes.transmutedGrade).toBe(89);

    // MAPEH/EPP/TLE (20/60/20): 90*0.2 + 80*0.6 + 75*0.2 = 18 + 48 + 15 = 81.00 -> 88
    const mapehRes = computeStudentQuarterGrade(
      'stu-1',
      assessments,
      submissions,
      DEFAULT_GRADING_PRESETS[2],
    );
    expect(mapehRes.initialGrade).toBe(81);
    expect(mapehRes.transmutedGrade).toBe(88);
  });

  it('excludes excused and ungraded submissions from studentMax and handles empty records', () => {
    const assessments = [
      makeAssessment('ww1', 'ww', 20, 0),
      makeAssessment('ww2', 'ww', 20, 1),
      makeAssessment('ww3', 'ww', 10, 2),
      makeAssessment('pt1', 'pt', 50, 3),
      makeAssessment('qa1', 'qa', 40, 4),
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

    // ww1 graded (16/20 = 80%), ww2 excused, ww3 ungraded; pt1 graded (45/50 = 90%), qa1 graded (32/40 = 80%)
    const submissions = [
      makeSubmission('ww1', 'stu-1', 16, 'graded'),
      makeSubmission('ww2', 'stu-1', null, 'excused'),
      makeSubmission('ww3', 'stu-1', null, 'missing'),
      makeSubmission('pt1', 'stu-1', 45, 'graded'),
      makeSubmission('qa1', 'stu-1', 32, 'graded'),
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
    // 80*0.3 + 90*0.5 + 80*0.2 = 24 + 45 + 16 = 85.00 -> 90
    expect(res.initialGrade).toBe(85);
    expect(res.transmutedGrade).toBe(90);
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

describe('Final Q1-Q4 Grade Summary', () => {
  it('returns IN PROGRESS when any quarter is null', () => {
    const summary = computeStudentFinalSummary(
      'stu-1',
      { 1: 88, 2: 90, 3: null, 4: null },
      75,
    );
    expect(summary.finalGrade).toBeNull();
    expect(summary.remark).toBe('IN PROGRESS');
  });

  it('computes rounded final grade and PASSED / FAILED remarks', () => {
    const passed = computeStudentFinalSummary(
      'stu-1',
      { 1: 85, 2: 86, 3: 88, 4: 87 },
      75,
    );
    expect(passed.finalGrade).toBe(87);
    expect(passed.remark).toBe('PASSED');

    const failed = computeStudentFinalSummary(
      'stu-2',
      { 1: 72, 2: 74, 3: 75, 4: 73 },
      75,
    );
    expect(failed.finalGrade).toBe(74);
    expect(failed.remark).toBe('FAILED');
  });
});
