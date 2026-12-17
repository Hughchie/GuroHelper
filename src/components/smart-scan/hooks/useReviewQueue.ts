import { useEffect, useMemo, useRef, useState } from 'react';
import {
  syncGmrcDomainScanItemToClassRecord,
  syncScanItemToClassRecord,
  updateScanItem,
} from '../../../db/repositories';
import { INVALID_OMR_ANSWER, gradeScannedAnswers } from '../../../lib/omr';
import type {
  AnswerKey,
  AnswerKeyItem,
  ScanItemStatus,
  ScanQueueItem,
  ScannedAnswerDetail,
} from '../../../types/models';
import {
  hasUnresolvedMarkErrors,
  isUnresolvedMarkError,
  scrollToElement,
  type ToastMessage,
} from '../smartScanHelpers';

export interface UseReviewQueueParams {
  classQueueItems: ScanQueueItem[];
  answerKeyMap: Map<string, AnswerKey>;
  selectedAnswerKey: AnswerKey | null;
  targetAssessmentId: string;
  resolveDomainGroupId: (key: AnswerKey | undefined, assessmentId: string | null) => string | null;
  showToast: (text: string, tone?: ToastMessage['tone']) => void;
}

export function useReviewQueue({
  classQueueItems,
  answerKeyMap,
  selectedAnswerKey,
  targetAssessmentId,
  resolveDomainGroupId,
  showToast,
}: UseReviewQueueParams) {
  const [selectedQueueItemId, setSelectedQueueItemId] = useState<string | null>(null);
  const [flaggedOnly, setFlaggedOnly] = useState(false);
  const [syncingItemId, setSyncingItemId] = useState<string | null>(null);
  const [batchSyncing, setBatchSyncing] = useState(false);
  const [confirmNeedsReviewSync, setConfirmNeedsReviewSync] = useState(false);
  const [confirmSingleErrorSyncId, setConfirmSingleErrorSyncId] = useState<string | null>(null);
  const [inspectorErrorNonce, setInspectorErrorNonce] = useState(0);
  const [pendingScrollToFirstFlagged, setPendingScrollToFirstFlagged] = useState(false);
  const [batchBanner, setBatchBanner] = useState<{
    tone: 'warning' | 'error';
    message: string;
  } | null>(null);
  const [batchBannerNonce, setBatchBannerNonce] = useState(0);

  const inspectorErrorBannerRef = useRef<HTMLDivElement | null>(null);
  const batchErrorBannerRef = useRef<HTMLDivElement | null>(null);
  const itemCardRefs = useRef<Record<number, HTMLDivElement | null>>({});
  const paperInspectorRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (confirmNeedsReviewSync || batchBanner) {
      scrollToElement(batchErrorBannerRef.current);
    }
  }, [confirmNeedsReviewSync, batchBanner, batchBannerNonce]);

  useEffect(() => {
    if (classQueueItems.length === 0) {
      setSelectedQueueItemId(null);
      return;
    }
    setSelectedQueueItemId((prev) =>
      prev && classQueueItems.some((item) => item.id === prev)
        ? prev
        : classQueueItems[0].id,
    );
  }, [classQueueItems]);

  const selectedQueueItem = useMemo(
    () => classQueueItems.find((item) => item.id === selectedQueueItemId) ?? null,
    [classQueueItems, selectedQueueItemId],
  );

  useEffect(() => {
    if (confirmSingleErrorSyncId && selectedQueueItem?.id === confirmSingleErrorSyncId) {
      scrollToElement(inspectorErrorBannerRef.current);
    }
  }, [confirmSingleErrorSyncId, inspectorErrorNonce, selectedQueueItem?.id]);

  useEffect(() => {
    if (!pendingScrollToFirstFlagged) return;
    setPendingScrollToFirstFlagged(false);
    if (!selectedQueueItem) return;
    const firstFlagged = [...selectedQueueItem.answers]
      .sort((a, b) => a.itemNumber - b.itemNumber)
      .find((a) => a.flagged);
    if (firstFlagged) {
      scrollToElement(itemCardRefs.current[firstFlagged.itemNumber] ?? null);
    }
  }, [pendingScrollToFirstFlagged, flaggedOnly, selectedQueueItem]);

  const handleOverrideItemAnswer = async (
    queueItem: ScanQueueItem,
    itemNumber: number,
    nextSelectedAnswer: string | null,
    markReviewed = true,
  ) => {
    const key = answerKeyMap.get(queueItem.answerKeyId) ?? selectedAnswerKey;
    if (!key) {
      showToast('Original Answer Key for this scan was not found.', 'error');
      return;
    }

    const updatedInput: ScannedAnswerDetail[] = queueItem.answers.map((ans) =>
      ans.itemNumber === itemNumber
        ? {
            ...ans,
            selectedAnswer: nextSelectedAnswer,
            flagged: markReviewed ? false : ans.flagged,
          }
        : ans,
    );

    const graded = gradeScannedAnswers(updatedInput, key);
    const nextStatus: ScanItemStatus =
      queueItem.status === 'synced'
        ? 'synced'
        : graded.flaggedCount === 0
          ? 'graded'
          : 'needs_review';

    await updateScanItem(queueItem.id, {
      answers: graded.answers,
      totalScore: graded.totalScore,
      maxScore: graded.maxScore,
      flaggedCount: graded.flaggedCount,
      status: nextStatus,
    });
  };

  const handleClearAllFlags = async (queueItem: ScanQueueItem) => {
    const key = answerKeyMap.get(queueItem.answerKeyId) ?? selectedAnswerKey;
    if (!key) return;

    const unresolvedErrors = queueItem.answers.filter(isUnresolvedMarkError);
    const clearedInput = queueItem.answers.map((ans) =>
      isUnresolvedMarkError(ans)
        ? ans
        : {
            ...ans,
            flagged: false,
          },
    );
    const graded = gradeScannedAnswers(clearedInput, key);
    const nextStatus: ScanItemStatus =
      queueItem.status === 'synced'
        ? 'synced'
        : graded.flaggedCount === 0
          ? 'graded'
          : 'needs_review';

    await updateScanItem(queueItem.id, {
      answers: graded.answers,
      totalScore: graded.totalScore,
      maxScore: graded.maxScore,
      flaggedCount: graded.flaggedCount,
      status: nextStatus,
    });

    if (unresolvedErrors.length > 0) {
      showToast(
        `Cleared non-error flags. Choose an action for the ${unresolvedErrors.length} remaining 2-shaded/crossed-out item(s).`,
        'warning',
      );
    } else {
      showToast('All flagged items marked as reviewed.', 'success');
    }
  };

  const duplicateScanInfo = useMemo(() => {
    const groups = new Map<string, string[]>();
    for (const item of classQueueItems) {
      const effectiveAssessmentId = item.assessmentId ?? (targetAssessmentId || null);
      const itemKey = answerKeyMap.get(item.answerKeyId);
      const domainGroupId = resolveDomainGroupId(itemKey, effectiveAssessmentId);
      const targetKey = domainGroupId ? `group:${domainGroupId}` : effectiveAssessmentId;
      if (!item.studentId || !targetKey) continue;
      const key = `${item.studentId}::${targetKey}`;
      const list = groups.get(key);
      if (list) list.push(item.id);
      else groups.set(key, [item.id]);
    }
    const ids = new Set<string>();
    const countByItemId = new Map<string, number>();
    for (const list of groups.values()) {
      if (list.length >= 2) {
        for (const id of list) {
          ids.add(id);
          countByItemId.set(id, list.length);
        }
      }
    }
    return { ids, countByItemId };
  }, [classQueueItems, targetAssessmentId, answerKeyMap, resolveDomainGroupId]);

  const handleSyncSingle = async (
    queueItem: ScanQueueItem,
    forceInvalidUnresolved = false,
  ) => {
    const studentId = queueItem.studentId;
    const assessmentId = queueItem.assessmentId ?? (targetAssessmentId || null);

    if (!studentId || !assessmentId) {
      showToast('Select both a student and target assessment before syncing.', 'warning');
      return;
    }

    const dupCount = duplicateScanInfo.countByItemId.get(queueItem.id) ?? 0;
    if (dupCount >= 2) {
      showToast(
        `Duplicate paper error: ${dupCount} papers are assigned to this student for this assessment. Remove or reassign one before syncing.`,
        'error',
      );
      return;
    }

    const unresolved = queueItem.answers.filter(isUnresolvedMarkError);
    if (unresolved.length > 0 && !forceInvalidUnresolved) {
      setConfirmSingleErrorSyncId(queueItem.id);
      setInspectorErrorNonce((n) => n + 1);
      showToast(
        `Action required: ${unresolved.length} unresolved 2-shaded or crossed-out item(s) on this paper.`,
        'warning',
      );
      return;
    }

    setSyncingItemId(queueItem.id);
    setConfirmSingleErrorSyncId(null);
    try {
      let scoreToSync = queueItem.totalScore;
      let maxToSync = queueItem.maxScore;

      if (unresolved.length > 0 && forceInvalidUnresolved) {
        const key = answerKeyMap.get(queueItem.answerKeyId) ?? selectedAnswerKey;
        if (!key) {
          throw new Error('Original Answer Key for this scan was not found.');
        }
        const resolvedAnswers = queueItem.answers.map((ans) =>
          isUnresolvedMarkError(ans)
            ? { ...ans, selectedAnswer: INVALID_OMR_ANSWER, flagged: false }
            : ans,
        );
        const graded = gradeScannedAnswers(resolvedAnswers, key);
        await updateScanItem(queueItem.id, {
          answers: graded.answers,
          totalScore: graded.totalScore,
          maxScore: graded.maxScore,
          flaggedCount: graded.flaggedCount,
          status: graded.flaggedCount === 0 ? 'graded' : 'needs_review',
        });
        scoreToSync = graded.totalScore;
        maxToSync = graded.maxScore;
      }

      const itemKey = answerKeyMap.get(queueItem.answerKeyId) ?? selectedAnswerKey ?? undefined;
      const domainGroupId = resolveDomainGroupId(itemKey, assessmentId);
      if (domainGroupId) {
        await syncGmrcDomainScanItemToClassRecord(queueItem.id, studentId, domainGroupId);
      } else {
        await syncScanItemToClassRecord(queueItem.id, studentId, assessmentId);
      }
      showToast(`Synced ${scoreToSync}/${maxToSync} to Class Record.`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Sync failed.', 'error');
    } finally {
      setSyncingItemId(null);
    }
  };

  const queueStats = useMemo(() => {
    let needsReview = 0;
    let ready = 0;
    let synced = 0;

    for (const item of classQueueItems) {
      if (item.status === 'synced') synced += 1;
      else if (item.status === 'needs_review' || hasUnresolvedMarkErrors(item)) needsReview += 1;
      else if (item.status === 'graded') ready += 1;
    }

    return {
      total: classQueueItems.length,
      needsReview,
      ready,
      synced,
    };
  }, [classQueueItems]);

  const readySyncCandidates = useMemo(
    () =>
      classQueueItems.filter((item) => {
        if (item.status !== 'graded' || hasUnresolvedMarkErrors(item)) return false;
        if (duplicateScanInfo.ids.has(item.id)) return false;
        const effectiveAssessmentId = item.assessmentId ?? (targetAssessmentId || null);
        return Boolean(item.studentId && effectiveAssessmentId);
      }),
    [classQueueItems, targetAssessmentId, duplicateScanInfo],
  );

  const errorBlockedSyncCandidates = useMemo(
    () =>
      classQueueItems.filter((item) => {
        if (item.status === 'synced' || !hasUnresolvedMarkErrors(item)) return false;
        const effectiveAssessmentId = item.assessmentId ?? (targetAssessmentId || null);
        return Boolean(item.studentId && effectiveAssessmentId);
      }),
    [classQueueItems, targetAssessmentId],
  );

  const needsReviewSyncCandidates = useMemo(
    () =>
      classQueueItems.filter((item) => {
        if (item.status !== 'needs_review' || hasUnresolvedMarkErrors(item)) return false;
        if (duplicateScanInfo.ids.has(item.id)) return false;
        const effectiveAssessmentId = item.assessmentId ?? (targetAssessmentId || null);
        return Boolean(item.studentId && effectiveAssessmentId);
      }),
    [classQueueItems, targetAssessmentId, duplicateScanInfo],
  );

  const duplicateBlockedSyncCount = useMemo(
    () =>
      classQueueItems.filter(
        (item) => item.status !== 'synced' && duplicateScanInfo.ids.has(item.id),
      ).length,
    [classQueueItems, duplicateScanInfo],
  );

  const runBatchSync = async (itemsToSync: ScanQueueItem[]) => {
    if (itemsToSync.length === 0) return;
    setBatchSyncing(true);
    setConfirmNeedsReviewSync(false);
    setBatchBanner(null);
    let successCount = 0;

    try {
      for (const item of itemsToSync) {
        if (hasUnresolvedMarkErrors(item)) continue;
        if (duplicateScanInfo.ids.has(item.id)) continue;
        const effectiveAssessmentId = item.assessmentId ?? (targetAssessmentId || null);
        if (!item.studentId || !effectiveAssessmentId) continue;
        const itemKey = answerKeyMap.get(item.answerKeyId);
        const domainGroupId = resolveDomainGroupId(itemKey, effectiveAssessmentId);
        if (domainGroupId) {
          await syncGmrcDomainScanItemToClassRecord(item.id, item.studentId, domainGroupId);
        } else {
          await syncScanItemToClassRecord(item.id, item.studentId, effectiveAssessmentId);
        }
        successCount += 1;
      }

      if (duplicateBlockedSyncCount > 0 || errorBlockedSyncCandidates.length > 0) {
        const parts = [`Synced ${successCount} ready paper(s).`];
        if (duplicateBlockedSyncCount > 0) {
          parts.push(`Skipped ${duplicateBlockedSyncCount} duplicate paper(s).`);
        }
        if (errorBlockedSyncCandidates.length > 0) {
          parts.push(
            `Skipped ${errorBlockedSyncCandidates.length} paper(s) with unresolved 2-shaded/crossed-out errors.`,
          );
        }
        const msg = parts.join(' ');
        setBatchBanner({ tone: 'warning', message: msg });
        setBatchBannerNonce((n) => n + 1);
        showToast(msg, 'warning');
      } else {
        showToast(
          `Synced ${successCount} paper${successCount === 1 ? '' : 's'} to Class Record.`,
          'success',
        );
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Batch sync encountered an error.';
      setBatchBanner({ tone: 'error', message: msg });
      setBatchBannerNonce((n) => n + 1);
      showToast(msg, 'error');
    } finally {
      setBatchSyncing(false);
    }
  };

  const handleSyncAllReadyClick = () => {
    setBatchBanner(null);
    if (
      readySyncCandidates.length === 0 &&
      needsReviewSyncCandidates.length === 0 &&
      errorBlockedSyncCandidates.length === 0 &&
      duplicateBlockedSyncCount === 0
    ) {
      const msg =
        'Assign a student and assessment to un-synced papers before batch syncing.';
      setBatchBanner({ tone: 'warning', message: msg });
      setBatchBannerNonce((n) => n + 1);
      showToast(msg, 'warning');
      return;
    }

    if (readySyncCandidates.length === 0 && needsReviewSyncCandidates.length === 0) {
      const msg =
        duplicateBlockedSyncCount > 0
          ? `Cannot batch sync: ${duplicateBlockedSyncCount} duplicate paper(s) assigned to the same student & assessment. Remove or reassign duplicates first.`
          : `Cannot batch sync: ${errorBlockedSyncCandidates.length} paper(s) have unresolved 2-shaded or crossed-out errors. Review each item to decide what to do.`;
      setBatchBanner({ tone: 'error', message: msg });
      setBatchBannerNonce((n) => n + 1);
      showToast(msg, 'warning');
      return;
    }

    if (needsReviewSyncCandidates.length > 0) {
      setConfirmNeedsReviewSync(true);
      setBatchBannerNonce((n) => n + 1);
      return;
    }

    void runBatchSync(readySyncCandidates);
  };

  const inspectorAnswerKey = useMemo(() => {
    if (!selectedQueueItem) return null;
    return answerKeyMap.get(selectedQueueItem.answerKeyId) ?? selectedAnswerKey;
  }, [selectedQueueItem, answerKeyMap, selectedAnswerKey]);

  const inspectorKeyItemMap = useMemo(() => {
    const map = new Map<number, AnswerKeyItem>();
    if (inspectorAnswerKey) {
      for (const ki of inspectorAnswerKey.items) {
        map.set(ki.number, ki);
      }
    }
    return map;
  }, [inspectorAnswerKey]);

  const inspectorAnswers = useMemo(() => {
    if (!selectedQueueItem) return [];
    const list = [...selectedQueueItem.answers].sort((a, b) => a.itemNumber - b.itemNumber);
    return flaggedOnly ? list.filter((a) => a.flagged) : list;
  }, [selectedQueueItem, flaggedOnly]);

  const triggerScrollToFirstFlagged = () => {
    setFlaggedOnly(true);
    setPendingScrollToFirstFlagged(true);
  };

  return {
    selectedQueueItemId,
    setSelectedQueueItemId,
    selectedQueueItem,
    flaggedOnly,
    setFlaggedOnly,
    syncingItemId,
    batchSyncing,
    confirmNeedsReviewSync,
    setConfirmNeedsReviewSync,
    confirmSingleErrorSyncId,
    setConfirmSingleErrorSyncId,
    batchBanner,
    setBatchBanner,
    inspectorErrorBannerRef,
    batchErrorBannerRef,
    itemCardRefs,
    paperInspectorRef,
    duplicateScanInfo,
    queueStats,
    readySyncCandidates,
    errorBlockedSyncCandidates,
    needsReviewSyncCandidates,
    duplicateBlockedSyncCount,
    inspectorAnswerKey,
    inspectorKeyItemMap,
    inspectorAnswers,
    handleOverrideItemAnswer,
    handleClearAllFlags,
    handleSyncSingle,
    runBatchSync,
    handleSyncAllReadyClick,
    triggerScrollToFirstFlagged,
  };
}
