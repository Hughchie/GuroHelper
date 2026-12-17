import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  enqueueScanItem,
  syncGmrcDomainScanItemToClassRecord,
  syncScanItemToClassRecord,
} from '../../../db/repositories';
import {
  buildEmptyManualAnswers,
  gradeScannedAnswers,
  parseManualAnswerString,
} from '../../../lib/omr';
import type {
  AnswerKey,
  AnswerKeyItem,
  ScanQueueItem,
  ScannedAnswerDetail,
  Student,
  Submission,
} from '../../../types/models';
import {
  formatStudentLabel,
  scrollToElement,
  type ToastMessage,
} from '../smartScanHelpers';

export interface UseManualEntryParams {
  selectedAnswerKey: AnswerKey | null;
  selectedAnswerKeyId: string;
  targetAssessmentId: string;
  classStudents: Student[];
  classQueueItems: ScanQueueItem[];
  targetAssessmentSubmissions: Submission[];
  resolveDomainGroupId: (key: AnswerKey | undefined, assessmentId: string | null) => string | null;
  showToast: (text: string, tone?: ToastMessage['tone']) => void;
}

export function useManualEntry({
  selectedAnswerKey,
  selectedAnswerKeyId,
  targetAssessmentId,
  classStudents,
  classQueueItems,
  targetAssessmentSubmissions,
  resolveDomainGroupId,
  showToast,
}: UseManualEntryParams) {
  const [manualStudentId, setManualStudentId] = useState<string>('');
  const [manualQuickText, setManualQuickText] = useState<string>('');
  const [manualAnswers, setManualAnswers] = useState<ScannedAnswerDetail[]>([]);
  const [manualError, setManualError] = useState<string | null>(null);
  const [manualErrorNonce, setManualErrorNonce] = useState(0);
  const [manualSaving, setManualSaving] = useState<'sync' | 'next' | 'queue' | null>(null);
  const manualErrorRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!selectedAnswerKey) {
      setManualAnswers([]);
      return;
    }
    setManualAnswers(
      gradeScannedAnswers(buildEmptyManualAnswers(selectedAnswerKey), selectedAnswerKey).answers,
    );
    setManualQuickText('');
    setManualError(null);
  }, [selectedAnswerKey]);

  useEffect(() => {
    setManualStudentId((prev) =>
      prev && classStudents.some((s) => s.id === prev) ? prev : '',
    );
  }, [classStudents]);

  useEffect(() => {
    if (manualError) {
      scrollToElement(manualErrorRef.current);
    }
  }, [manualError, manualErrorNonce]);

  const submissionByStudentId = useMemo(() => {
    const map = new Map<string, Submission>();
    for (const sub of targetAssessmentSubmissions) {
      map.set(sub.studentId, sub);
    }
    return map;
  }, [targetAssessmentSubmissions]);

  const queuedByStudentId = useMemo(() => {
    const map = new Map<string, ScanQueueItem>();
    for (const item of classQueueItems) {
      if (!item.studentId || item.status === 'synced') continue;
      const matchesTarget = targetAssessmentId
        ? item.assessmentId === targetAssessmentId
        : selectedAnswerKeyId
          ? item.answerKeyId === selectedAnswerKeyId && !item.assessmentId
          : false;
      if (matchesTarget && !map.has(item.studentId)) {
        map.set(item.studentId, item);
      }
    }
    return map;
  }, [classQueueItems, targetAssessmentId, selectedAnswerKeyId]);

  const isStudentGradedForTarget = useCallback(
    (studentId: string): boolean => {
      const sub = submissionByStudentId.get(studentId);
      if (sub && sub.status === 'graded' && sub.score !== null) return true;
      if (queuedByStudentId.has(studentId)) return true;
      return false;
    },
    [submissionByStudentId, queuedByStudentId],
  );

  const ungradedStudents = useMemo(
    () => classStudents.filter((s) => !isStudentGradedForTarget(s.id)),
    [classStudents, isStudentGradedForTarget],
  );

  const findNextUngradedStudent = useCallback(
    (excludeStudentId?: string): Student | null => {
      const candidates = classStudents.filter(
        (s) => s.id !== excludeStudentId && !isStudentGradedForTarget(s.id),
      );
      if (candidates.length === 0) return null;
      if (!excludeStudentId) return candidates[0];
      const currentIdx = classStudents.findIndex((s) => s.id === excludeStudentId);
      if (currentIdx < 0) return candidates[0];
      const after = candidates.find(
        (s) => classStudents.findIndex((cs) => cs.id === s.id) > currentIdx,
      );
      return after ?? candidates[0];
    },
    [classStudents, isStudentGradedForTarget],
  );

  const manualKeyItemMap = useMemo(() => {
    const map = new Map<number, AnswerKeyItem>();
    if (selectedAnswerKey) {
      for (const ki of selectedAnswerKey.items) {
        map.set(ki.number, ki);
      }
    }
    return map;
  }, [selectedAnswerKey]);

  const manualGraded = useMemo(() => {
    if (!selectedAnswerKey) {
      return { answers: [], totalScore: 0, maxScore: 0, flaggedCount: 0 };
    }
    const base =
      manualAnswers.length === selectedAnswerKey.items.length
        ? manualAnswers
        : buildEmptyManualAnswers(selectedAnswerKey);
    return gradeScannedAnswers(base, selectedAnswerKey);
  }, [manualAnswers, selectedAnswerKey]);

  const manualPercent =
    manualGraded.maxScore > 0
      ? Math.round((manualGraded.totalScore / manualGraded.maxScore) * 100)
      : 0;

  const reportManualError = (msg: string) => {
    setManualError(msg);
    setManualErrorNonce((n) => n + 1);
  };

  const handleApplyManualQuickString = () => {
    if (!selectedAnswerKey) return;
    const parsed = parseManualAnswerString(manualQuickText, selectedAnswerKey);
    setManualAnswers(parsed);
    setManualError(null);
    const graded = gradeScannedAnswers(parsed, selectedAnswerKey);
    showToast(
      `Applied quick answers · ${graded.totalScore}/${graded.maxScore}`,
      'success',
    );
  };

  const handleManualItemAnswer = (itemNumber: number, nextSelectedAnswer: string | null) => {
    if (!selectedAnswerKey) return;
    setManualAnswers((prev) => {
      const base =
        prev.length === selectedAnswerKey.items.length
          ? prev
          : buildEmptyManualAnswers(selectedAnswerKey);
      const updated = base.map((ans) =>
        ans.itemNumber === itemNumber
          ? {
              ...ans,
              detectedAnswer: nextSelectedAnswer,
              selectedAnswer: nextSelectedAnswer,
              flagged: false,
            }
          : ans,
      );
      return gradeScannedAnswers(updated, selectedAnswerKey).answers;
    });
  };

  const handleClearManualAnswers = () => {
    if (!selectedAnswerKey) return;
    setManualAnswers(
      gradeScannedAnswers(buildEmptyManualAnswers(selectedAnswerKey), selectedAnswerKey).answers,
    );
    setManualQuickText('');
    setManualError(null);
  };

  const handleSelectNextUngraded = () => {
    setManualError(null);
    const next = findNextUngradedStudent(manualStudentId || undefined);
    if (!next) {
      showToast(
        'All students in this roster already have a score for the selected assessment.',
        'warning',
      );
      return;
    }
    setManualStudentId(next.id);
  };

  const handleSaveManualEntry = async (mode: 'sync' | 'next' | 'queue') => {
    if (!selectedAnswerKey) {
      reportManualError('Select or create an Answer Key first.');
      return;
    }
    if (!manualStudentId && !targetAssessmentId) {
      reportManualError('Select both a Student and a Target Assessment before saving.');
      return;
    }
    if (!manualStudentId) {
      reportManualError('Select a Student from the roster before saving.');
      return;
    }
    if (!targetAssessmentId) {
      reportManualError('Select or create a Target Assessment before saving.');
      return;
    }

    const student = classStudents.find((s) => s.id === manualStudentId) ?? null;
    setManualError(null);
    setManualSaving(mode);

    try {
      const created = await enqueueScanItem({
        classId: selectedAnswerKey.classId,
        answerKeyId: selectedAnswerKey.id,
        assessmentId: targetAssessmentId,
        studentId: manualStudentId,
        detectedStudentNumber: student?.studentNumber ?? null,
        entryMode: 'manual',
        imageDataUrl: '',
        status: 'graded',
        answers: manualGraded.answers,
        totalScore: manualGraded.totalScore,
        maxScore: manualGraded.maxScore,
        flaggedCount: 0,
      });

      if (mode === 'queue') {
        setManualAnswers(
          gradeScannedAnswers(buildEmptyManualAnswers(selectedAnswerKey), selectedAnswerKey)
            .answers,
        );
        setManualQuickText('');
        showToast(
          `Saved to Review Queue (${manualGraded.totalScore}/${manualGraded.maxScore}) for ${student ? formatStudentLabel(student) : 'student'}.`,
          'success',
        );
        return;
      }

      const manualDomainGroupId = resolveDomainGroupId(selectedAnswerKey, targetAssessmentId);
      if (manualDomainGroupId) {
        await syncGmrcDomainScanItemToClassRecord(created.id, manualStudentId, manualDomainGroupId);
      } else {
        await syncScanItemToClassRecord(created.id, manualStudentId, targetAssessmentId);
      }

      if (mode === 'next') {
        const nextStudent = findNextUngradedStudent(manualStudentId);
        setManualAnswers(
          gradeScannedAnswers(buildEmptyManualAnswers(selectedAnswerKey), selectedAnswerKey)
            .answers,
        );
        setManualQuickText('');
        if (nextStudent) {
          setManualStudentId(nextStudent.id);
          showToast(
            `Synced ${manualGraded.totalScore}/${manualGraded.maxScore} · Next: ${formatStudentLabel(nextStudent)}`,
            'success',
          );
        } else {
          setManualStudentId('');
          showToast(
            `Synced ${manualGraded.totalScore}/${manualGraded.maxScore} · All students in roster are graded!`,
            'success',
          );
        }
      } else {
        showToast(
          `Synced ${manualGraded.totalScore}/${manualGraded.maxScore} to Class Record.`,
          'success',
        );
      }
    } catch (err) {
      reportManualError(err instanceof Error ? err.message : 'Unable to save manual entry.');
    } finally {
      setManualSaving(null);
    }
  };

  return {
    manualStudentId,
    setManualStudentId,
    manualQuickText,
    setManualQuickText,
    manualError,
    setManualError,
    manualErrorRef,
    manualSaving,
    manualGraded,
    manualPercent,
    manualKeyItemMap,
    submissionByStudentId,
    queuedByStudentId,
    ungradedStudents,
    isStudentGradedForTarget,
    handleApplyManualQuickString,
    handleManualItemAnswer,
    handleClearManualAnswers,
    handleSelectNextUngraded,
    handleSaveManualEntry,
  };
}
