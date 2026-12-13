import type {
  AnswerKey,
  Assessment,
  Competency,
  GradingProfile,
  Quarter,
  ScanQueueItem,
  Student,
  Submission,
} from '../../types/models';
import {
  computeStudentQuarterGrade,
  type CategoryScoreResult,
  type QuarterGradeResult,
} from '../grading';

const QUARTERS: Quarter[] = [1, 2, 3];

export type RiskLevel = 'critical' | 'watch' | 'on_track' | 'no_data';

export type GradeDistributionBand =
  | '90–100'
  | '80–89'
  | '75–79'
  | '65–74'
  | '< 65'
  | 'No Scores';

export interface GradeDistributionBucket {
  band: GradeDistributionBand;
  count: number;
  percent: number;
}

export interface CategoryAverageSummary {
  categoryId: string;
  code: string;
  name: string;
  weight: number;
  color: string;
  averagePs: number | null;
  gradedCount: number;
}

export interface StudentInsightRow {
  student: Student;
  quarterGrade: QuarterGradeResult;
  riskLevel: RiskLevel;
  reasons: string[];
  missingAssessments: Assessment[];
  weakestCategory: CategoryScoreResult | null;
  strongestCategory: CategoryScoreResult | null;
  quarterTrend: Record<Quarter, number | null>;
  previousQuarterDelta: number | null;
}

export interface ComputeClassInsightsInput {
  students: Student[];
  assessments: Assessment[];
  submissions: Submission[];
  profile: GradingProfile;
  quarter: Quarter;
  allClassAssessments?: Assessment[];
  allClassSubmissions?: Submission[];
}

export interface ClassInsightsResult {
  quarter: Quarter;
  rows: StudentInsightRow[];
  totalStudents: number;
  gradedStudents: number;
  classAverage: number | null;
  passingCount: number;
  failingCount: number;
  criticalCount: number;
  watchCount: number;
  onTrackCount: number;
  noDataCount: number;
  totalMissingTasks: number;
  gradeDistribution: GradeDistributionBucket[];
  categoryAverages: CategoryAverageSummary[];
}

export type ItemDifficulty = 'Easy' | 'Moderate' | 'Difficult';

export interface ItemAnalysisRow {
  itemNumber: number;
  type: AnswerKey['items'][number]['type'];
  correctAnswer: string;
  points: number;
  competencyCode: string;
  attempts: number;
  correctCount: number;
  incorrectCount: number;
  blankCount: number;
  correctRate: number;
  difficulty: ItemDifficulty;
  choiceCounts: Record<string, number>;
  distractorCounts: Record<string, number>;
  topWrongChoice: string | null;
  topWrongChoiceCount: number;
}

export interface ItemAnalysisResult {
  answerKeyId: string;
  title: string;
  totalPapers: number;
  averageScore: number;
  maxScore: number;
  averagePercent: number;
  items: ItemAnalysisRow[];
  mostMissedItems: ItemAnalysisRow[];
}

export type MasteryBand =
  | 'mastered'
  | 'nearing_mastery'
  | 'needs_remediation'
  | 'not_assessed';

export type MasterySource = 'items' | 'assessments' | 'combined' | 'none';

export interface CompetencyMasteryRow {
  id: string;
  code: string;
  title: string;
  domain: string;
  weekLabel: string;
  competency: Competency | null;
  isFromAnswerKeyOnly: boolean;
  masteryPercent: number | null;
  band: MasteryBand;
  source: MasterySource;
  dataPoints: number;
  itemCorrectCount: number;
  itemAttempts: number;
  assessmentCount: number;
}

export interface ComputeCompetencyMasteryInput {
  competencies: Competency[];
  answerKeys: AnswerKey[];
  scanItems: ScanQueueItem[];
  assessments: Assessment[];
  submissions: Submission[];
}

export interface CompetencyMasteryResult {
  rows: CompetencyMasteryRow[];
  totalCount: number;
  assessedCount: number;
  masteredCount: number;
  nearingMasteryCount: number;
  needsRemediationCount: number;
  notAssessedCount: number;
}

export type RemarkTone = 'encouraging' | 'formal' | 'concise';
export type RemarkLanguage = 'en' | 'fil';

export interface GenerateRemarkOptions {
  passingGrade: number;
  tone: RemarkTone;
  language: RemarkLanguage;
  subject?: string;
}

const RISK_PRIORITY: Record<RiskLevel, number> = {
  critical: 0,
  watch: 1,
  on_track: 2,
  no_data: 3,
};

const GRADE_BAND_ORDER: GradeDistributionBand[] = [
  '90–100',
  '80–89',
  '75–79',
  '65–74',
  '< 65',
  'No Scores',
];

