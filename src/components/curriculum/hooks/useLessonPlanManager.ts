import React, { useMemo, useRef, useState } from 'react';
import {
  createLessonPlan,
  duplicateLessonPlan,
  softDeleteLessonPlan,
  updateLessonPlan,
} from '../../../db/repositories';
import { downloadLessonPlanPdf } from '../../../lib/curriculum';
import { useResetModalScroll } from '../../../lib/hooks/useAutoScrollIntoView';
import type {
  ClassSection,
  Competency,
  LessonPlan,
  LessonPlanType,
  Quarter,
  SchoolProfile,
} from '../../../types/models';
import {
  EMPTY_PROCEDURES,
  createEmptyLessonDraft,
  type ActiveTab,
  type CurriculumFeedback,
  type LessonFormDraft,
  type LessonStatusFilter,
  type LessonTypeFilter,
} from '../curriculumHelpers';

export interface UseLessonPlanManagerParams {
  activeClass: ClassSection | null;
  activeClassId: string | null;
  activeQuarter: Quarter;
  schoolProfile: SchoolProfile | null;
  quarterCompetencies: Competency[] | undefined;
  quarterLessonPlans: LessonPlan[] | undefined;
  competencyById: Map<string, Competency>;
  setActiveTab: (tab: ActiveTab) => void;
  setFeedback: (feedback: CurriculumFeedback | null) => void;
}

