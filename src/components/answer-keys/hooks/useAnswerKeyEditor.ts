import { useEffect, useMemo, useRef, useState } from 'react';
import {
  createAnswerKey,
  createAssessment,
  updateAnswerKey,
  updateAssessment,
} from '../../../db/repositories';
import {
  GMRC_DOMAIN_GROUPS,
  computeDomainPointsFromItems,
  resolveDomainCategoryId,
} from '../../../lib/grading';
import { getQuestionOptions } from '../../../lib/omr';
import { useAutoScrollIntoView } from '../../../lib/hooks/useAutoScrollIntoView';
import type {
  AnswerKey,
  AnswerKeyItem,
  Assessment,
  ClassSection,
  GmrcDomainCategoryId,
  GmrcDomainGroupType,
  Quarter,
  QuestionType,
} from '../../../types/models';
import {
  MAX_ITEMS,
  computeTotalPoints,
  createDefaultItems,
  formatPoints,
  parseBulkAnswerString,
  renumberItems,
  scrollToElement,
  type AnswerKeysFeedback,
  type EditorDraft,
  type EditorStats,
} from '../answerKeysHelpers';

export interface UseAnswerKeyEditorParams {
  activeClass: ClassSection | null;
  activeClassId: string | null;
  activeQuarter: Quarter;
  isGmrc: boolean;
  assessmentById: Map<string, Assessment>;
  assessmentsByDomainGroup: Map<string, Assessment[]>;
  setFeedback: (feedback: AnswerKeysFeedback | null) => void;
  onDownloadPdf: (key: AnswerKey) => Promise<void>;
}