function roundToOneDecimal(value: number): number {
  return Math.round((value + 1e-9) * 10) / 10;
}

function compareStudentsAlphabetically(a: Student, b: Student): number {
  const lastCmp = a.lastName.localeCompare(b.lastName, undefined, { sensitivity: 'base' });
  if (lastCmp !== 0) return lastCmp;
  const firstCmp = a.firstName.localeCompare(b.firstName, undefined, { sensitivity: 'base' });
  if (firstCmp !== 0) return firstCmp;
  return a.studentNumber - b.studentNumber;
}

function getGradeBand(transmutedGrade: number | null): GradeDistributionBand {
  if (transmutedGrade === null) return 'No Scores';
  if (transmutedGrade >= 90) return '90–100';
  if (transmutedGrade >= 80) return '80–89';
  if (transmutedGrade >= 75) return '75–79';
  if (transmutedGrade >= 65) return '65–74';
  return '< 65';
}

function deduplicateScanItemsForAnswerKey(
  answerKeyId: string,
  scanItems: ScanQueueItem[],
): ScanQueueItem[] {
  const unlinked: ScanQueueItem[] = [];
  const latestByStudent = new Map<string, ScanQueueItem>();

  for (const item of scanItems) {
    if (
      item.deletedAt !== null ||
      item.answerKeyId !== answerKeyId ||
      item.status === 'pending'
    ) {
      continue;
    }

    if (item.studentId === null) {
      unlinked.push(item);
      continue;
    }

    const existing = latestByStudent.get(item.studentId);
    if (!existing || item.updatedAt >= existing.updatedAt) {
      latestByStudent.set(item.studentId, item);
    }
  }

  return [...latestByStudent.values(), ...unlinked];
}

function getSeedChoicesForKeyItem(
  type: AnswerKey['items'][number]['type'],
  choiceCount: 4 | 5,
): string[] {
  if (type === 'tf') return ['T', 'F'];
  if (type === 'mcq5' || (type === 'mcq4' && choiceCount === 5)) {
    return type === 'mcq5' ? ['A', 'B', 'C', 'D', 'E'] : ['A', 'B', 'C', 'D'];
  }
  if (type === 'mcq4') return ['A', 'B', 'C', 'D'];
  return [];
}

function normalizeChoiceToken(
  raw: string | null | undefined,
  type: AnswerKey['items'][number]['type'],
): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (type === 'short') return trimmed;
  return trimmed.toUpperCase();
}

function getMasteryBand(masteryPercent: number | null): MasteryBand {
  if (masteryPercent === null) return 'not_assessed';
  if (masteryPercent >= 75) return 'mastered';
  if (masteryPercent >= 50) return 'nearing_mastery';
  return 'needs_remediation';
}

function formatAssessmentTitleList(assessments: Assessment[]): string {
  if (assessments.length <= 2) {
    return assessments.map((a) => a.title).join(', ');
  }
  return `${assessments[0].title}, ${assessments[1].title} +${assessments.length - 2} more`;
}

/**
 * Computes deterministic early-warning risk levels, grade distributions,
 * category performance, and T1-T3 trends for every active student in a class.
 */