export function useLessonPlanManager({
  activeClass,
  activeClassId,
  activeQuarter,
  schoolProfile,
  quarterCompetencies,
  quarterLessonPlans,
  competencyById,
  setActiveTab,
  setFeedback,
}: UseLessonPlanManagerParams) {
  const [lessonTypeFilter, setLessonTypeFilter] = useState<LessonTypeFilter>('all');
  const [lessonStatusFilter, setLessonStatusFilter] =
    useState<LessonStatusFilter>('all');

  const [lessonModal, setLessonModal] = useState<LessonFormDraft | null>(null);
  const [lessonFormError, setLessonFormError] = useState<string | null>(null);
  const [savingLesson, setSavingLesson] = useState(false);
  const lessonErrorRef = useRef<HTMLDivElement | null>(null);
  const [confirmDeleteLessonId, setConfirmDeleteLessonId] = useState<string | null>(
    null,
  );

  const lessonModalScrollRef = useResetModalScroll<HTMLDivElement>(
    Boolean(lessonModal),
    lessonModal?.id ?? (lessonModal ? 'new' : null),
  );

  const filteredLessonPlans = useMemo(() => {
    const list = quarterLessonPlans ?? [];
    return list.filter((lp) => {
      if (lessonTypeFilter !== 'all' && lp.planType !== lessonTypeFilter) {
        return false;
      }
      if (lessonStatusFilter !== 'all' && lp.status !== lessonStatusFilter) {
        return false;
      }
      return true;
    });
  }, [quarterLessonPlans, lessonTypeFilter, lessonStatusFilter]);

  const handleDraftLessonFromMelc = (comp: Competency) => {
    setLessonFormError(null);
    setActiveTab('lessons');
    setLessonModal(createEmptyLessonDraft('dll', comp));
  };

  const handleOpenNewLesson = (planType: LessonPlanType) => {
    setLessonFormError(null);
    setLessonModal(createEmptyLessonDraft(planType));
  };

  const handleOpenEditLesson = (plan: LessonPlan) => {
    setLessonFormError(null);
    setLessonModal({
      id: plan.id,
      planType: plan.planType,
      status: plan.status,
      title: plan.title,
      weekLabel: plan.weekLabel,
      teachingDate: plan.teachingDate,
      competencyIds: [...plan.competencyIds],
      contentStandards: plan.contentStandards,
      performanceStandards: plan.performanceStandards,
      learningObjectives: plan.learningObjectives,
      contentTopic: plan.contentTopic,
      learningResources: plan.learningResources,
      procedures: { ...EMPTY_PROCEDURES, ...plan.procedures },
      remarks: plan.remarks,
      reflection: plan.reflection,
    });
  };

  const handleToggleLessonCompetency = (competencyId: string) => {
    setLessonModal((prev) => {
      if (!prev) return prev;
      const exists = prev.competencyIds.includes(competencyId);
      return {
        ...prev,
        competencyIds: exists
          ? prev.competencyIds.filter((id) => id !== competencyId)
          : [...prev.competencyIds, competencyId],
      };
    });
  };

  const handlePopulateObjectivesFromMelcs = () => {
    if (!lessonModal) return;
    const selected = lessonModal.competencyIds
      .map((id) => competencyById.get(id))
      .filter((c): c is Competency => Boolean(c));

    if (selected.length === 0) {
      setLessonFormError('Select at least one MELC above to populate objectives.');
      return;
    }

    setLessonFormError(null);
    const objectiveLines = selected.map((c) => `• [${c.code}] ${c.title}`).join('\n');
    const uniqueDomains = Array.from(
      new Set(selected.map((c) => c.domain.trim()).filter(Boolean)),
    ).join(' / ');
    const firstWeek = selected.find((c) => c.weekLabel.trim())?.weekLabel.trim() ?? '';

    setLessonModal((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        learningObjectives: objectiveLines,
        contentTopic: prev.contentTopic.trim() ? prev.contentTopic : uniqueDomains,
        weekLabel: prev.weekLabel.trim() ? prev.weekLabel : firstWeek,
        title: prev.title.trim()
          ? prev.title
          : `${selected[0].code}: ${selected[0].title.slice(0, 64)}`,
      };
    });
  };

  const handleSaveLesson = async (
    e: React.FormEvent,
    exportPdfAfterSave = false,
  ) => {
    e.preventDefault();
    if (!lessonModal || !activeClassId) return;

    const title = lessonModal.title.trim();
    if (!title) {
      setLessonFormError('Please enter a lesson title.');
      requestAnimationFrame(() =>
        lessonErrorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }),
      );
      return;
    }

    setSavingLesson(true);
    setLessonFormError(null);
    try {
      let saved: LessonPlan;
      if (lessonModal.id) {
        saved = await updateLessonPlan(lessonModal.id, {
          planType: lessonModal.planType,
          status: lessonModal.status,
          title,
          weekLabel: lessonModal.weekLabel.trim(),
          teachingDate: lessonModal.teachingDate.trim(),
          competencyIds: lessonModal.competencyIds,
          contentStandards: lessonModal.contentStandards.trim(),
          performanceStandards: lessonModal.performanceStandards.trim(),
          learningObjectives: lessonModal.learningObjectives.trim(),
          contentTopic: lessonModal.contentTopic.trim(),
          learningResources: lessonModal.learningResources.trim(),
          procedures: { ...lessonModal.procedures },
          remarks: lessonModal.remarks.trim(),
          reflection: lessonModal.reflection.trim(),
        });
      } else {
        saved = await createLessonPlan({
          classId: activeClassId,
          quarter: activeQuarter,
          planType: lessonModal.planType,
          status: lessonModal.status,
          title,
          weekLabel: lessonModal.weekLabel.trim(),
          teachingDate: lessonModal.teachingDate.trim(),
          competencyIds: lessonModal.competencyIds,
          contentStandards: lessonModal.contentStandards.trim(),
          performanceStandards: lessonModal.performanceStandards.trim(),
          learningObjectives: lessonModal.learningObjectives.trim(),
          contentTopic: lessonModal.contentTopic.trim(),
          learningResources: lessonModal.learningResources.trim(),
          procedures: { ...lessonModal.procedures },
          remarks: lessonModal.remarks.trim(),
          reflection: lessonModal.reflection.trim(),
        });
      }

      if (exportPdfAfterSave) {
        const filename = downloadLessonPlanPdf({
          lessonPlan: saved,
          classSection: activeClass,
          schoolProfile,
          competencies: quarterCompetencies ?? [],
        });
        setFeedback({
          type: 'success',
          message: `Saved "${saved.title}" and downloaded ${filename}.`,
        });
      } else {
        setFeedback({
          type: 'success',
          message: `${lessonModal.id ? 'Updated' : 'Created'} ${saved.planType.toUpperCase()} "${saved.title}".`,
        });
      }
      setLessonModal(null);
    } catch (err) {
      setLessonFormError(
        err instanceof Error ? err.message : 'Unable to save lesson plan.',
      );
    } finally {
      setSavingLesson(false);
    }
  };

  const handleDuplicateLesson = async (plan: LessonPlan) => {
    try {
      const copy = await duplicateLessonPlan(plan.id);
      setFeedback({
        type: 'success',
        message: `Duplicated as "${copy.title}".`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message:
          err instanceof Error ? err.message : 'Unable to duplicate lesson plan.',
      });
    }
  };

  const handleExportLessonPdf = (plan: LessonPlan) => {
    try {
      const filename = downloadLessonPlanPdf({
        lessonPlan: plan,
        classSection: activeClass,
        schoolProfile,
        competencies: quarterCompetencies ?? [],
      });
      setFeedback({
        type: 'success',
        message: `Downloaded ${filename}.`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message:
          err instanceof Error ? err.message : 'Unable to export lesson plan PDF.',
      });
    }
  };

  const handleDeleteLesson = async (plan: LessonPlan) => {
    try {
      await softDeleteLessonPlan(plan.id);
      setConfirmDeleteLessonId(null);
      setFeedback({
        type: 'success',
        message: `Deleted "${plan.title}".`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message:
          err instanceof Error ? err.message : 'Unable to delete lesson plan.',
      });
    }
  };

  return {
    lessonTypeFilter,
    setLessonTypeFilter,
    lessonStatusFilter,
    setLessonStatusFilter,
    filteredLessonPlans,
    lessonModal,
    setLessonModal,
    lessonFormError,
    savingLesson,
    lessonErrorRef,
    lessonModalScrollRef,
    confirmDeleteLessonId,
    setConfirmDeleteLessonId,
    handleDraftLessonFromMelc,
    handleOpenNewLesson,
    handleOpenEditLesson,
    handleToggleLessonCompetency,
    handlePopulateObjectivesFromMelcs,
    handleSaveLesson,
    handleDuplicateLesson,
    handleExportLessonPdf,
    handleDeleteLesson,
  };
}
