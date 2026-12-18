import React, { useMemo, useRef, useState } from 'react';
import {
  bulkCreateCompetencies,
  createCompetency,
  softDeleteCompetency,
  updateCompetency,
} from '../../../db/repositories';
import { getStarterMelcsForClass, parseBulkMelcsText } from '../../../lib/curriculum';
import { useResetModalScroll } from '../../../lib/hooks/useAutoScrollIntoView';
import type {
  ClassSection,
  Competency,
  CompetencyStatus,
  Quarter,
} from '../../../types/models';
import type {
  CurriculumFeedback,
  MelcFormDraft,
  MelcStatusFilter,
} from '../curriculumHelpers';

export interface UseMelcManagerParams {
  activeClass: ClassSection | null;
  activeClassId: string | null;
  activeQuarter: Quarter;
  quarterCompetencies: Competency[] | undefined;
  setFeedback: (feedback: CurriculumFeedback | null) => void;
}

export function useMelcManager({
  activeClass,
  activeClassId,
  activeQuarter,
  quarterCompetencies,
  setFeedback,
}: UseMelcManagerParams) {
  const [melcSearch, setMelcSearch] = useState('');
  const [melcStatusFilter, setMelcStatusFilter] = useState<MelcStatusFilter>('all');

  const [melcModal, setMelcModal] = useState<MelcFormDraft | null>(null);
  const [melcFormError, setMelcFormError] = useState<string | null>(null);
  const [savingMelc, setSavingMelc] = useState(false);
  const melcErrorRef = useRef<HTMLDivElement | null>(null);

  const [bulkModalOpen, setBulkModalOpen] = useState(false);
  const [bulkRawText, setBulkRawText] = useState('');
  const [bulkSkipDuplicates, setBulkSkipDuplicates] = useState(true);
  const [importingBulk, setImportingBulk] = useState(false);

  const [linkingCompetency, setLinkingCompetency] = useState<Competency | null>(null);
  const [linkingAssessmentIds, setLinkingAssessmentIds] = useState<string[]>([]);
  const [savingLinks, setSavingLinks] = useState(false);

  const [confirmDeleteMelcId, setConfirmDeleteMelcId] = useState<string | null>(null);

  const melcModalScrollRef = useResetModalScroll<HTMLDivElement>(
    Boolean(melcModal),
    melcModal?.id ?? (melcModal ? 'new' : null),
  );
  const bulkModalScrollRef = useResetModalScroll<HTMLDivElement>(bulkModalOpen);
  const linkingModalScrollRef = useResetModalScroll<HTMLDivElement>(
    Boolean(linkingCompetency),
    linkingCompetency?.id ?? null,
  );

  const filteredCompetencies = useMemo(() => {
    const list = quarterCompetencies ?? [];
    const query = melcSearch.trim().toLowerCase();
    return list.filter((comp) => {
      if (melcStatusFilter !== 'all' && comp.status !== melcStatusFilter) {
        return false;
      }
      if (!query) return true;
      return (
        comp.code.toLowerCase().includes(query) ||
        comp.title.toLowerCase().includes(query) ||
        comp.domain.toLowerCase().includes(query) ||
        comp.weekLabel.toLowerCase().includes(query)
      );
    });
  }, [quarterCompetencies, melcSearch, melcStatusFilter]);

  const bulkPreviewItems = useMemo(
    () => parseBulkMelcsText(bulkRawText, activeQuarter),
    [bulkRawText, activeQuarter],
  );

  const handleLoadStarterMelcs = async () => {
    if (!activeClass) return;
    setFeedback(null);
    try {
      const starters = getStarterMelcsForClass(
        activeClass.gradeLevel,
        activeClass.subject,
        activeQuarter,
      );
      const inserted = await bulkCreateCompetencies(
        activeClass.id,
        activeQuarter,
        starters,
        { skipDuplicateCodes: true },
      );
      if (inserted.length === 0) {
        setFeedback({
          type: 'success',
          message: `All ${starters.length} starter MELCs for ${activeClass.subject} T${activeQuarter} are already in your tracker.`,
        });
      } else {
        const skipped = starters.length - inserted.length;
        setFeedback({
          type: 'success',
          message: `Loaded ${inserted.length} starter MELC${inserted.length === 1 ? '' : 's'} for Grade ${activeClass.gradeLevel} ${activeClass.subject} T${activeQuarter}${skipped > 0 ? ` (${skipped} duplicate skipped)` : ''}.`,
        });
      }
    } catch (err) {
      setFeedback({
        type: 'error',
        message:
          err instanceof Error ? err.message : 'Unable to load starter MELCs.',
      });
    }
  };

  const handleOpenAddMelc = () => {
    setMelcFormError(null);
    const nextNum = (quarterCompetencies?.length ?? 0) + 1;
    setMelcModal({
      id: null,
      code: `MELC-T${activeQuarter}-${String(nextNum).padStart(2, '0')}`,
      title: '',
      domain: '',
      weekLabel: '',
      status: 'planned',
      notes: '',
    });
  };

  const handleOpenEditMelc = (comp: Competency) => {
    setMelcFormError(null);
    setMelcModal({
      id: comp.id,
      code: comp.code,
      title: comp.title,
      domain: comp.domain,
      weekLabel: comp.weekLabel,
      status: comp.status,
      notes: comp.notes,
    });
  };

  const handleSaveMelc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!melcModal || !activeClassId) return;

    const code = melcModal.code.trim();
    const title = melcModal.title.trim();
    if (!code) {
      setMelcFormError('Please enter a MELC code (e.g. M7NS-Ia-1).');
      requestAnimationFrame(() =>
        melcErrorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }),
      );
      return;
    }
    if (!title) {
      setMelcFormError('Please enter the competency description.');
      requestAnimationFrame(() =>
        melcErrorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }),
      );
      return;
    }

    setSavingMelc(true);
    setMelcFormError(null);
    try {
      if (melcModal.id) {
        await updateCompetency(melcModal.id, {
          code,
          title,
          domain: melcModal.domain.trim(),
          weekLabel: melcModal.weekLabel.trim(),
          status: melcModal.status,
          notes: melcModal.notes.trim(),
        });
        setFeedback({ type: 'success', message: `Updated ${code}.` });
      } else {
        await createCompetency({
          classId: activeClassId,
          quarter: activeQuarter,
          code,
          title,
          domain: melcModal.domain.trim(),
          weekLabel: melcModal.weekLabel.trim(),
          status: melcModal.status,
          notes: melcModal.notes.trim(),
        });
        setFeedback({ type: 'success', message: `Added competency ${code}.` });
      }
      setMelcModal(null);
    } catch (err) {
      setMelcFormError(
        err instanceof Error ? err.message : 'Failed to save competency.',
      );
    } finally {
      setSavingMelc(false);
    }
  };

  const handleOpenBulkModal = (resetFields = false) => {
    if (resetFields) {
      setBulkRawText('');
      setBulkSkipDuplicates(true);
    }
    setBulkModalOpen(true);
  };

  const handleImportBulkMelcs = async () => {
    if (!activeClassId || bulkPreviewItems.length === 0) return;
    setImportingBulk(true);
    setFeedback(null);
    try {
      const inserted = await bulkCreateCompetencies(
        activeClassId,
        activeQuarter,
        bulkPreviewItems,
        { skipDuplicateCodes: bulkSkipDuplicates },
      );
      const skipped = bulkPreviewItems.length - inserted.length;
      setBulkModalOpen(false);
      setBulkRawText('');
      setFeedback({
        type: 'success',
        message:
          inserted.length > 0
            ? `Imported ${inserted.length} MELC${inserted.length === 1 ? '' : 's'}${skipped > 0 ? ` (${skipped} duplicate code${skipped === 1 ? '' : 's'} skipped)` : ''}.`
            : `No new MELCs added — all ${bulkPreviewItems.length} parsed codes already exist.`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message:
          err instanceof Error ? err.message : 'Unable to import pasted MELCs.',
      });
    } finally {
      setImportingBulk(false);
    }
  };

  const handleSetCompetencyStatus = async (
    comp: Competency,
    status: CompetencyStatus,
  ) => {
    if (comp.status === status) return;
    try {
      await updateCompetency(comp.id, { status });
    } catch (err) {
      setFeedback({
        type: 'error',
        message:
          err instanceof Error ? err.message : 'Unable to update pacing status.',
      });
    }
  };

  const handleOpenLinkAssessment = (comp: Competency) => {
    setLinkingCompetency(comp);
    setLinkingAssessmentIds([...comp.linkedAssessmentIds]);
  };

  const handleToggleAssessmentLink = (assessmentId: string) => {
    setLinkingAssessmentIds((prev) =>
      prev.includes(assessmentId)
        ? prev.filter((id) => id !== assessmentId)
        : [...prev, assessmentId],
    );
  };

  const handleSaveAssessmentLinks = async () => {
    if (!linkingCompetency) return;
    setSavingLinks(true);
    try {
      await updateCompetency(linkingCompetency.id, {
        linkedAssessmentIds: linkingAssessmentIds,
      });
      setFeedback({
        type: 'success',
        message: `Updated linked assessments for ${linkingCompetency.code}.`,
      });
      setLinkingCompetency(null);
    } catch (err) {
      setFeedback({
        type: 'error',
        message:
          err instanceof Error ? err.message : 'Unable to save assessment links.',
      });
    } finally {
      setSavingLinks(false);
    }
  };

  const handleDeleteMelc = async (comp: Competency) => {
    try {
      await softDeleteCompetency(comp.id);
      setConfirmDeleteMelcId(null);
      setFeedback({
        type: 'success',
        message: `Removed ${comp.code} from Term ${activeQuarter}.`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message:
          err instanceof Error ? err.message : 'Unable to delete competency.',
      });
    }
  };

  return {
    melcSearch,
    setMelcSearch,
    melcStatusFilter,
    setMelcStatusFilter,
    filteredCompetencies,
    melcModal,
    setMelcModal,
    melcFormError,
    savingMelc,
    melcErrorRef,
    melcModalScrollRef,
    bulkModalOpen,
    setBulkModalOpen,
    bulkRawText,
    setBulkRawText,
    bulkSkipDuplicates,
    setBulkSkipDuplicates,
    importingBulk,
    bulkPreviewItems,
    bulkModalScrollRef,
    linkingCompetency,
    setLinkingCompetency,
    linkingAssessmentIds,
    savingLinks,
    linkingModalScrollRef,
    confirmDeleteMelcId,
    setConfirmDeleteMelcId,
    handleLoadStarterMelcs,
    handleOpenAddMelc,
    handleOpenEditMelc,
    handleSaveMelc,
    handleOpenBulkModal,
    handleImportBulkMelcs,
    handleSetCompetencyStatus,
    handleOpenLinkAssessment,
    handleToggleAssessmentLink,
    handleSaveAssessmentLinks,
    handleDeleteMelc,
  };
}