export function computeClassInsights(
  input: ComputeClassInsightsInput,
): ClassInsightsResult {
  const {
    students,
    assessments,
    submissions,
    profile,
    quarter,
    allClassAssessments,
    allClassSubmissions,
  } = input;

  const activeStudents = students
    .filter((s) => s.deletedAt === null)
    .sort(compareStudentsAlphabetically);

  const activeQuarterAssessments = assessments
    .filter((a) => a.deletedAt === null && a.quarter === quarter)
    .sort((a, b) => a.orderIndex - b.orderIndex);

  const activeQuarterSubmissions = submissions.filter((s) => s.deletedAt === null);

  const multiQuarterAssessments = (allClassAssessments ?? assessments).filter(
    (a) => a.deletedAt === null,
  );
  const multiQuarterSubmissions = (allClassSubmissions ?? submissions).filter(
    (s) => s.deletedAt === null,
  );

  // Track which assessments have at least one graded score in the class so
  // ungraded future assessments without submission rows do not trigger false alerts.
  const assessmentsWithGradedScore = new Set<string>();
  const quarterSubmissionLookup = new Map<string, Submission>();
  for (const sub of activeQuarterSubmissions) {
    quarterSubmissionLookup.set(`${sub.assessmentId}::${sub.studentId}`, sub);
    if (sub.status === 'graded' && sub.score !== null) {
      assessmentsWithGradedScore.add(sub.assessmentId);
    }
  }

  const assessmentsByQuarter = new Map<Quarter, Assessment[]>();
  for (const q of QUARTERS) {
    assessmentsByQuarter.set(
      q,
      multiQuarterAssessments.filter((a) => a.quarter === q),
    );
  }

  const bandCounts = new Map<GradeDistributionBand, number>(
    GRADE_BAND_ORDER.map((band) => [band, 0]),
  );

  const categoryPsAccumulator = new Map<string, { sum: number; count: number }>();
  for (const cat of profile.categories) {
    categoryPsAccumulator.set(cat.id, { sum: 0, count: 0 });
  }

  let gradedStudents = 0;
  let gradedSum = 0;
  let passingCount = 0;
  let failingCount = 0;
  let criticalCount = 0;
  let watchCount = 0;
  let onTrackCount = 0;
  let noDataCount = 0;
  let totalMissingTasks = 0;

  const rows: StudentInsightRow[] = [];

  for (const student of activeStudents) {
    const quarterGrade = computeStudentQuarterGrade(
      student.id,
      activeQuarterAssessments,
      activeQuarterSubmissions,
      profile,
    );

    const missingAssessments: Assessment[] = [];
    for (const assessment of activeQuarterAssessments) {
      const sub = quarterSubmissionLookup.get(`${assessment.id}::${student.id}`);
      if (sub) {
        if (sub.status === 'missing' || (sub.status !== 'excused' && sub.score === null)) {
          missingAssessments.push(assessment);
        }
      } else if (assessmentsWithGradedScore.has(assessment.id)) {
        missingAssessments.push(assessment);
      }
    }

    const quarterTrend: Record<Quarter, number | null> = {
      1: null,
      2: null,
      3: null,
    };

    for (const q of QUARTERS) {
      if (q === quarter) {
        quarterTrend[q] = quarterGrade.transmutedGrade;
      } else {
        const qAssessments = assessmentsByQuarter.get(q) ?? [];
        if (qAssessments.length > 0) {
          const qResult = computeStudentQuarterGrade(
            student.id,
            qAssessments,
            multiQuarterSubmissions,
            profile,
          );
          quarterTrend[q] = qResult.transmutedGrade;
        }
      }
    }

    let previousQuarterDelta: number | null = null;
    if (quarter > 1) {
      const currentVal = quarterTrend[quarter];
      const prevVal = quarterTrend[(quarter - 1) as Quarter];
      if (currentVal !== null && prevVal !== null) {
        previousQuarterDelta = roundToOneDecimal(currentVal - prevVal);
      }
    }

    const gradedCategories = profile.categories
      .map((cat) => quarterGrade.categories[cat.id])
      .filter((c): c is CategoryScoreResult => Boolean(c && c.gradedCount > 0 && c.studentMax > 0));

    let weakestCategory: CategoryScoreResult | null = null;
    let strongestCategory: CategoryScoreResult | null = null;
    for (const catResult of gradedCategories) {
      const acc = categoryPsAccumulator.get(catResult.categoryId);
      if (acc) {
        acc.sum += catResult.ps;
        acc.count += 1;
      }
      if (!weakestCategory || catResult.ps < weakestCategory.ps) {
        weakestCategory = catResult;
      }
      if (!strongestCategory || catResult.ps > strongestCategory.ps) {
        strongestCategory = catResult;
      }
    }

    const transmuted = quarterGrade.transmutedGrade;
    const missingCount = missingAssessments.length;
    const missingRatio =
      activeQuarterAssessments.length >= 2
        ? missingCount / activeQuarterAssessments.length
        : 0;
    const lowCategories = gradedCategories.filter((c) => c.ps < 65);

    const isBelowPassing = transmuted !== null && transmuted < profile.passingGrade;
    const isCriticalMissing = missingCount >= 2;
    const isHighMissingRatio =
      activeQuarterAssessments.length >= 2 && missingRatio >= 0.3;

    const isNearPassing =
      !isBelowPassing &&
      transmuted !== null &&
      transmuted < profile.passingGrade + 5;
    const isSingleMissing = missingCount === 1;
    const hasLowCategory = lowCategories.length > 0;
    const hasQuarterDrop =
      previousQuarterDelta !== null && previousQuarterDelta <= -5;

    let riskLevel: RiskLevel;
    if (isBelowPassing || isCriticalMissing || isHighMissingRatio) {
      riskLevel = 'critical';
    } else if (isNearPassing || isSingleMissing || hasLowCategory || hasQuarterDrop) {
      riskLevel = 'watch';
    } else if (!quarterGrade.hasAnyScores && missingCount === 0) {
      riskLevel = 'no_data';
    } else {
      riskLevel = 'on_track';
    }

    const reasons: string[] = [];
    if (isBelowPassing && transmuted !== null) {
      reasons.push(
        `Term grade (${transmuted}) is below passing (${profile.passingGrade}).`,
      );
    } else if (isNearPassing && transmuted !== null) {
      reasons.push(
        `Term grade (${transmuted}) is within 5 points of passing (${profile.passingGrade}).`,
      );
    }

    if (missingCount >= 2) {
      reasons.push(
        `${missingCount} missing assessments (${formatAssessmentTitleList(missingAssessments)}).`,
      );
    } else if (missingCount === 1) {
      reasons.push(`1 missing assessment (${missingAssessments[0].title}).`);
    }

    if (isHighMissingRatio && missingCount === 1) {
      reasons.push(
        `Missing ${Math.round(missingRatio * 100)}% of term tasks.`,
      );
    }

    for (const lowCat of lowCategories) {
      reasons.push(
        `Low ${lowCat.name} (${lowCat.code}) average at ${roundToOneDecimal(lowCat.ps)}%.`,
      );
    }

    if (hasQuarterDrop && previousQuarterDelta !== null && transmuted !== null) {
      const prevQuarter = (quarter - 1) as Quarter;
      reasons.push(
        `Dropped ${Math.abs(previousQuarterDelta)} pts from T${prevQuarter} (${quarterTrend[prevQuarter]} → ${transmuted}).`,
      );
    }

    const band = getGradeBand(transmuted);
    bandCounts.set(band, (bandCounts.get(band) ?? 0) + 1);

    if (quarterGrade.hasAnyScores && transmuted !== null) {
      gradedStudents++;
      gradedSum += transmuted;
      if (quarterGrade.isPassing) {
        passingCount++;
      } else {
        failingCount++;
      }
    }

    totalMissingTasks += missingCount;
    if (riskLevel === 'critical') criticalCount++;
    else if (riskLevel === 'watch') watchCount++;
    else if (riskLevel === 'on_track') onTrackCount++;
    else noDataCount++;

    rows.push({
      student,
      quarterGrade,
      riskLevel,
      reasons,
      missingAssessments,
      weakestCategory,
      strongestCategory,
      quarterTrend,
      previousQuarterDelta,
    });
  }

  rows.sort((a, b) => {
    const riskDiff = RISK_PRIORITY[a.riskLevel] - RISK_PRIORITY[b.riskLevel];
    if (riskDiff !== 0) return riskDiff;
    return compareStudentsAlphabetically(a.student, b.student);
  });

  const totalStudents = activeStudents.length;
  const classAverage =
    gradedStudents > 0 ? roundToOneDecimal(gradedSum / gradedStudents) : null;

  const gradeDistribution: GradeDistributionBucket[] = GRADE_BAND_ORDER.map((band) => {
    const count = bandCounts.get(band) ?? 0;
    const percent = totalStudents > 0 ? roundToOneDecimal((count / totalStudents) * 100) : 0;
    return { band, count, percent };
  });

  const categoryAverages: CategoryAverageSummary[] = profile.categories.map((cat) => {
    const acc = categoryPsAccumulator.get(cat.id) ?? { sum: 0, count: 0 };
    return {
      categoryId: cat.id,
      code: cat.code,
      name: cat.name,
      weight: cat.weight,
      color: cat.color,
      averagePs: acc.count > 0 ? roundToOneDecimal(acc.sum / acc.count) : null,
      gradedCount: acc.count,
    };
  });

  return {
    quarter,
    rows,
    totalStudents,
    gradedStudents,
    classAverage,
    passingCount,
    failingCount,
    criticalCount,
    watchCount,
    onTrackCount,
    noDataCount,
    totalMissingTasks,
    gradeDistribution,
    categoryAverages,
  };
}

