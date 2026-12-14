import type {
  Assessment,
  GradingProfile,
  Quarter,
  Submission,
} from '../../types/models';
import { evaluateFormulaExpression } from './formulaParser';
import { applyTransmutation } from './transmutation';

export interface CategoryScoreResult {
  categoryId: string;
  code: string;
  name: string;
  weight: number;
  hps: number;
  studentMax: number;
  total: number;
  ps: number;
  ws: number;
  gradedCount: number;
}

export interface QuarterGradeResult {
  studentId: string;
  categories: Record<string, CategoryScoreResult>;
  initialGrade: number;
  transmutedGrade: number | null;
  hasAnyScores: boolean;
  isPassing: boolean | null;
}

export interface FinalGradeSummary {
  studentId: string;
  quarterGrades: Record<Quarter, number | null>;
  finalGrade: number | null;
  remark: 'PASSED' | 'FAILED' | 'IN PROGRESS';
}

function roundToTwoDecimals(value: number): number {
  return Math.round((value + 1e-9) * 100) / 100;
}

/**
 * Computes a student's term grade breakdown, initial grade, and transmuted grade
 * for a given set of term assessments, submissions, and grading profile.
 */
export function computeStudentQuarterGrade(
  studentId: string,
  assessments: Assessment[],
  submissions: Submission[],
  profile: GradingProfile,
): QuarterGradeResult {
  const activeAssessments = assessments.filter((a) => a.deletedAt === null);

  const studentSubmissionMap = new Map<string, Submission>();
  for (const sub of submissions) {
    if (sub.studentId === studentId && sub.deletedAt === null) {
      studentSubmissionMap.set(sub.assessmentId, sub);
    }
  }

  const categories: Record<string, CategoryScoreResult> = {};
  let hasAnyScores = false;
  let totalStudentPoints = 0;
  let totalStudentMax = 0;

  for (const cat of profile.categories) {
    const catAssessments = activeAssessments.filter((a) => a.categoryId === cat.id);
    let hps = 0;
    let studentMax = 0;
    let total = 0;
    let gradedCount = 0;

    // Check if this category uses sub-weighted items (e.g., 2026 Examinations: ST1=30%, ST2=30%, TE=40%).
    const hasSubWeights = catAssessments.some((a) => typeof a.subWeight === 'number' && a.subWeight > 0);
    let activeSubWeightSum = 0;
    let subWeightedPsSum = 0;

    for (const assessment of catAssessments) {
      hps += assessment.totalPoints;
      const sub = studentSubmissionMap.get(assessment.id);

      // Excused or ungraded (no submission / score === null) do not count toward studentMax.
      if (!sub || sub.status === 'excused' || sub.score === null) {
        continue;
      }

      studentMax += assessment.totalPoints;
      total += sub.score;
      gradedCount++;
      hasAnyScores = true;

      if (hasSubWeights && assessment.totalPoints > 0) {
        const sw = assessment.subWeight ?? 0;
        if (sw > 0) {
          const itemPs = (sub.score / assessment.totalPoints) * 100;
          subWeightedPsSum += itemPs * sw;
          activeSubWeightSum += sw;
        }
      }
    }

    const ps =
      hasSubWeights && activeSubWeightSum > 0
        ? subWeightedPsSum / activeSubWeightSum
        : studentMax > 0
          ? (total / studentMax) * 100
          : 0;
    const ws = (ps * cat.weight) / 100;

    totalStudentPoints += total;
    totalStudentMax += studentMax;

    categories[cat.id] = {
      categoryId: cat.id,
      code: cat.code,
      name: cat.name,
      weight: cat.weight,
      hps,
      studentMax,
      total,
      ps,
      ws,
      gradedCount,
    };
  }

  if (!hasAnyScores) {
    return {
      studentId,
      categories,
      initialGrade: 0,
      transmutedGrade: null,
      hasAnyScores: false,
      isPassing: null,
    };
  }

  let rawInitialGrade = 0;

  if (profile.mode === 'points') {
    rawInitialGrade = totalStudentMax > 0 ? (totalStudentPoints / totalStudentMax) * 100 : 0;
    // Update each category's ws to reflect its share of total points when in points mode.
    for (const catResult of Object.values(categories)) {
      catResult.ws = totalStudentMax > 0 ? (catResult.total / totalStudentMax) * 100 : 0;
    }
  } else if (profile.mode === 'expression') {
    const expr = profile.formulaExpression?.trim() ?? '';
    if (expr.length > 0) {
      const vars: Record<string, number> = {};
      for (const catResult of Object.values(categories)) {
        vars[catResult.code] = catResult.ps;
      }
      try {
        rawInitialGrade = evaluateFormulaExpression(expr, vars);
      } catch {
        rawInitialGrade = 0;
      }
    }
  } else {
    // 'weighted': sum weighted scores across categories that have graded items,
    // normalized by active weight so partial-quarter records are not unfairly penalized.
    let activeWeight = 0;
    let activeWsSum = 0;
    for (const catResult of Object.values(categories)) {
      if (catResult.gradedCount > 0 && catResult.studentMax > 0) {
        activeWeight += catResult.weight;
        activeWsSum += catResult.ws;
      }
    }
    rawInitialGrade = activeWeight > 0 ? (activeWsSum / activeWeight) * 100 : 0;
  }

  const initialGrade = roundToTwoDecimals(rawInitialGrade);
  const transmutedGrade = applyTransmutation(initialGrade, profile);
  const isPassing = transmutedGrade >= profile.passingGrade;

  return {
    studentId,
    categories,
    initialGrade,
    transmutedGrade,
    hasAnyScores: true,
    isPassing,
  };
}

/**
 * Computes a student's final Term 1–Term 3 grade summary and passing remark.
 */
export function computeStudentFinalSummary(
  studentId: string,
  quarterGrades: Record<Quarter, number | null>,
  passingGrade: number,
): FinalGradeSummary {
  const roundedQuarters: Record<Quarter, number | null> = {
    1: quarterGrades[1] === null ? null : Math.round(quarterGrades[1]),
    2: quarterGrades[2] === null ? null : Math.round(quarterGrades[2]),
    3: quarterGrades[3] === null ? null : Math.round(quarterGrades[3]),
  };

  const q1 = roundedQuarters[1];
  const q2 = roundedQuarters[2];
  const q3 = roundedQuarters[3];

  if (q1 === null || q2 === null || q3 === null) {
    return {
      studentId,
      quarterGrades: roundedQuarters,
      finalGrade: null,
      remark: 'IN PROGRESS',
    };
  }

  const finalGrade = Math.round((q1 + q2 + q3) / 3);
  return {
    studentId,
    quarterGrades: roundedQuarters,
    finalGrade,
    remark: finalGrade >= passingGrade ? 'PASSED' : 'FAILED',
  };
}
