import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  createAnswerKey,
  softDeleteAnswerKey,
  updateSettings,
} from '../../../db/repositories';
import { downloadOmrSheetPdf } from '../../../lib/omr';
import type {
  AnswerKey,
  Assessment,
  ClassSection,
  Quarter,
  SchoolProfile,
} from '../../../types/models';
import type { AnswerKeysFeedback } from '../answerKeysHelpers';

export interface UseAnswerKeyActionsParams {
  activeClass: ClassSection | null;
  activeQuarter: Quarter;
  schoolProfile: SchoolProfile | null;
  assessmentById: Map<string, Assessment>;
  setFeedback: (feedback: AnswerKeysFeedback | null) => void;
  reportErrorFeedback: (msg: string) => void;
}

export function useAnswerKeyActions({
  activeClass,
  activeQuarter,
  schoolProfile,
  assessmentById,
  setFeedback,
  reportErrorFeedback,
}: UseAnswerKeyActionsParams) {
  const navigate = useNavigate();
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [downloadingKeyId, setDownloadingKeyId] = useState<string | null>(null);

  const handleDuplicateKey = async (key: AnswerKey) => {
    setFeedback(null);
    try {
      const copy = await createAnswerKey({
        classId: key.classId,
        quarter: key.quarter,
        assessmentId: key.assessmentId,
        domainGroupId: key.domainGroupId ?? null,
        title: `${key.title} (Copy)`,
        choiceCount: key.choiceCount,
        items: key.items.map((item) => ({ ...item })),
        totalPoints: key.totalPoints,
      });
      setFeedback({
        type: 'success',
        message: `Duplicated "${copy.title}".`,
      });
    } catch (err) {
      reportErrorFeedback(
        err instanceof Error ? err.message : 'Unable to duplicate answer key.',
      );
    }
  };

  const handleDeleteKey = async (key: AnswerKey) => {
    setFeedback(null);
    try {
      await softDeleteAnswerKey(key.id);
      setConfirmDeleteId(null);
      setFeedback({
        type: 'success',
        message: `Deleted "${key.title}".`,
      });
    } catch (err) {
      reportErrorFeedback(
        err instanceof Error ? err.message : 'Unable to delete answer key.',
      );
    }
  };

  const handleDownloadPdf = async (key: AnswerKey) => {
    if (!activeClass || downloadingKeyId) return;
    setDownloadingKeyId(key.id);
    setFeedback(null);
    try {
      const linkedAssessment = key.assessmentId
        ? assessmentById.get(key.assessmentId)
        : undefined;
      const filename = await downloadOmrSheetPdf({
        answerKey: key,
        classSection: activeClass,
        schoolProfile,
        assessmentTitle: linkedAssessment?.title,
        includeStudentNumberGrid: true,
      });
      setFeedback({
        type: 'success',
        message: `Downloaded printable OMR sheet: ${filename}`,
      });
    } catch (err) {
      reportErrorFeedback(
        err instanceof Error ? err.message : 'Unable to generate printable OMR PDF.',
      );
    } finally {
      setDownloadingKeyId(null);
    }
  };

  const handleOpenInSmartScan = async (key: AnswerKey) => {
    if (!activeClass) return;
    await updateSettings({
      activeClassId: activeClass.id,
      activeQuarter,
    });
    navigate(`/smart-scan?keyId=${encodeURIComponent(key.id)}`, {
      state: {
        answerKeyId: key.id,
        classId: activeClass.id,
        quarter: activeQuarter,
      },
    });
  };

  const handleOpenManualEntry = async (key: AnswerKey) => {
    await updateSettings({
      activeClassId: key.classId,
      activeQuarter: key.quarter,
    });
    navigate(`/smart-scan?keyId=${encodeURIComponent(key.id)}&tab=manual`, {
      state: {
        answerKeyId: key.id,
        classId: key.classId,
        quarter: key.quarter,
        tab: 'manual' as const,
      },
    });
  };

  return {
    confirmDeleteId,
    setConfirmDeleteId,
    downloadingKeyId,
    handleDuplicateKey,
    handleDeleteKey,
    handleDownloadPdf,
    handleOpenInSmartScan,
    handleOpenManualEntry,
  };
}