/**
 * Computes per-item difficulty, correct rates, and distractor counts for an AnswerKey
 * from non-pending, deduplicated Smart Scan queue items.
 */
export function computeItemAnalysis(
  answerKey: AnswerKey,
  scanItems: ScanQueueItem[],
): ItemAnalysisResult {
  const papers = deduplicateScanItemsForAnswerKey(answerKey.id, scanItems);
  const totalPapers = papers.length;

  const maxScore =
    answerKey.totalPoints > 0
      ? answerKey.totalPoints
      : answerKey.items.reduce((sum, item) => sum + (Number(item.points) || 0), 0);

  const averageScore =
    totalPapers > 0
      ? roundToOneDecimal(
          papers.reduce((sum, paper) => sum + paper.totalScore, 0) / totalPapers,
        )
      : 0;

  const averagePercent =
    totalPapers > 0 && maxScore > 0
      ? roundToOneDecimal((averageScore / maxScore) * 100)
      : 0;

  const items: ItemAnalysisRow[] = answerKey.items.map((keyItem) => {
    const choiceCounts: Record<string, number> = {};
    for (const seed of getSeedChoicesForKeyItem(keyItem.type, answerKey.choiceCount)) {
      choiceCounts[seed] = 0;
    }

    const distractorCounts: Record<string, number> = {};
    let correctCount = 0;
    let incorrectCount = 0;
    let blankCount = 0;

    for (const paper of papers) {
      const detail = paper.answers.find((a) => a.itemNumber === keyItem.number);
      const chosen = normalizeChoiceToken(
        detail?.selectedAnswer ?? detail?.detectedAnswer ?? null,
        keyItem.type,
      );

      if (!detail || chosen === null) {
        blankCount++;
        continue;
      }

      choiceCounts[chosen] = (choiceCounts[chosen] ?? 0) + 1;

      if (detail.isCorrect) {
        correctCount++;
      } else {
        incorrectCount++;
        distractorCounts[chosen] = (distractorCounts[chosen] ?? 0) + 1;
      }
    }

    const attempts = correctCount + incorrectCount + blankCount;
    const correctRate =
      attempts > 0 ? roundToOneDecimal((correctCount / attempts) * 100) : 0;

    let difficulty: ItemDifficulty;
    if (correctRate >= 80) difficulty = 'Easy';
    else if (correctRate >= 50) difficulty = 'Moderate';
    else difficulty = 'Difficult';

    let topWrongChoice: string | null = null;
    let topWrongChoiceCount = 0;
    for (const [choice, count] of Object.entries(distractorCounts)) {
      if (
        count > topWrongChoiceCount ||
        (count === topWrongChoiceCount &&
          count > 0 &&
          topWrongChoice !== null &&
          choice.localeCompare(topWrongChoice) < 0)
      ) {
        topWrongChoice = choice;
        topWrongChoiceCount = count;
      }
    }

    return {
      itemNumber: keyItem.number,
      type: keyItem.type,
      correctAnswer: keyItem.correctAnswer,
      points: keyItem.points,
      competencyCode: (keyItem.competencyCode ?? '').trim(),
      attempts,
      correctCount,
      incorrectCount,
      blankCount,
      correctRate,
      difficulty,
      choiceCounts,
      distractorCounts,
      topWrongChoice,
      topWrongChoiceCount,
    };
  });

  const mostMissedItems = items
    .filter((item) => item.attempts > 0 && item.correctRate < 60)
    .sort((a, b) => a.correctRate - b.correctRate || a.itemNumber - b.itemNumber);

  return {
    answerKeyId: answerKey.id,
    title: answerKey.title,
    totalPapers,
    averageScore,
    maxScore,
    averagePercent,
    items,
    mostMissedItems,
  };
}

