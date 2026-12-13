import { describe, expect, it } from 'vitest';
import { DEFAULT_GRADING_PRESETS } from '../../grading';
import type {
  AnswerKey,
  Assessment,
  Competency,
  GradingProfile,
  Quarter,
  ScanQueueItem,
  Student,
  Submission,
} from '../../../types/models';
import {
  computeClassInsights,
  computeCompetencyMastery,
  computeItemAnalysis,
  generateStudentRemark,
} from '../index';

const BASE_META = {
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
  deletedAt: null,
  syncStatus: 'local' as const,
};

const DEPED_PROFILE: GradingProfile = DEFAULT_GRADING_PRESETS[0];

function makeStudent(
  id: string,
  firstName: string,
  lastName: string,
  studentNumber: number,
  deletedAt: string | null = null,
): Student {
  return {
    ...BASE_META,
    deletedAt,
    id,
    classId: 'class-1',
    lrn: `10000000000${studentNumber}`,
    lastName,
    firstName,
    middleInitial: 'A',
    gender: studentNumber % 2 === 0 ? 'F' : 'M',
    studentNumber,
    notes: '',
  };
}

function makeAssessment(
  id: string,
  quarter: Quarter,
  categoryId: string,
  title: string,
  totalPoints: number,
  orderIndex = 0,
): Assessment {
  return {
    ...BASE_META,
    id,
    classId: 'class-1',
    quarter,
    categoryId,
    title,
    date: '2026-07-01',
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

function makeAnswerKey(id: string, quarter: Quarter = 1): AnswerKey {
  return {
    ...BASE_META,
    id,
    classId: 'class-1',
    assessmentId: null,
    quarter,
    title: 'Quarter 1 Summative Quiz',
    choiceCount: 4,
    totalPoints: 4,
    items: [
      { number: 1, type: 'mcq4', correctAnswer: 'A', points: 1, competencyCode: 'EN7G-I-a-1' },
      { number: 2, type: 'mcq4', correctAnswer: 'B', points: 1, competencyCode: 'EN7G-I-a-1' },
      { number: 3, type: 'mcq4', correctAnswer: 'C', points: 1, competencyCode: 'EN7VC-I-b-2' },
      { number: 4, type: 'tf', correctAnswer: 'T', points: 1, competencyCode: 'EXTRA-CODE-9' },
    ],
  };
}

function makeScanItem(
  id: string,
  answerKeyId: string,
  studentId: string | null,
  status: ScanQueueItem['status'],
  choices: Array<string | null>,
  updatedAt = '2026-01-01T00:00:00.000Z',
): ScanQueueItem {
  const key = makeAnswerKey(answerKeyId);
  const answers = key.items.map((item, idx) => {
    const selected = choices[idx] ?? null;
    const isCorrect =
      selected !== null && selected.toUpperCase() === item.correctAnswer.toUpperCase();
    return {
      itemNumber: item.number,
      detectedAnswer: selected,
      selectedAnswer: selected,
      confidence: 0.98,
      flagged: selected === null,
      isCorrect,
      pointsEarned: isCorrect ? item.points : 0,
      maxPoints: item.points,
    };
  });
  const totalScore = answers.reduce((sum, a) => sum + a.pointsEarned, 0);

  return {
    ...BASE_META,
    updatedAt,
    id,
    classId: 'class-1',
    answerKeyId,
    assessmentId: null,
    studentId,
    detectedStudentNumber: null,
    imageDataUrl: '',
    status,
    answers,
    totalScore,
    maxScore: 4,
    flaggedCount: answers.filter((a) => a.flagged).length,
    syncedAt: null,
  };
}

function makeCompetency(
  id: string,
  code: string,
  title: string,
  linkedAssessmentIds: string[] = [],
  orderIndex = 0,
): Competency {
  return {
    ...BASE_META,
    id,
    classId: 'class-1',
    quarter: 1,
    code,
    title,
    domain: 'Grammar Awareness',
    weekLabel: 'Week 1',
    status: 'assessed',
    linkedAssessmentIds,
    notes: '',
    orderIndex,
  };
}

describe('computeClassInsights', () => {
  const wwCat = DEPED_PROFILE.categories[0].id;
  const ptCat = DEPED_PROFILE.categories[1].id;
  const qaCat = DEPED_PROFILE.categories[2].id;

  it('classifies critical, watch, on_track, and no_data learners deterministically and computes class stats', () => {
    const students = [
      makeStudent('s-critical-grade', 'Ana', 'Reyes', 1),
      makeStudent('s-critical-missing', 'Ben', 'Santos', 2),
      makeStudent('s-watch-near', 'Carla', 'Cruz', 3),
      makeStudent('s-watch-category', 'Dino', 'Lopez', 4),
      makeStudent('s-watch-drop', 'Eva', 'Mendoza', 5),
      makeStudent('s-ontrack', 'Fe', 'Aquino', 6),
      makeStudent('s-nodata', 'Gio', 'Navarro', 7),
      makeStudent('s-deleted', 'Deleted', 'User', 8, '2026-01-02T00:00:00.000Z'),
    ];

    const q1Assessments = [
      makeAssessment('q1-ww1', 1, wwCat, 'WW 1', 20, 0),
      makeAssessment('q1-pt1', 1, ptCat, 'PT 1', 50, 1),
      makeAssessment('q1-qa1', 1, qaCat, 'QA 1', 50, 2),
    ];

    const q2Assessments = [
      makeAssessment('q2-ww1', 2, wwCat, 'Q2 WW 1', 20, 0),
      makeAssessment('q2-pt1', 2, ptCat, 'Q2 PT 1', 50, 1),
      makeAssessment('q2-qa1', 2, qaCat, 'Q2 QA 1', 50, 2),
    ];

    // Evaluate Quarter 2 so we can test previousQuarterDelta <= -5 for Eva
    const allAssessments = [...q1Assessments, ...q2Assessments];
    const allSubmissions: Submission[] = [
      // s-critical-grade: Q2 failing (< 75) -> ~45% PS -> transmuted 71
      makeSubmission('q2-ww1', 's-critical-grade', 9),
      makeSubmission('q2-pt1', 's-critical-grade', 22),
      makeSubmission('q2-qa1', 's-critical-grade', 22),

      // s-critical-missing: 75% on 1 task (transmuted 84), missing 2 tasks (>= 2 missing -> critical)
      makeSubmission('q2-ww1', 's-critical-missing', 15),
      makeSubmission('q2-pt1', 's-critical-missing', null, 'missing'),

      // s-watch-near: Q2 grade in [75, 79] -> within passingGrade + 5 (65% -> transmuted 78)
      makeSubmission('q2-ww1', 's-watch-near', 13),
      makeSubmission('q2-pt1', 's-watch-near', 33),
      makeSubmission('q2-qa1', 's-watch-near', 33),

      // s-watch-category: overall >= 80, but WW category PS = 55% (< 65%)
      makeSubmission('q2-ww1', 's-watch-category', 11),
      makeSubmission('q2-pt1', 's-watch-category', 46),
      makeSubmission('q2-qa1', 's-watch-category', 44),

      // s-watch-drop: Q1 = 94 (90% PS), Q2 = 87 (80% PS) -> delta -7 <= -5
      makeSubmission('q1-ww1', 's-watch-drop', 18),
      makeSubmission('q1-pt1', 's-watch-drop', 45),
      makeSubmission('q1-qa1', 's-watch-drop', 45),
      makeSubmission('q2-ww1', 's-watch-drop', 16),
      makeSubmission('q2-pt1', 's-watch-drop', 40),
      makeSubmission('q2-qa1', 's-watch-drop', 40),

      // s-ontrack: 90% across all -> transmuted 93, no missing
      makeSubmission('q2-ww1', 's-ontrack', 18),
      makeSubmission('q2-pt1', 's-ontrack', 45),
      makeSubmission('q2-qa1', 's-ontrack', 45),

      // s-nodata: excused from all Q2 tasks so missingCount = 0 and hasAnyScores = false
      makeSubmission('q2-ww1', 's-nodata', null, 'excused'),
      makeSubmission('q2-pt1', 's-nodata', null, 'excused'),
      makeSubmission('q2-qa1', 's-nodata', null, 'excused'),
    ];

    const result = computeClassInsights({
      students,
      assessments: q2Assessments,
      submissions: allSubmissions,
      profile: DEPED_PROFILE,
      quarter: 2,
      allClassAssessments: allAssessments,
      allClassSubmissions: allSubmissions,
    });

    expect(result.totalStudents).toBe(7);
    expect(result.gradedStudents).toBe(6);
    expect(result.criticalCount).toBe(3);
    expect(result.watchCount).toBe(2);
    expect(result.onTrackCount).toBe(1);
    expect(result.noDataCount).toBe(1);
    expect(result.totalMissingTasks).toBe(2);
    expect(result.passingCount).toBe(4);
    expect(result.failingCount).toBe(2);

    const byId = new Map(result.rows.map((r) => [r.student.id, r]));

    expect(byId.get('s-critical-grade')?.riskLevel).toBe('critical');
    expect(byId.get('s-critical-grade')?.reasons.some((r) => r.includes('below passing'))).toBe(true);

    const missingRow = byId.get('s-critical-missing');
    expect(missingRow?.riskLevel).toBe('critical');
    expect(missingRow?.missingAssessments).toHaveLength(2);

    expect(byId.get('s-watch-near')?.riskLevel).toBe('critical');
    expect(byId.get('s-watch-category')?.riskLevel).toBe('watch');
    expect(byId.get('s-watch-category')?.weakestCategory?.code).toBe('WW');

    const dropRow = byId.get('s-watch-drop');
    expect(dropRow?.riskLevel).toBe('watch');
    expect(dropRow?.previousQuarterDelta).toBe(-8);
    expect(dropRow?.quarterTrend[1]).toBe(91);
    expect(dropRow?.quarterTrend[2]).toBe(83);

    expect(byId.get('s-ontrack')?.riskLevel).toBe('on_track');
    expect(byId.get('s-ontrack')?.strongestCategory).not.toBeNull();
    expect(byId.get('s-nodata')?.riskLevel).toBe('no_data');

    const distMap = new Map(result.gradeDistribution.map((b) => [b.band, b.count]));
    expect(distMap.get('90–100')).toBe(1);
    expect(distMap.get('85–89')).toBe(1);
    expect(distMap.get('80–84')).toBe(1);
    expect(distMap.get('75–79')).toBe(1);
    expect(distMap.get('< 75')).toBe(2);
    expect(distMap.get('No Scores')).toBe(1);

    expect(result.categoryAverages).toHaveLength(3);
    expect(result.classAverage).not.toBeNull();
  });

  it('flags critical when missing ratio >= 30% on 2+ assessments even with 1 missing task', () => {
    const students = [makeStudent('s1', 'Juan', 'Dela Cruz', 1)];
    const assessments = [
      makeAssessment('a1', 1, wwCat, 'Quiz 1', 20, 0),
      makeAssessment('a2', 1, ptCat, 'Task 1', 20, 1),
      makeAssessment('a3', 1, qaCat, 'Exam 1', 20, 2),
    ];
    const submissions = [
      makeSubmission('a1', 's1', 18),
      makeSubmission('a2', 's1', 18),
      makeSubmission('a3', 's1', null, 'missing'),
    ];

    const res = computeClassInsights({
      students,
      assessments,
      submissions,
      profile: DEPED_PROFILE,
      quarter: 1,
    });

    // 1 / 3 = 33.3% >= 30% -> critical
    expect(res.rows[0].riskLevel).toBe('critical');
    expect(res.rows[0].reasons.some((r) => r.includes('33%'))).toBe(true);
  });

  it('keeps ungraded future assessments out of missing count when no student is graded yet', () => {
    const students = [makeStudent('s1', 'Maria', 'Clara', 1)];
    const assessments = [
      makeAssessment('a1', 1, wwCat, 'Upcoming Quiz', 20, 0),
      makeAssessment('a2', 1, ptCat, 'Upcoming Task', 50, 1),
    ];

    const res = computeClassInsights({
      students,
      assessments,
      submissions: [],
      profile: DEPED_PROFILE,
      quarter: 1,
    });

    expect(res.rows[0].riskLevel).toBe('no_data');
    expect(res.rows[0].missingAssessments).toHaveLength(0);
  });
});

describe('computeItemAnalysis', () => {
  it('filters pending/deleted scans, deduplicates by studentId keeping latest, and keeps unlinked scans', () => {
    const key = makeAnswerKey('ak-1');
    const scanItems: ScanQueueItem[] = [
      // Student 1 older scan (ignored in favor of newer)
      makeScanItem('scan-1-old', 'ak-1', 's1', 'graded', ['A', 'A', 'A', 'F'], '2026-01-01T08:00:00Z'),
      // Student 1 newer scan (all correct)
      makeScanItem('scan-1-new', 'ak-1', 's1', 'synced', ['A', 'B', 'C', 'T'], '2026-01-01T10:00:00Z'),
      // Student 2 scan
      makeScanItem('scan-2', 'ak-1', 's2', 'graded', ['A', 'C', 'D', null], '2026-01-01T09:00:00Z'),
      // Unlinked scan 1
      makeScanItem('scan-u1', 'ak-1', null, 'needs_review', ['A', 'C', 'D', 'F'], '2026-01-01T09:05:00Z'),
      // Unlinked scan 2
      makeScanItem('scan-u2', 'ak-1', null, 'graded', ['A', 'D', 'D', 'F'], '2026-01-01T09:10:00Z'),
      // Pending scan (excluded)
      makeScanItem('scan-pending', 'ak-1', 's3', 'pending', ['B', 'C', 'D', 'F']),
      // Deleted scan (excluded)
      {
        ...makeScanItem('scan-del', 'ak-1', 's4', 'graded', ['B', 'C', 'D', 'F']),
        deletedAt: '2026-01-02T00:00:00Z',
      },
      // Different answer key (excluded)
      makeScanItem('scan-other', 'ak-other', 's5', 'graded', ['A', 'B', 'C', 'T']),
    ];

    const result = computeItemAnalysis(key, scanItems);

    expect(result.totalPapers).toBe(4);
    expect(result.maxScore).toBe(4);
    // Scores: s1=4, s2=1, u1=1, u2=1 -> avg = 1.75 -> 1.8
    expect(result.averageScore).toBe(1.8);
    expect(result.averagePercent).toBe(45);

    const item1 = result.items[0];
    expect(item1.correctCount).toBe(4);
    expect(item1.correctRate).toBe(100);
    expect(item1.difficulty).toBe('Easy');
    expect(item1.topWrongChoice).toBeNull();

    const item2 = result.items[1];
    expect(item2.correctCount).toBe(1);
    expect(item2.incorrectCount).toBe(3);
    expect(item2.correctRate).toBe(25);
    expect(item2.difficulty).toBe('Difficult');
    expect(item2.distractorCounts).toEqual({ C: 2, D: 1 });
    expect(item2.topWrongChoice).toBe('C');

    const item4 = result.items[3];
    expect(item4.blankCount).toBe(1);
    expect(item4.incorrectCount).toBe(2);
    expect(item4.correctCount).toBe(1);
    expect(item4.topWrongChoice).toBe('F');

    // Items 2, 3, 4 are < 60%
    expect(result.mostMissedItems.map((i) => i.itemNumber)).toEqual([2, 3, 4]);
  });
});

describe('computeCompetencyMastery', () => {
  it('combines item accuracy and linked assessment scores, surfaces extra key codes, and sorts lowest first', () => {
    const key = makeAnswerKey('ak-1');
    const scanItems: ScanQueueItem[] = [
      // EN7G-I-a-1 (items 1 & 2): p1 gets 2/2, p2 gets 1/2 -> 3/4 = 75%
      // EN7VC-I-b-2 (item 3): p1 gets 0/1, p2 gets 0/1 -> 0/2 = 0%
      // EXTRA-CODE-9 (item 4): p1 gets 1/1, p2 gets 0/1 -> 1/2 = 50%
      makeScanItem('p1', 'ak-1', 's1', 'graded', ['A', 'B', 'D', 'T']),
      makeScanItem('p2', 'ak-1', 's2', 'graded', ['A', 'C', 'D', 'F']),
    ];

    const assessments = [
      makeAssessment('assess-1', 1, DEPED_PROFILE.categories[0].id, 'Grammar Quiz', 20, 0),
      makeAssessment('assess-2', 1, DEPED_PROFILE.categories[1].id, 'Reading Task', 50, 1),
    ];

    const submissions: Submission[] = [
      // assess-1: 10/20 and 10/20 -> 50%
      makeSubmission('assess-1', 's1', 10),
      makeSubmission('assess-1', 's2', 10),
      // assess-2: 45/50 and 40/50 -> 85%
      makeSubmission('assess-2', 's1', 45),
      makeSubmission('assess-2', 's2', 40),
    ];

    const competencies: Competency[] = [
      makeCompetency('c1', ' en7g-i-a-1 ', 'Use correct grammar', ['assess-1'], 0),
      makeCompetency('c2', 'EN7VC-I-b-2', 'Identify genre', [], 1),
      makeCompetency('c3', 'EN7RC-I-c-3', 'Reading comprehension', ['assess-2'], 2),
      makeCompetency('c4', 'EN7WC-I-d-4', 'Unassessed writing competency', [], 3),
    ];

    const res = computeCompetencyMastery({
      competencies,
      answerKeys: [key],
      scanItems,
      assessments,
      submissions,
    });

    expect(res.totalCount).toBe(5);
    expect(res.assessedCount).toBe(4);
    expect(res.notAssessedCount).toBe(1);
    expect(res.needsRemediationCount).toBe(1); // EN7VC-I-b-2 (0%)
    expect(res.nearingMasteryCount).toBe(2); // EXTRA-CODE-9 (50%) and EN7G-I-a-1 ((75+50)/2 = 62.5%)
    expect(res.masteredCount).toBe(1); // EN7RC-I-c-3 (85%)

    // Sorted lowest-mastery assessed first, then unassessed
    expect(res.rows.map((r) => r.code)).toEqual([
      'EN7VC-I-b-2',
      'EXTRA-CODE-9',
      'en7g-i-a-1',
      'EN7RC-I-c-3',
      'EN7WC-I-d-4',
    ]);

    const combinedRow = res.rows.find((r) => r.code === 'en7g-i-a-1');
    expect(combinedRow?.source).toBe('combined');
    expect(combinedRow?.masteryPercent).toBe(62.5);
    expect(combinedRow?.band).toBe('nearing_mastery');

    const extraRow = res.rows.find((r) => r.code === 'EXTRA-CODE-9');
    expect(extraRow?.isFromAnswerKeyOnly).toBe(true);
    expect(extraRow?.source).toBe('items');
    expect(extraRow?.masteryPercent).toBe(50);

    const unassessedRow = res.rows[res.rows.length - 1];
    expect(unassessedRow.band).toBe('not_assessed');
    expect(unassessedRow.masteryPercent).toBeNull();
  });
});

describe('generateStudentRemark', () => {
  const wwCat = DEPED_PROFILE.categories[0].id;
  const ptCat = DEPED_PROFILE.categories[1].id;
  const qaCat = DEPED_PROFILE.categories[2].id;

  const students = [
    makeStudent('s-crit', 'Marco', 'Villanueva', 1),
    makeStudent('s-watch', 'Liza', 'Torres', 2),
    makeStudent('s-high', 'Sofia', 'Bautista', 3),
    makeStudent('s-none', 'Noah', 'Lim', 4),
  ];

  const assessments = [
    makeAssessment('a1', 1, wwCat, 'WW 1', 20, 0),
    makeAssessment('a2', 1, ptCat, 'PT 1', 50, 1),
    makeAssessment('a3', 1, qaCat, 'QA 1', 50, 2),
  ];

  const submissions: Submission[] = [
    makeSubmission('a1', 's-crit', 8),
    makeSubmission('a2', 's-crit', 20),
    makeSubmission('a3', 's-crit', null, 'missing'),

    makeSubmission('a1', 's-watch', 13),
    makeSubmission('a2', 's-watch', 33),
    makeSubmission('a3', 's-watch', 33),

    makeSubmission('a1', 's-high', 19),
    makeSubmission('a2', 's-high', 48),
    makeSubmission('a3', 's-high', 47),
  ];

  const insights = computeClassInsights({
    students,
    assessments,
    submissions,
    profile: DEPED_PROFILE,
    quarter: 1,
  });

  const rowMap = new Map(insights.rows.map((r) => [r.student.id, r]));

  it('produces clean English and Filipino remarks across all tones and risk levels', () => {
    const tones = ['encouraging', 'formal', 'concise'] as const;
    const languages = ['en', 'fil'] as const;
    const ids = ['s-crit', 's-watch', 's-high', 's-none'] as const;

    for (const id of ids) {
      const row = rowMap.get(id)!;
      for (const language of languages) {
        for (const tone of tones) {
          const text = generateStudentRemark(row, {
            passingGrade: 75,
            tone,
            language,
            subject: 'Mathematics',
          });
          expect(text.trim().length).toBeGreaterThan(15);
          expect(text).toContain('Mathematics');
          expect(text).not.toContain('  ');
        }
      }
    }

    const critFil = generateStudentRemark(rowMap.get('s-crit')!, {
      passingGrade: 75,
      tone: 'formal',
      language: 'fil',
      subject: 'Science',
    });
    expect(critFil).toContain('Marco');
    expect(critFil).toContain('Science');
    expect(critFil).toContain('75');

    const highEn = generateStudentRemark(rowMap.get('s-high')!, {
      passingGrade: 75,
      tone: 'encouraging',
      language: 'en',
    });
    expect(highEn).toContain('Sofia');
    expect(highEn).toContain('outstanding');
  });
});