export function useAnswerKeyEditor({
  activeClass,
  activeClassId,
  activeQuarter,
  isGmrc,
  assessmentById,
  assessmentsByDomainGroup,
  setFeedback,
  onDownloadPdf,
}: UseAnswerKeyEditorParams) {
  const [editor, setEditor] = useState<EditorDraft | null>(null);
  const [customCountInput, setCustomCountInput] = useState('20');
  const [bulkInput, setBulkInput] = useState('');
  const [bulkNotice, setBulkNotice] = useState<string | null>(null);
  const [showBulkHelper, setShowBulkHelper] = useState(false);
  const [showQuickAssessmentModal, setShowQuickAssessmentModal] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editorError, setEditorError] = useState<string | null>(null);
  const [editorErrorNonce, setEditorErrorNonce] = useState(0);
  const [invalidItemNumbers, setInvalidItemNumbers] = useState<number[]>([]);

  const editorErrorRef = useRef<HTMLDivElement | null>(null);
  const editorPaneRef = useAutoScrollIntoView<HTMLDivElement>(Boolean(editor), {
    triggerKey: editor ? (editor.id ?? 'new') : null,
  });
  const bulkHelperRef = useAutoScrollIntoView<HTMLDivElement>(showBulkHelper);

  useEffect(() => {
    if (editorError) {
      scrollToElement(editorErrorRef.current);
    }
  }, [editorError, editorErrorNonce]);

  const reportEditorError = (msg: string) => {
    setEditorError(msg);
    setEditorErrorNonce((n) => n + 1);
  };

  const liveTotalPoints = useMemo(
    () => (editor ? computeTotalPoints(editor.items) : 0),
    [editor],
  );

  const editorStats: EditorStats = useMemo(() => {
    if (!editor) {
      return {
        mcqCount: 0,
        tfCount: 0,
        shortCount: 0,
        answeredCount: 0,
        melcCount: 0,
      };
    }
    let mcqCount = 0;
    let tfCount = 0;
    let shortCount = 0;
    let answeredCount = 0;
    let melcCount = 0;

    for (const item of editor.items) {
      if (item.type === 'mcq4' || item.type === 'mcq5') mcqCount += 1;
      else if (item.type === 'tf') tfCount += 1;
      else shortCount += 1;

      if (item.type === 'short' || item.correctAnswer.trim().length > 0) {
        answeredCount += 1;
      }
      if (item.competencyCode && item.competencyCode.trim().length > 0) {
        melcCount += 1;
      }
    }

    return { mcqCount, tfCount, shortCount, answeredCount, melcCount };
  }, [editor]);

  const handleStartCreate = () => {
    setFeedback(null);
    setEditorError(null);
    setInvalidItemNumbers([]);
    setBulkInput('');
    setBulkNotice(null);
    setShowBulkHelper(false);
    setCustomCountInput('20');
    setEditor({
      id: null,
      title: '',
      assessmentId: null,
      domainGroupId: null,
      gmrcGroupType: 'ww',
      choiceCount: 4,
      items: createDefaultItems(20, 4),
    });
  };

  const handleStartEdit = (key: AnswerKey) => {
    setFeedback(null);
    setEditorError(null);
    setInvalidItemNumbers([]);
    setBulkInput('');
    setBulkNotice(null);
    setShowBulkHelper(false);
    const sorted = [...key.items].sort((a, b) => a.number - b.number);
    setCustomCountInput(String(sorted.length));
    const linkedGroupId =
      key.domainGroupId ??
      (key.assessmentId ? assessmentById.get(key.assessmentId)?.domainGroupId ?? null : null);
    const groupSiblings = linkedGroupId
      ? assessmentsByDomainGroup.get(linkedGroupId)
      : undefined;
    const inferredFromGroup = groupSiblings?.[0]?.domainGroupType;
    const inferredFromItems = sorted.some((i) => i.domainCategoryId?.startsWith('pt_'))
      ? 'pt'
      : 'ww';
    const gmrcGroupType: GmrcDomainGroupType = inferredFromGroup ?? inferredFromItems;
    setEditor({
      id: key.id,
      title: key.title,
      assessmentId: key.assessmentId,
      domainGroupId: linkedGroupId,
      gmrcGroupType,
      choiceCount: key.choiceCount,
      items: sorted.map((item) => ({
        number: item.number,
        type: item.type,
        correctAnswer: item.correctAnswer,
        points: item.points,
        competencyCode: item.competencyCode ?? '',
        ...(item.domainCategoryId ? { domainCategoryId: item.domainCategoryId } : {}),
      })),
    });
  };

  const handleChoiceCountChange = (nextChoiceCount: 4 | 5) => {
    setEditor((prev) => {
      if (!prev || prev.choiceCount === nextChoiceCount) return prev;
      const nextItems = prev.items.map((item) => {
        if (nextChoiceCount === 5 && item.type === 'mcq4') {
          return { ...item, type: 'mcq5' as const };
        }
        if (nextChoiceCount === 4 && item.type === 'mcq5') {
          const clearedAnswer =
            item.correctAnswer.toUpperCase() === 'E' ? '' : item.correctAnswer;
          return { ...item, type: 'mcq4' as const, correctAnswer: clearedAnswer };
        }
        return item;
      });
      return {
        ...prev,
        choiceCount: nextChoiceCount,
        items: nextItems,
      };
    });
  };

  const handleApplyItemCount = (requestedCount: number) => {
    const clamped = Math.max(1, Math.min(MAX_ITEMS, Math.round(requestedCount)));
    setCustomCountInput(String(clamped));
    setInvalidItemNumbers([]);
    setEditor((prev) => {
      if (!prev) return prev;
      if (clamped === prev.items.length) return prev;
      if (clamped < prev.items.length) {
        return {
          ...prev,
          items: renumberItems(prev.items.slice(0, clamped)),
        };
      }
      const defaultType: QuestionType = prev.choiceCount === 5 ? 'mcq5' : 'mcq4';
      const extra: AnswerKeyItem[] = Array.from(
        { length: clamped - prev.items.length },
        (_, idx) => ({
          number: prev.items.length + idx + 1,
          type: defaultType,
          correctAnswer: '',
          points: 1,
          competencyCode: '',
        }),
      );
      return {
        ...prev,
        items: [...prev.items, ...extra],
      };
    });
  };

  const handleUpdateItem = (itemNumber: number, patch: Partial<AnswerKeyItem>) => {
    setInvalidItemNumbers((prev) => prev.filter((n) => n !== itemNumber));
    setEditor((prev) => {
      if (!prev) return prev;
      let nextChoiceCount = prev.choiceCount;
      if (patch.type === 'mcq5') {
        nextChoiceCount = 5;
      }

      const nextItems = prev.items.map((item) => {
        if (item.number !== itemNumber) return item;
        const updated: AnswerKeyItem = { ...item, ...patch };
        if (patch.type && patch.type !== item.type) {
          const allowed = getQuestionOptions(patch.type);
          if (patch.type === 'short') {
            if (['A', 'B', 'C', 'D', 'E', 'T', 'F'].includes(item.correctAnswer)) {
              updated.correctAnswer = '';
            }
          } else if (!allowed.includes(item.correctAnswer.toUpperCase())) {
            updated.correctAnswer = '';
          } else {
            updated.correctAnswer = item.correctAnswer.toUpperCase();
          }
        }
        return updated;
      });

      return {
        ...prev,
        choiceCount: nextChoiceCount,
        items: nextItems,
      };
    });
  };

  const handleRemoveItem = (itemNumber: number) => {
    setEditor((prev) => {
      if (!prev || prev.items.length <= 1) return prev;
      const filtered = prev.items.filter((item) => item.number !== itemNumber);
      const renumbered = renumberItems(filtered);
      setCustomCountInput(String(renumbered.length));
      return {
        ...prev,
        items: renumbered,
      };
    });
  };

  const handleAddSingleItem = () => {
    setEditor((prev) => {
      if (!prev || prev.items.length >= MAX_ITEMS) return prev;
      const defaultType: QuestionType = prev.choiceCount === 5 ? 'mcq5' : 'mcq4';
      const nextItems: AnswerKeyItem[] = [
        ...prev.items,
        {
          number: prev.items.length + 1,
          type: defaultType,
          correctAnswer: '',
          points: 1,
          competencyCode: '',
        },
      ];
      setCustomCountInput(String(nextItems.length));
      return { ...prev, items: nextItems };
    });
  };

  const handleApplyBulkPaste = () => {
    if (!editor) return;
    const parsed = parseBulkAnswerString(bulkInput, editor.choiceCount);
    if (parsed.length === 0) {
      setBulkNotice(
        'No recognizable answers found. Try e.g. "ABCD..." or "1. A 2. B 3. T".',
      );
      return;
    }

    const hasNumbered = parsed.some((p) => p.number !== undefined);
    const maxTargetNumber = hasNumbered
      ? Math.max(...parsed.map((p) => p.number ?? 1))
      : parsed.length;
    const targetLen = Math.min(MAX_ITEMS, Math.max(editor.items.length, maxTargetNumber));

    const defaultType: QuestionType = editor.choiceCount === 5 ? 'mcq5' : 'mcq4';
    const nextItems: AnswerKeyItem[] = Array.from({ length: targetLen }, (_, idx) => {
      const existing = editor.items[idx];
      return existing
        ? { ...existing, number: idx + 1 }
        : {
            number: idx + 1,
            type: defaultType,
            correctAnswer: '',
            points: 1,
            competencyCode: '',
          };
    });

    let needs5Choices = editor.choiceCount === 5;
    let appliedCount = 0;

    parsed.forEach((entry, idx) => {
      const targetIdx = entry.number !== undefined ? entry.number - 1 : idx;
      if (targetIdx < 0 || targetIdx >= nextItems.length) return;
      if (entry.type === 'mcq5') needs5Choices = true;
      nextItems[targetIdx] = {
        ...nextItems[targetIdx],
        type: entry.type,
        correctAnswer: entry.correctAnswer,
      };
      appliedCount += 1;
    });

    const nextChoiceCount: 4 | 5 = needs5Choices ? 5 : editor.choiceCount;
    const normalizedItems = nextItems.map((item) =>
      nextChoiceCount === 5 && item.type === 'mcq4'
        ? { ...item, type: 'mcq5' as const }
        : item,
    );

    setCustomCountInput(String(normalizedItems.length));
    setInvalidItemNumbers([]);
    setEditor({
      ...editor,
      choiceCount: nextChoiceCount,
      items: normalizedItems,
    });
    setBulkNotice(
      `Applied ${appliedCount} answer${appliedCount === 1 ? '' : 's'} across ${normalizedItems.length} items.`,
    );
  };

  const handleSetAllPoints = (pts: number) => {
    setEditor((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        items: prev.items.map((item) => ({ ...item, points: pts })),
      };
    });
  };

  const handleCreateAndLinkAssessment = async (data: {
    categoryId: string;
    title: string;
    date: string;
    totalPoints: number;
    gmrcGroupType?: GmrcDomainGroupType;
  }) => {
    if (!activeClassId) return;
    if (data.gmrcGroupType && editor) {
      const groupId = crypto.randomUUID();
      const domainTotals = computeDomainPointsFromItems(
        editor.items,
        data.gmrcGroupType,
      );
      let primaryId: string | null = null;
      for (const domain of GMRC_DOMAIN_GROUPS[data.gmrcGroupType]) {
        const pts = domainTotals[domain.id] ?? 0;
        const created = await createAssessment({
          classId: activeClassId,
          quarter: activeQuarter,
          categoryId: domain.id,
          title: data.title,
          date: data.date,
          totalPoints: pts,
          domainGroupId: groupId,
          domainGroupType: data.gmrcGroupType,
        });
        if (!primaryId && pts > 0) primaryId = created.id;
        if (!primaryId) primaryId = created.id;
      }
      setEditor((prev) =>
        prev
          ? {
              ...prev,
              assessmentId: primaryId,
              domainGroupId: groupId,
              gmrcGroupType: data.gmrcGroupType!,
            }
          : prev,
      );
      setShowQuickAssessmentModal(false);
      setFeedback({
        type: 'success',
        message: `Created GMRC ${data.gmrcGroupType.toUpperCase()} assessment "${data.title}" with domain split and linked it.`,
      });
      return;
    }

    const created = await createAssessment({
      classId: activeClassId,
      quarter: activeQuarter,
      categoryId: data.categoryId,
      title: data.title,
      date: data.date,
      totalPoints: data.totalPoints,
    });
    setEditor((prev) =>
      prev ? { ...prev, assessmentId: created.id, domainGroupId: null } : prev,
    );
    setShowQuickAssessmentModal(false);
    setFeedback({
      type: 'success',
      message: `Created Class Record assessment "${created.title}" and linked it.`,
    });
  };

  const handleSyncLinkedAssessmentHps = async () => {
    if (!editor) return;
    if (editor.domainGroupId) {
      const siblings = assessmentsByDomainGroup.get(editor.domainGroupId) ?? [];
      const domainTotals = computeDomainPointsFromItems(
        editor.items,
        editor.gmrcGroupType,
      );
      for (const sibling of siblings) {
        await updateAssessment(sibling.id, {
          totalPoints: domainTotals[sibling.categoryId as GmrcDomainCategoryId] ?? 0,
        });
      }
      setFeedback({
        type: 'success',
        message: `Updated GMRC domain HPS breakdown (${GMRC_DOMAIN_GROUPS[editor.gmrcGroupType]
          .map((d) => `${d.code}: ${domainTotals[d.id]}`)
          .join(', ')}).`,
      });
      return;
    }
    if (!editor.assessmentId) return;
    const linked = assessmentById.get(editor.assessmentId);
    if (!linked || liveTotalPoints <= 0) return;
    await updateAssessment(linked.id, { totalPoints: liveTotalPoints });
    setFeedback({
      type: 'success',
      message: `Updated "${linked.title}" HPS to ${formatPoints(liveTotalPoints)} pts.`,
    });
  };

  const saveCurrentEditor = async (): Promise<AnswerKey | null> => {
    if (!editor || !activeClassId) return null;
    setEditorError(null);
    setInvalidItemNumbers([]);

    const trimmedTitle = editor.title.trim();
    if (!trimmedTitle) {
      reportEditorError('Please enter an Answer Key title (e.g., Quiz #1 or T1 Long Test).');
      return null;
    }

    if (editor.items.length < 1 || editor.items.length > MAX_ITEMS) {
      reportEditorError(`Answer keys must contain between 1 and ${MAX_ITEMS} items.`);
      return null;
    }

    const missingNumbers: number[] = [];
    const badPointsNumbers: number[] = [];

    for (const item of editor.items) {
      if (item.type !== 'short' && item.correctAnswer.trim() === '') {
        missingNumbers.push(item.number);
      }
      if (!Number.isFinite(Number(item.points)) || Number(item.points) <= 0) {
        badPointsNumbers.push(item.number);
      }
    }

    if (missingNumbers.length > 0) {
      setInvalidItemNumbers(missingNumbers);
      const preview = missingNumbers.slice(0, 6).map((n) => `#${n}`).join(', ');
      const suffix =
        missingNumbers.length > 6 ? ` (+${missingNumbers.length - 6} more)` : '';
      reportEditorError(`Please select the correct answer for item(s): ${preview}${suffix}.`);
      return null;
    }

    if (badPointsNumbers.length > 0) {
      setInvalidItemNumbers(badPointsNumbers);
      reportEditorError(
        `Points must be greater than 0 for item(s): ${badPointsNumbers
          .slice(0, 6)
          .map((n) => `#${n}`)
          .join(', ')}.`,
      );
      return null;
    }

    const linkedSingle = editor.assessmentId
      ? assessmentById.get(editor.assessmentId)
      : undefined;
    const isLinkedToEx =
      !editor.domainGroupId && linkedSingle?.categoryId === 'ex';
    const shouldTagDomains = isGmrc && !isLinkedToEx;

    const cleanItems: AnswerKeyItem[] = renumberItems(editor.items).map((item) => ({
      number: item.number,
      type: item.type,
      correctAnswer: item.correctAnswer.trim(),
      points: Math.round(Number(item.points) * 100) / 100,
      ...(item.competencyCode?.trim()
        ? { competencyCode: item.competencyCode.trim() }
        : {}),
      ...(shouldTagDomains
        ? {
            domainCategoryId: resolveDomainCategoryId(
              item.domainCategoryId,
              editor.gmrcGroupType,
            ),
          }
        : {}),
    }));

    const effectiveChoiceCount: 4 | 5 = cleanItems.some((i) => i.type === 'mcq5')
      ? 5
      : editor.choiceCount;
    const totalPoints = computeTotalPoints(cleanItems);

    setSaving(true);
    try {
      let saved: AnswerKey;
      if (editor.id) {
        saved = await updateAnswerKey(editor.id, {
          title: trimmedTitle,
          assessmentId: editor.assessmentId,
          domainGroupId: editor.domainGroupId,
          choiceCount: effectiveChoiceCount,
          items: cleanItems,
          totalPoints,
        });
      } else {
        saved = await createAnswerKey({
          classId: activeClassId,
          quarter: activeQuarter,
          assessmentId: editor.assessmentId,
          domainGroupId: editor.domainGroupId,
          title: trimmedTitle,
          choiceCount: effectiveChoiceCount,
          items: cleanItems,
          totalPoints,
        });
      }

      if (editor.domainGroupId) {
        const siblings = assessmentsByDomainGroup.get(editor.domainGroupId) ?? [];
        const domainTotals = computeDomainPointsFromItems(
          cleanItems,
          editor.gmrcGroupType,
        );
        for (const sibling of siblings) {
          const nextPts =
            domainTotals[sibling.categoryId as GmrcDomainCategoryId] ?? 0;
          if (sibling.totalPoints !== nextPts) {
            await updateAssessment(sibling.id, { totalPoints: nextPts });
          }
        }
      }
      return saved;
    } catch (err) {
      reportEditorError(err instanceof Error ? err.message : 'Unable to save answer key.');
      return null;
    } finally {
      setSaving(false);
    }
  };

  const handleSave = async (andDownloadPdf = false) => {
    const saved = await saveCurrentEditor();
    if (!saved) return;

    setEditor(null);
    if (andDownloadPdf && activeClass) {
      await onDownloadPdf(saved);
    } else {
      setFeedback({
        type: 'success',
        message: `Saved "${saved.title}" (${saved.items.length} items · ${formatPoints(saved.totalPoints)} pts).`,
      });
    }
  };

  const linkedEditorAssessment = editor?.assessmentId
    ? assessmentById.get(editor.assessmentId)
    : undefined;
  const linkedEditorGroupSiblings = editor?.domainGroupId
    ? assessmentsByDomainGroup.get(editor.domainGroupId) ?? []
    : [];
  const linkedEditorTotalPoints = editor?.domainGroupId
    ? linkedEditorGroupSiblings.reduce((s, a) => s + a.totalPoints, 0)
    : linkedEditorAssessment?.totalPoints;
  const editorShowsGmrcDomains =
    isGmrc &&
    !(
      !editor?.domainGroupId &&
      linkedEditorAssessment?.categoryId === 'ex'
    );
  const editorDomainTotals = useMemo(() => {
    if (!editor || !editorShowsGmrcDomains) return null;
    return computeDomainPointsFromItems(editor.items, editor.gmrcGroupType);
  }, [editor, editorShowsGmrcDomains]);

  return {
    editor,
    setEditor,
    customCountInput,
    setCustomCountInput,
    bulkInput,
    setBulkInput,
    bulkNotice,
    setBulkNotice,
    showBulkHelper,
    setShowBulkHelper,
    showQuickAssessmentModal,
    setShowQuickAssessmentModal,
    saving,
    editorError,
    setEditorError,
    invalidItemNumbers,
    editorErrorRef,
    editorPaneRef,
    bulkHelperRef,
    liveTotalPoints,
    editorStats,
    linkedEditorAssessment,
    linkedEditorTotalPoints,
    editorShowsGmrcDomains,
    editorDomainTotals,
    handleStartCreate,
    handleStartEdit,
    handleChoiceCountChange,
    handleApplyItemCount,
    handleUpdateItem,
    handleRemoveItem,
    handleAddSingleItem,
    handleApplyBulkPaste,
    handleSetAllPoints,
    handleCreateAndLinkAssessment,
    handleSyncLinkedAssessmentHps,
    handleSave,
  };
}