/**
 * Combines Smart Scan item-level competency tagging and Class Record linked
 * assessment scores to compute mastery bands per MELCs competency.
 */
export function computeCompetencyMastery(
  input: ComputeCompetencyMasteryInput,
): CompetencyMasteryResult {
  const { competencies, answerKeys, scanItems, assessments, submissions } = input;

  const activeCompetencies = competencies.filter((c) => c.deletedAt === null);
  const activeAnswerKeys = answerKeys.filter((ak) => ak.deletedAt === null);
  const activeAssessments = assessments.filter((a) => a.deletedAt === null);
  const activeSubmissions = submissions.filter((s) => s.deletedAt === null);

  // Aggregate item-level attempts & correct counts by normalized competency code.
  const itemStatsByCode = new Map<
    string,
    { correctCount: number; attempts: number }
  >();

  for (const ak of activeAnswerKeys) {
    const papers = deduplicateScanItemsForAnswerKey(ak.id, scanItems);
    for (const keyItem of ak.items) {
      const code = (keyItem.competencyCode ?? '').trim().toUpperCase();
      if (!code) continue;

      let stats = itemStatsByCode.get(code);
      if (!stats) {
        stats = { correctCount: 0, attempts: 0 };
        itemStatsByCode.set(code, stats);
      }

      for (const paper of papers) {
        const detail = paper.answers.find((a) => a.itemNumber === keyItem.number);
        stats.attempts += 1;
        if (detail?.isCorrect) {
          stats.correctCount += 1;
        }
      }
    }
  }

  const assessmentById = new Map<string, Assessment>();
  for (const assessment of activeAssessments) {
    assessmentById.set(assessment.id, assessment);
  }

  const submissionsByAssessmentId = new Map<string, Submission[]>();
  for (const sub of activeSubmissions) {
    if (sub.status !== 'graded' || sub.score === null) continue;
    const list = submissionsByAssessmentId.get(sub.assessmentId);
    if (list) {
      list.push(sub);
    } else {
      submissionsByAssessmentId.set(sub.assessmentId, [sub]);
    }
  }

  const knownCodes = new Set<string>();
  const rows: CompetencyMasteryRow[] = [];

  for (const comp of activeCompetencies) {
    const normalizedCode = comp.code.trim().toUpperCase();
    if (normalizedCode) {
      knownCodes.add(normalizedCode);
    }

    const itemStats = normalizedCode ? itemStatsByCode.get(normalizedCode) : undefined;
    const hasItems = Boolean(itemStats && itemStats.attempts > 0);
    const itemPercent =
      hasItems && itemStats ? (itemStats.correctCount / itemStats.attempts) * 100 : 0;

    let assessmentScoreSum = 0;
    let assessmentMaxSum = 0;
    let assessmentSubCount = 0;
    let validLinkedAssessmentCount = 0;

    for (const assessmentId of comp.linkedAssessmentIds) {
      const assessment = assessmentById.get(assessmentId);
      if (!assessment || assessment.totalPoints <= 0) continue;
      validLinkedAssessmentCount++;
      const subs = submissionsByAssessmentId.get(assessmentId) ?? [];
      for (const sub of subs) {
        if (sub.score !== null) {
          assessmentScoreSum += sub.score;
          assessmentMaxSum += assessment.totalPoints;
          assessmentSubCount++;
        }
      }
    }

    const hasAssessments = assessmentMaxSum > 0 && assessmentSubCount > 0;
    const assessmentPercent = hasAssessments
      ? (assessmentScoreSum / assessmentMaxSum) * 100
      : 0;

    let source: MasterySource;
    let masteryPercent: number | null;
    let dataPoints: number;

    if (hasItems && hasAssessments && itemStats) {
      source = 'combined';
      masteryPercent = roundToOneDecimal((itemPercent + assessmentPercent) / 2);
      dataPoints = itemStats.attempts + assessmentSubCount;
    } else if (hasItems && itemStats) {
      source = 'items';
      masteryPercent = roundToOneDecimal(itemPercent);
      dataPoints = itemStats.attempts;
    } else if (hasAssessments) {
      source = 'assessments';
      masteryPercent = roundToOneDecimal(assessmentPercent);
      dataPoints = assessmentSubCount;
    } else {
      source = 'none';
      masteryPercent = null;
      dataPoints = 0;
    }

    rows.push({
      id: comp.id,
      code: comp.code.trim() || comp.code,
      title: comp.title,
      domain: comp.domain,
      weekLabel: comp.weekLabel,
      competency: comp,
      isFromAnswerKeyOnly: false,
      masteryPercent,
      band: getMasteryBand(masteryPercent),
      source,
      dataPoints,
      itemCorrectCount: itemStats?.correctCount ?? 0,
      itemAttempts: itemStats?.attempts ?? 0,
      assessmentCount: validLinkedAssessmentCount,
    });
  }

  // Surface competency codes tagged on Answer Keys that are not yet tracked in db.competencies.
  for (const [code, itemStats] of itemStatsByCode.entries()) {
    if (knownCodes.has(code)) continue;
    const hasItems = itemStats.attempts > 0;
    const masteryPercent = hasItems
      ? roundToOneDecimal((itemStats.correctCount / itemStats.attempts) * 100)
      : null;

    rows.push({
      id: `ak-code-${code}`,
      code,
      title: 'Tagged in Answer Key (not yet added to MELCs Tracker)',
      domain: 'Answer Key Tag',
      weekLabel: '',
      competency: null,
      isFromAnswerKeyOnly: true,
      masteryPercent,
      band: getMasteryBand(masteryPercent),
      source: hasItems ? 'items' : 'none',
      dataPoints: itemStats.attempts,
      itemCorrectCount: itemStats.correctCount,
      itemAttempts: itemStats.attempts,
      assessmentCount: 0,
    });
  }

  rows.sort((a, b) => {
    const aAssessed = a.masteryPercent !== null;
    const bAssessed = b.masteryPercent !== null;
    if (aAssessed !== bAssessed) return aAssessed ? -1 : 1;
    if (a.masteryPercent !== null && b.masteryPercent !== null) {
      if (a.masteryPercent !== b.masteryPercent) {
        return a.masteryPercent - b.masteryPercent;
      }
    }
    if (a.competency && b.competency && a.competency.orderIndex !== b.competency.orderIndex) {
      return a.competency.orderIndex - b.competency.orderIndex;
    }
    return a.code.localeCompare(b.code);
  });

  let masteredCount = 0;
  let nearingMasteryCount = 0;
  let needsRemediationCount = 0;
  let notAssessedCount = 0;

  for (const row of rows) {
    if (row.band === 'mastered') masteredCount++;
    else if (row.band === 'nearing_mastery') nearingMasteryCount++;
    else if (row.band === 'needs_remediation') needsRemediationCount++;
    else notAssessedCount++;
  }

  return {
    rows,
    totalCount: rows.length,
    assessedCount: rows.length - notAssessedCount,
    masteredCount,
    nearingMasteryCount,
    needsRemediationCount,
    notAssessedCount,
  };
}

/**
 * Generates a clean, copy-ready SF9 report card remark in English or Filipino
 * tailored to the learner's grade, missing tasks, category performance, and tone.
 */
export function generateStudentRemark(
  row: StudentInsightRow,
  options: GenerateRemarkOptions,
): string {
  const { passingGrade, tone, language, subject } = options;
  const firstName = row.student.firstName.trim() || row.student.lastName.trim();
  const grade = row.quarterGrade.transmutedGrade;
  const missingCount = row.missingAssessments.length;
  const strongest = row.strongestCategory;
  const weakest = row.weakestCategory;
  const subjectSuffixEn = subject?.trim() ? ` in ${subject.trim()}` : '';
  const subjectSuffixFil = subject?.trim() ? ` sa ${subject.trim()}` : '';

  if (language === 'fil') {
    if (row.riskLevel === 'no_data' || grade === null) {
      if (tone === 'concise') {
        return `Wala pang sapat na naitalang marka${subjectSuffixFil} para sa markahang ito.`;
      }
      if (tone === 'formal') {
        return `Si ${firstName} ay wala pang sapat na naitalang marka${subjectSuffixFil} upang mataya ang kanyang pag-unlad sa markahang ito.`;
      }
      return `Wala pang naitalang marka si ${firstName}${subjectSuffixFil} sa ngayon; inaasahan ang kanyang aktibong pakikilahok sa mga susunod na gawain.`;
    }

    if (row.riskLevel === 'critical') {
      const missingClause =
        missingCount > 0
          ? ` May ${missingCount} kulang na gawain na kailangang tapusin.`
          : '';
      const weakClause =
        weakest && weakest.ps < 65
          ? ` Nangangailangan ng dagdag na gabay sa ${weakest.name}.`
          : '';

      if (tone === 'concise') {
        const parts = [`Nangangailangan ng agarang gabay${subjectSuffixFil} (${grade}).`];
        if (missingCount > 0) parts.push(`${missingCount} kulang na gawain.`);
        if (weakest && weakest.ps < 65) parts.push(`Tutukan ang ${weakest.name}.`);
        return parts.join(' ');
      }
      if (tone === 'formal') {
        return `Si ${firstName} ay nakakuha ng markang ${grade}${subjectSuffixFil}, na nangangailangan ng pagpapabuti upang maabot ang pamantayang ${passingGrade}.${missingClause}${weakClause} Iminumungkahi ang pakikipag-ugnayan sa magulang at pagdalo sa remediation.`;
      }
      return `Kailangan ni ${firstName} ng karagdagang gabay at pagsasanay${subjectSuffixFil} (marka: ${grade}).${missingClause}${weakClause} Sa tulong ng regular na pagrepaso at gabay sa tahanan, tiyak na makahabol siya.`;
    }

    if (row.riskLevel === 'watch') {
      const focusArea =
        missingCount === 1
          ? `Tapusin ang kulang na ${row.missingAssessments[0].title}`
          : weakest && weakest.ps < 75
            ? `pagbutihin ang ${weakest.name}`
            : 'panatilihin ang tuloy-tuloy na pag-aaral';

      if (tone === 'concise') {
        const missingNote = missingCount > 0 ? `; ${missingCount} kulang na gawain` : '';
        return `Kailangan ng pagsubaybay${subjectSuffixFil} (${grade})${missingNote}.`;
      }
      if (tone === 'formal') {
        return `Si ${firstName} ay nagpakita ng katamtamang pag-unlad${subjectSuffixFil} na may markang ${grade}. Pinapayuhang ${focusArea} upang mapanatili ang magandang marka.`;
      }
      return `Maayos ang pagsusumikap ni ${firstName}${subjectSuffixFil} (marka: ${grade}), ngunit makatutulong kung mapagtuunan ang pagtupad sa bawat gawain—lalo na ang ${focusArea}.`;
    }

    // on_track (Filipino)
    const isHighHonor = grade >= 90;
    const strengthNote = strongest ? ` Lalo siyang mahusay sa ${strongest.name}.` : '';

    if (tone === 'concise') {
      return isHighHonor
        ? `Napakahusay na pagganap${subjectSuffixFil} (${grade}).`
        : `Maayos at tuloy-tuloy na pag-unlad${subjectSuffixFil} (${grade}).`;
    }
    if (tone === 'formal') {
      return isHighHonor
        ? `Si ${firstName} ay nagpamalas ng kahanga-hangang kahusayan${subjectSuffixFil} na may markang ${grade}.${strengthNote}`
        : `Si ${firstName} ay nagpakita ng kasiya-siyang pag-unlad${subjectSuffixFil} na may markang ${grade}.${strengthNote}`;
    }
    return isHighHonor
      ? `Kahanga-hanga ang ipinakitang husay at sipag ni ${firstName}${subjectSuffixFil} (marka: ${grade})!${strengthNote} Ipagpatuloy ang magandang halimbawa.`
      : `Maganda ang ipinapakitang pag-unlad ni ${firstName}${subjectSuffixFil} (marka: ${grade}).${strengthNote} Ipagpatuloy ang sipag sa pag-aaral.`;
  }

  // English remarks
  if (row.riskLevel === 'no_data' || grade === null) {
    if (tone === 'concise') {
      return `Insufficient recorded scores${subjectSuffixEn} for this term.`;
    }
    if (tone === 'formal') {
      return `${firstName} has insufficient recorded assessment scores${subjectSuffixEn} to evaluate term progress at this time.`;
    }
    return `${firstName} does not have enough recorded scores${subjectSuffixEn} yet; we look forward to seeing active participation in upcoming tasks.`;
  }

  if (row.riskLevel === 'critical') {
    const missingClause =
      missingCount > 0
        ? ` Completing ${missingCount} missing ${missingCount === 1 ? 'task' : 'tasks'} is essential.`
        : '';
    const weakClause =
      weakest && weakest.ps < 65 ? ` Extra support in ${weakest.name} is recommended.` : '';

    if (tone === 'concise') {
      const parts = [`Needs immediate intervention${subjectSuffixEn} (${grade}).`];
      if (missingCount > 0) parts.push(`${missingCount} missing.`);
      if (weakest && weakest.ps < 65) parts.push(`Focus on ${weakest.name}.`);
      return parts.join(' ');
    }
    if (tone === 'formal') {
      return `${firstName} earned a grade of ${grade}${subjectSuffixEn}, below the ${passingGrade} passing standard.${missingClause}${weakClause} Remediation and parent-teacher coordination are advised.`;
    }
    return `${firstName} needs extra guidance and steady follow-through${subjectSuffixEn} (grade: ${grade}).${missingClause}${weakClause} With consistent practice and support, steady improvement is well within reach.`;
  }

  if (row.riskLevel === 'watch') {
    const nextStep =
      missingCount === 1
        ? `completing ${row.missingAssessments[0].title}`
        : weakest && weakest.ps < 75
          ? `strengthening ${weakest.name}`
          : 'maintaining consistent study habits';

    if (tone === 'concise') {
      const missingNote = missingCount > 0 ? `; ${missingCount} missing task` : '';
      return `Needs close monitoring${subjectSuffixEn} (${grade})${missingNote}.`;
    }
    if (tone === 'formal') {
      return `${firstName} demonstrates developing proficiency${subjectSuffixEn} with a grade of ${grade}. Attention to ${nextStep} is recommended to stay comfortably above passing.`;
    }
    return `${firstName} is putting in effort${subjectSuffixEn} (grade: ${grade}) and will benefit from ${nextStep} to build stronger momentum.`;
  }

  // on_track (English)
  const isAdvancing = grade >= 90;
  const descriptor = isAdvancing ? 'Advancing' : grade >= 80 ? 'Benchmarking' : 'Connecting';
  const strengthNote = strongest ? ` Demonstrates strong performance in ${strongest.name}.` : '';

  if (tone === 'concise') {
    return isAdvancing
      ? `Advancing performance${subjectSuffixEn} (${grade}).`
      : `${descriptor} progress${subjectSuffixEn} (${grade}).`;
  }
  if (tone === 'formal') {
    return isAdvancing
      ? `${firstName} demonstrates Advancing proficiency${subjectSuffixEn} with a grade of ${grade}.${strengthNote}`
      : `${firstName} demonstrates ${descriptor} proficiency${subjectSuffixEn} with a grade of ${grade}.${strengthNote}`;
  }
  return isAdvancing
    ? `${firstName} shows Advancing dedication and mastery${subjectSuffixEn} (grade: ${grade})!${strengthNote} Keep up the inspiring work.`
    : `${firstName} is making steady, ${descriptor.toLowerCase()} progress${subjectSuffixEn} (grade: ${grade}).${strengthNote} Keep up the good habits!`;
}
