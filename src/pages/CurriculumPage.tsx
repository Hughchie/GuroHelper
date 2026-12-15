import React, { useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  AlertCircle,
  BookOpen,
  Calendar,
  Check,
  CheckCircle2,
  ClipboardPaste,
  Copy,
  Download,
  Edit3,
  FileText,
  Layers,
  Link2,
  ListChecks,
  Plus,
  Search,
  Sparkles,
  Tag,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { db } from '../db/database';
import {
  bulkCreateCompetencies,
  createCompetency,
  createLessonPlan,
  duplicateLessonPlan,
  softDeleteCompetency,
  softDeleteLessonPlan,
  updateCompetency,
  updateLessonPlan,
  updateSettings,
} from '../db/repositories';
import {
  downloadLessonPlanPdf,
  getStarterMelcsForClass,
  parseBulkMelcsText,
} from '../lib/curriculum';
import { EmptyState } from '../components/EmptyState';
import { GuideToggleButton, PageGuide } from '../components/PageGuide';
import { useResetModalScroll } from '../lib/hooks/useAutoScrollIntoView';
import type {
  Assessment,
  Competency,
  CompetencyStatus,
  GradingCategory,
  GradingProfile,
  LessonPlan,
  LessonPlanProcedures,
  LessonPlanStatus,
  LessonPlanType,
  Quarter,
} from '../types/models';

const QUARTERS: Quarter[] = [1, 2, 3];

type ActiveTab = 'melcs' | 'lessons';
type MelcStatusFilter = 'all' | CompetencyStatus;
type LessonTypeFilter = 'all' | LessonPlanType;
type LessonStatusFilter = 'all' | LessonPlanStatus;

const COMPETENCY_STATUS_META: Record<
  CompetencyStatus,
  { label: string; activeClass: string; pillClass: string }
> = {
  planned: {
    label: 'Planned',
    activeClass:
      'border-[#0038A8] bg-[#0038A8] text-white dark:border-[#009BDE] dark:bg-[#009BDE] dark:text-white',
    pillClass:
      'bg-[#EFF6FF] text-[#0038A8] dark:bg-[#38BDF8]/15 dark:text-[#38BDF8]',
  },
  taught: {
    label: 'Taught',
    activeClass:
      'border-[#D97706] bg-[#F59E0B] text-white dark:border-[#F59E0B] dark:bg-[#F59E0B] dark:text-[#111114]',
    pillClass:
      'bg-amber-50 text-[#D97706] dark:bg-[#F59E0B]/15 dark:text-[#F59E0B]',
  },
  assessed: {
    label: 'Assessed',
    activeClass:
      'border-[#15803D] bg-[#15803D] text-white dark:border-[#10B981] dark:bg-[#10B981] dark:text-[#111114]',
    pillClass:
      'bg-emerald-50 text-[#15803D] dark:bg-emerald-950/45 dark:text-[#10B981]',
  },
};

const LESSON_STATUS_META: Record<
  LessonPlanStatus,
  { label: string; badgeClass: string }
> = {
  draft: {
    label: 'Draft',
    badgeClass:
      'bg-slate-100 text-slate-700 dark:bg-white/[0.08] dark:text-zinc-300',
  },
  ready: {
    label: 'Ready',
    badgeClass:
      'bg-[#EFF6FF] text-[#0038A8] dark:bg-[#38BDF8]/15 dark:text-[#38BDF8]',
  },
  taught: {
    label: 'Taught',
    badgeClass:
      'bg-emerald-50 text-[#15803D] dark:bg-emerald-950/45 dark:text-[#10B981]',
  },
};

const PROCEDURE_FIELDS: ReadonlyArray<{
  letter: string;
  key: keyof LessonPlanProcedures;
  label: string;
  placeholder: string;
}> = [
  {
    letter: 'A',
    key: 'review',
    label: 'Reviewing Previous Lesson / Presenting New Lesson',
    placeholder: 'Quick drill, recall activity, or unlocking of prior knowledge...',
  },
  {
    letter: 'B',
    key: 'motivation',
    label: 'Establishing a Purpose (Motivation)',
    placeholder: 'Hook question, real-life scenario, or warm-up prompt...',
  },
  {
    letter: 'C',
    key: 'presentation',
    label: 'Presenting Examples / Instances of the New Lesson',
    placeholder: 'Model problems, sample texts, or visual demonstrations...',
  },
  {
    letter: 'D',
    key: 'discussion',
    label: 'Discussing New Concepts & Practicing Skills',
    placeholder: 'Guided practice, group discussion, and concept checks...',
  },
  {
    letter: 'E',
    key: 'application',
    label: 'Developing Mastery & Practical Applications',
    placeholder: 'Independent or collaborative tasks applying the skill...',
  },
  {
    letter: 'F',
    key: 'generalization',
    label: 'Making Generalizations & Abstractions',
    placeholder: 'Key takeaways, summary questions, or concept synthesis...',
  },
  {
    letter: 'G',
    key: 'evaluation',
    label: 'Evaluating Learning',
    placeholder: 'Short formative quiz, exit ticket, or rubric check...',
  },
  {
    letter: 'H',
    key: 'assignment',
    label: 'Additional Activities / Remediation',
    placeholder: 'Homework, enrichment, or targeted remediation notes...',
  },
];

const EMPTY_PROCEDURES: LessonPlanProcedures = {
  review: '',
  motivation: '',
  presentation: '',
  discussion: '',
  application: '',
  generalization: '',
  evaluation: '',
  assignment: '',
};

interface MelcFormDraft {
  id: string | null;
  code: string;
  title: string;
  domain: string;
  weekLabel: string;
  status: CompetencyStatus;
  notes: string;
}

interface LessonFormDraft {
  id: string | null;
  planType: LessonPlanType;
  status: LessonPlanStatus;
  title: string;
  weekLabel: string;
  teachingDate: string;
  competencyIds: string[];
  contentStandards: string;
  performanceStandards: string;
  learningObjectives: string;
  contentTopic: string;
  learningResources: string;
  procedures: LessonPlanProcedures;
  remarks: string;
  reflection: string;
}

function createEmptyLessonDraft(
  planType: LessonPlanType,
  prelinkedCompetency?: Competency | null,
): LessonFormDraft {
  const today = new Date().toISOString().slice(0, 10);
  return {
    id: null,
    planType,
    status: 'draft',
    title: prelinkedCompetency
      ? `${prelinkedCompetency.code}: ${prelinkedCompetency.title.slice(0, 64)}`
      : '',
    weekLabel: prelinkedCompetency?.weekLabel ?? '',
    teachingDate: today,
    competencyIds: prelinkedCompetency ? [prelinkedCompetency.id] : [],
    contentStandards: '',
    performanceStandards: '',
    learningObjectives: prelinkedCompetency
      ? `• [${prelinkedCompetency.code}] ${prelinkedCompetency.title}`
      : '',
    contentTopic: prelinkedCompetency?.domain ?? '',
    learningResources: '',
    procedures: { ...EMPTY_PROCEDURES },
    remarks: '',
    reflection: '',
  };
}

function formatShortDate(iso: string): string {
  if (!iso) return '';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

const INPUT_CLASS =
  'min-h-[44px] w-full min-w-0 max-w-full rounded-xl border border-slate-200/80 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0038A8] focus:outline-none focus:ring-2 focus:ring-[#0038A8]/20 dark:border-white/[0.09] dark:bg-[#111114] dark:text-[#F4F4F5] dark:placeholder:text-zinc-500 dark:focus:border-[#38BDF8]/60 dark:focus:ring-[#38BDF8]/20';

const TEXTAREA_CLASS =
  'w-full rounded-xl border border-slate-200/80 bg-white px-3 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0038A8] focus:outline-none focus:ring-2 focus:ring-[#0038A8]/20 dark:border-white/[0.09] dark:bg-[#111114] dark:text-[#F4F4F5] dark:placeholder:text-zinc-500 dark:focus:border-[#38BDF8]/60 dark:focus:ring-[#38BDF8]/20';

const CARD_CLASS =
  'rounded-2xl border border-slate-200/65 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04),0_6px_20px_-6px_rgba(15,23,42,0.05)] dark:border-white/[0.07] dark:bg-[#18181B]/95 dark:shadow-[0_1px_2px_rgba(0,0,0,0.45),0_10px_28px_-10px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.04)]';

export function CurriculumPage() {
  const navigate = useNavigate();

  // Database Queries
  const settings = useLiveQuery(() => db.appSettings.get('singleton'), []);
  const classes = useLiveQuery(
    () => db.classes.filter((c) => c.deletedAt === null).toArray(),
    [],
  );
  const schoolProfiles = useLiveQuery(
    () => db.schoolProfiles.filter((p) => p.deletedAt === null).toArray(),
    [],
  );
  const gradingProfiles = useLiveQuery(
    () => db.gradingProfiles.filter((g) => g.deletedAt === null).toArray(),
    [],
  );

  const sortedClasses = useMemo(
    () => [...(classes ?? [])].sort((a, b) => a.name.localeCompare(b.name)),
    [classes],
  );

  const activeQuarter: Quarter = settings?.activeQuarter ?? 1;

  const activeClass = useMemo(() => {
    if (sortedClasses.length === 0) return null;
    const found = sortedClasses.find((c) => c.id === settings?.activeClassId);
    return found ?? sortedClasses[0];
  }, [sortedClasses, settings?.activeClassId]);

  const activeClassId = activeClass?.id ?? null;

  const activeProfile: GradingProfile | null = useMemo(() => {
    if (!gradingProfiles || gradingProfiles.length === 0) return null;
    if (activeClass) {
      const match = gradingProfiles.find((p) => p.id === activeClass.gradingProfileId);
      if (match) return match;
    }
    return gradingProfiles[0];
  }, [gradingProfiles, activeClass]);

  const schoolProfile = schoolProfiles?.[0] ?? null;

  const quarterCompetencies = useLiveQuery(async () => {
    if (!activeClassId) return [] as Competency[];
    const list = await db.competencies
      .where('[classId+quarter]')
      .equals([activeClassId, activeQuarter])
      .filter((c) => c.deletedAt === null)
      .toArray();
    return list.sort((a, b) => a.orderIndex - b.orderIndex);
  }, [activeClassId, activeQuarter]);

  const quarterLessonPlans = useLiveQuery(async () => {
    if (!activeClassId) return [] as LessonPlan[];
    const list = await db.lessonPlans
      .where('[classId+quarter]')
      .equals([activeClassId, activeQuarter])
      .filter((lp) => lp.deletedAt === null)
      .toArray();
    return list.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }, [activeClassId, activeQuarter]);

  const quarterAssessments = useLiveQuery(async () => {
    if (!activeClassId) return [] as Assessment[];
    const list = await db.assessments
      .where('[classId+quarter]')
      .equals([activeClassId, activeQuarter])
      .filter((a) => a.deletedAt === null)
      .toArray();
    return list.sort((a, b) => a.orderIndex - b.orderIndex);
  }, [activeClassId, activeQuarter]);

  const assessmentById = useMemo(() => {
    const map = new Map<string, Assessment>();
    for (const asm of quarterAssessments ?? []) {
      map.set(asm.id, asm);
    }
    return map;
  }, [quarterAssessments]);

  const categoryById = useMemo(() => {
    const map = new Map<string, GradingCategory>();
    for (const cat of activeProfile?.categories ?? []) {
      map.set(cat.id, cat);
    }
    return map;
  }, [activeProfile]);

  const competencyById = useMemo(() => {
    const map = new Map<string, Competency>();
    for (const comp of quarterCompetencies ?? []) {
      map.set(comp.id, comp);
    }
    return map;
  }, [quarterCompetencies]);

  // UI State
  const [activeTab, setActiveTab] = useState<ActiveTab>('melcs');
  const [melcSearch, setMelcSearch] = useState('');
  const [melcStatusFilter, setMelcStatusFilter] = useState<MelcStatusFilter>('all');
  const [lessonTypeFilter, setLessonTypeFilter] = useState<LessonTypeFilter>('all');
  const [lessonStatusFilter, setLessonStatusFilter] =
    useState<LessonStatusFilter>('all');

  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  // MELC Modals & Delete Confirmation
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

  // Lesson Plan Modals & Delete Confirmation
  const [lessonModal, setLessonModal] = useState<LessonFormDraft | null>(null);
  const [lessonFormError, setLessonFormError] = useState<string | null>(null);
  const [savingLesson, setSavingLesson] = useState(false);
  const lessonErrorRef = useRef<HTMLDivElement | null>(null);
  const [confirmDeleteLessonId, setConfirmDeleteLessonId] = useState<string | null>(
    null,
  );
  const melcModalScrollRef = useResetModalScroll<HTMLDivElement>(
    Boolean(melcModal),
    melcModal?.id ?? (melcModal ? 'new' : null),
  );
  const bulkModalScrollRef = useResetModalScroll<HTMLDivElement>(bulkModalOpen);
  const linkingModalScrollRef = useResetModalScroll<HTMLDivElement>(
    Boolean(linkingCompetency),
    linkingCompetency?.id ?? null,
  );
  const lessonModalScrollRef = useResetModalScroll<HTMLDivElement>(
    Boolean(lessonModal),
    lessonModal?.id ?? (lessonModal ? 'new' : null),
  );

  // KPI Metrics
  const kpiStats = useMemo(() => {
    const melcs = quarterCompetencies ?? [];
    const lessons = quarterLessonPlans ?? [];

    let plannedCount = 0;
    let taughtCount = 0;
    let assessedCount = 0;
    const distinctLinkedAssessments = new Set<string>();

    for (const comp of melcs) {
      if (comp.status === 'planned') plannedCount += 1;
      else if (comp.status === 'taught') taughtCount += 1;
      else assessedCount += 1;

      for (const asmId of comp.linkedAssessmentIds) {
        if (assessmentById.has(asmId)) {
          distinctLinkedAssessments.add(asmId);
        }
      }
    }

    const totalMelcs = melcs.length;
    const completedCount = taughtCount + assessedCount;
    const pacingPercent =
      totalMelcs > 0 ? Math.round((completedCount / totalMelcs) * 100) : 0;

    let dllCount = 0;
    let dlpCount = 0;
    for (const lp of lessons) {
      if (lp.planType === 'dlp') dlpCount += 1;
      else dllCount += 1;
    }

    return {
      totalMelcs,
      plannedCount,
      taughtCount,
      assessedCount,
      pacingPercent,
      linkedAssessmentsCount: distinctLinkedAssessments.size,
      totalLessons: lessons.length,
      dllCount,
      dlpCount,
    };
  }, [quarterCompetencies, quarterLessonPlans, assessmentById]);

  // Filtered Lists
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

  const bulkPreviewItems = useMemo(
    () => parseBulkMelcsText(bulkRawText, activeQuarter),
    [bulkRawText, activeQuarter],
  );

  // Context Switch Handlers
  const handleSelectClass = async (classId: string) => {
    setConfirmDeleteMelcId(null);
    setConfirmDeleteLessonId(null);
    await updateSettings({ activeClassId: classId });
  };

  const handleSelectQuarter = async (quarter: Quarter) => {
    setConfirmDeleteMelcId(null);
    setConfirmDeleteLessonId(null);
    await updateSettings({ activeQuarter: quarter });
  };

  // MELC Actions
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
      requestAnimationFrame(() => melcErrorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }));
      return;
    }
    if (!title) {
      setMelcFormError('Please enter the competency description.');
      requestAnimationFrame(() => melcErrorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }));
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

  // Lesson Plan Actions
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
      requestAnimationFrame(() => lessonErrorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }));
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

  const isLoading = classes === undefined || settings === undefined;

  return (
    <div className="space-y-6">
      {/* Header */}
      <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#0F2B5B] dark:text-[#F4F4F5]">
            Curriculum &amp; Lessons
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-[#A1A1AA]">
            Track DepEd MELCs pacing, align assessments, and export offline DLL/DLP PDFs.
          </p>
        </div>
        <GuideToggleButton pageId="curriculum" />
      </header>

      <PageGuide
        pageId="curriculum"
        title="How Curriculum & Lessons work"
        steps={[
          'Load starter DepEd MELCs for your grade & subject or bulk-paste your term’s competency list.',
          'Tap Planned, Taught, or Assessed as you teach, and link Class Record assessments to track alignment.',
          'Draft Daily Lesson Logs (DLL) or Detailed Lesson Plans (DLP) linked to MELCs and export printable A4 PDFs.',
        ]}
      />

      {/* Feedback Banner */}
      {feedback && (
        <div
          role={feedback.type === 'error' ? 'alert' : 'status'}
          className={`flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-sm ${
            feedback.type === 'error'
              ? 'border-red-200 bg-red-50 text-[#CE1126] dark:border-red-500/30 dark:bg-red-950/35 dark:text-[#F87171]'
              : 'border-emerald-200 bg-emerald-50 text-[#15803D] dark:border-emerald-500/30 dark:bg-emerald-950/35 dark:text-[#10B981]'
          }`}
        >
          <div className="flex items-center gap-2.5">
            {feedback.type === 'error' ? (
              <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            ) : (
              <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            )}
            <span className="font-medium">{feedback.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            aria-label="Dismiss notification"
            className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg hover:bg-black/5 dark:hover:bg-white/10"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {isLoading ? (
        <div className={`${CARD_CLASS} p-8 text-center text-sm text-slate-500 dark:text-[#A1A1AA]`}>
          Loading curriculum workspace...
        </div>
      ) : sortedClasses.length === 0 ? (
        <EmptyState
          icon={<Users className="h-7 w-7" aria-hidden="true" />}
          title="No Classes Added Yet"
          description="Create your first class section in My Classes so you can load grade-specific MELCs and draft DLL/DLP lesson plans."
          actionLabel="Go to My Classes"
          onAction={() => navigate('/classes')}
        />
      ) : (
        <>
          {/* Class & Quarter Context Selector */}
          <section className={`${CARD_CLASS} p-4 sm:p-5`}>
            <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
              <div className="min-w-0 flex-1">
                <label
                  htmlFor="curriculum-class-select"
                  className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-[#A1A1AA]"
                >
                  Active Class &amp; Subject
                </label>
                <select
                  id="curriculum-class-select"
                  value={activeClass?.id ?? ''}
                  onChange={(e) => void handleSelectClass(e.target.value)}
                  className={INPUT_CLASS}
                >
                  {sortedClasses.map((cls) => (
                    <option key={cls.id} value={cls.id}>
                      {cls.name} — {cls.subject} (SY {cls.schoolYear})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-[#A1A1AA]">
                  Grading Term
                </span>
                <div
                  role="group"
                  aria-label="Select term"
                  className="grid grid-cols-3 gap-1.5 rounded-xl border border-slate-200/75 bg-slate-50/80 p-1 dark:border-white/[0.07] dark:bg-[#111114]"
                >
                  {QUARTERS.map((q) => {
                    const selected = activeQuarter === q;
                    return (
                      <button
                        key={q}
                        type="button"
                        onClick={() => void handleSelectQuarter(q)}
                        aria-pressed={selected}
                        className={`min-h-[44px] rounded-lg px-3.5 text-sm font-bold tabular-nums transition-colors ${
                          selected
                            ? 'bg-[#0038A8] text-white shadow-xs dark:bg-[#009BDE] dark:text-white'
                            : 'text-slate-600 hover:bg-white hover:text-[#0F2B5B] dark:text-[#A1A1AA] dark:hover:bg-white/[0.06] dark:hover:text-[#F4F4F5]'
                        }`}
                      >
                        T{q}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </section>

          {/* KPI Summary Strip */}
          <section
            aria-label="Curriculum summary metrics"
            className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4"
          >
            {/* KPI 1: Total MELCs */}
            <div className={`${CARD_CLASS} min-w-0 p-4`}>
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-[#A1A1AA]">
                  Total MELCs
                </span>
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#EFF6FF] text-[#0038A8] dark:bg-[#38BDF8]/15 dark:text-[#38BDF8]">
                  <ListChecks className="h-4.5 w-4.5" aria-hidden="true" />
                </span>
              </div>
              <p className="mt-2 text-2xl font-bold tabular-nums text-[#0F2B5B] dark:text-[#F4F4F5]">
                {kpiStats.totalMelcs}
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-[#A1A1AA]">
                Term {activeQuarter} competencies tracked
              </p>
            </div>

            {/* KPI 2: Pacing Progress */}
            <div className={`${CARD_CLASS} min-w-0 p-4`}>
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-[#A1A1AA]">
                  Pacing Progress
                </span>
                <span className="text-sm font-bold tabular-nums text-[#15803D] dark:text-[#10B981]">
                  {kpiStats.pacingPercent}%
                </span>
              </div>
              <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-white/[0.08]">
                <div
                  className="h-full rounded-full bg-[#15803D] transition-all dark:bg-[#10B981]"
                  style={{ width: `${kpiStats.pacingPercent}%` }}
                />
              </div>
              <p className="mt-2 text-xs font-medium tabular-nums text-slate-600 dark:text-[#A1A1AA]">
                {kpiStats.plannedCount} Planned · {kpiStats.taughtCount} Taught ·{' '}
                {kpiStats.assessedCount} Assessed
              </p>
            </div>

            {/* KPI 3: Linked Assessments */}
            <div className={`${CARD_CLASS} min-w-0 p-4`}>
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-[#A1A1AA]">
                  Linked Assessments
                </span>
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-50 text-[#D97706] dark:bg-[#F59E0B]/15 dark:text-[#F59E0B]">
                  <Link2 className="h-4.5 w-4.5" aria-hidden="true" />
                </span>
              </div>
              <p className="mt-2 text-2xl font-bold tabular-nums text-[#0F2B5B] dark:text-[#F4F4F5]">
                {kpiStats.linkedAssessmentsCount}
              </p>
              <p className="mt-1 text-xs tabular-nums text-slate-500 dark:text-[#A1A1AA]">
                of {quarterAssessments?.length ?? 0} Q{activeQuarter} Class Record items
              </p>
            </div>

            {/* KPI 4: Lesson Plans */}
            <div className={`${CARD_CLASS} min-w-0 p-4`}>
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-[#A1A1AA]">
                  Lesson Plans
                </span>
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-[#15803D] dark:bg-emerald-950/45 dark:text-[#10B981]">
                  <FileText className="h-4.5 w-4.5" aria-hidden="true" />
                </span>
              </div>
              <p className="mt-2 text-2xl font-bold tabular-nums text-[#0F2B5B] dark:text-[#F4F4F5]">
                {kpiStats.totalLessons}
              </p>
              <p className="mt-1 text-xs tabular-nums text-slate-500 dark:text-[#A1A1AA]">
                {kpiStats.dllCount} DLL · {kpiStats.dlpCount} DLP saved offline
              </p>
            </div>
          </section>

          {/* Main Tabs */}
          <div
            role="tablist"
            aria-label="Curriculum sections"
            className="flex flex-wrap gap-2 border-b border-slate-200/80 pb-3 dark:border-white/[0.08]"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'melcs'}
              onClick={() => setActiveTab('melcs')}
              className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl px-4 text-sm font-semibold transition-colors ${
                activeTab === 'melcs'
                  ? 'bg-[#0038A8] text-white shadow-xs dark:bg-[#009BDE] dark:text-white'
                  : 'border border-slate-200/80 bg-white text-slate-700 hover:bg-slate-50 dark:border-white/[0.09] dark:bg-[#18181B]/95 dark:text-zinc-200 dark:hover:bg-white/[0.06]'
              }`}
            >
              <ListChecks className="h-4 w-4" aria-hidden="true" />
              MELCs Tracker
              <span
                className={`rounded-full px-2 py-0.5 text-xs tabular-nums ${
                  activeTab === 'melcs'
                    ? 'bg-white/20 text-white'
                    : 'bg-slate-100 text-slate-600 dark:bg-white/[0.08] dark:text-[#A1A1AA]'
                }`}
              >
                {kpiStats.totalMelcs}
              </span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'lessons'}
              onClick={() => setActiveTab('lessons')}
              className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl px-4 text-sm font-semibold transition-colors ${
                activeTab === 'lessons'
                  ? 'bg-[#0038A8] text-white shadow-xs dark:bg-[#009BDE] dark:text-white'
                  : 'border border-slate-200/80 bg-white text-slate-700 hover:bg-slate-50 dark:border-white/[0.09] dark:bg-[#18181B]/95 dark:text-zinc-200 dark:hover:bg-white/[0.06]'
              }`}
            >
              <BookOpen className="h-4 w-4" aria-hidden="true" />
              DLL / DLP Lesson Plans
              <span
                className={`rounded-full px-2 py-0.5 text-xs tabular-nums ${
                  activeTab === 'lessons'
                    ? 'bg-white/20 text-white'
                    : 'bg-slate-100 text-slate-600 dark:bg-white/[0.08] dark:text-[#A1A1AA]'
                }`}
              >
                {kpiStats.totalLessons}
              </span>
            </button>
          </div>

          {/* TAB 1: MELCs TRACKER */}
          {activeTab === 'melcs' && (
            <div className="space-y-4">
              {/* Toolbar */}
              <div className={`${CARD_CLASS} flex flex-col gap-3 p-4`}>
                <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                  {/* Search */}
                  <div className="relative flex-1">
                    <Search
                      className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 dark:text-zinc-500"
                      aria-hidden="true"
                    />
                    <input
                      type="search"
                      value={melcSearch}
                      onChange={(e) => setMelcSearch(e.target.value)}
                      placeholder="Search by MELC code, description, domain, or week..."
                      aria-label="Search MELCs"
                      className={`${INPUT_CLASS} pl-10`}
                    />
                  </div>

                  {/* Primary Action Buttons */}
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleLoadStarterMelcs()}
                      className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#0038A8]/30 bg-[#EFF6FF] px-3.5 text-sm font-semibold text-[#0038A8] transition-colors hover:bg-blue-100/80 dark:border-[#38BDF8]/30 dark:bg-[#38BDF8]/12 dark:text-[#38BDF8] dark:hover:bg-[#38BDF8]/20"
                    >
                      <Sparkles className="h-4 w-4" aria-hidden="true" />
                      Load Starter MELCs
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setBulkRawText('');
                        setBulkSkipDuplicates(true);
                        setBulkModalOpen(true);
                      }}
                      className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-200/80 bg-white px-3.5 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-white/[0.09] dark:bg-[#111114] dark:text-zinc-200 dark:hover:bg-white/[0.06]"
                    >
                      <ClipboardPaste className="h-4 w-4" aria-hidden="true" />
                      Bulk Paste MELCs
                    </button>

                    <button
                      type="button"
                      onClick={handleOpenAddMelc}
                      className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#0038A8] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#0F2B5B] dark:bg-[#009BDE] dark:hover:bg-[#0284C7]"
                    >
                      <Plus className="h-4 w-4" aria-hidden="true" />
                      Add MELC
                    </button>
                  </div>
                </div>

                {/* Status Filter Pills */}
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-semibold text-slate-500 dark:text-[#A1A1AA]">
                    Filter:
                  </span>
                  {(
                    [
                      { key: 'all', label: 'All' },
                      { key: 'planned', label: 'Planned' },
                      { key: 'taught', label: 'Taught' },
                      { key: 'assessed', label: 'Assessed' },
                    ] as const
                  ).map((item) => {
                    const active = melcStatusFilter === item.key;
                    return (
                      <button
                        key={item.key}
                        type="button"
                        onClick={() => setMelcStatusFilter(item.key)}
                        aria-pressed={active}
                        className={`min-h-[38px] rounded-full px-3.5 text-xs font-semibold transition-colors ${
                          active
                            ? 'bg-[#0F2B5B] text-white dark:bg-[#F4F4F5] dark:text-[#111114]'
                            : 'border border-slate-200/80 bg-slate-50 text-slate-600 hover:bg-slate-100 dark:border-white/[0.08] dark:bg-[#111114] dark:text-[#A1A1AA] dark:hover:bg-white/[0.06]'
                        }`}
                      >
                        {item.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Competency List */}
              {kpiStats.totalMelcs === 0 ? (
                <div className={`${CARD_CLASS} p-8 text-center`}>
                  <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#EFF6FF] text-[#0038A8] dark:bg-[#38BDF8]/15 dark:text-[#38BDF8]">
                    <ListChecks className="h-6 w-6" aria-hidden="true" />
                  </div>
                  <h2 className="mt-4 text-lg font-bold text-[#0F2B5B] dark:text-[#F4F4F5]">
                    No MELCs for {activeClass?.name} (Term {activeQuarter})
                  </h2>
                  <p className="mx-auto mt-1.5 max-w-lg text-sm text-slate-600 dark:text-[#A1A1AA]">
                    Start immediately with offline DepEd starter competencies for Grade{' '}
                    {activeClass?.gradeLevel} {activeClass?.subject}, paste your own list, or
                    add a single MELC.
                  </p>
                  <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => void handleLoadStarterMelcs()}
                      className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#0038A8] px-4 text-sm font-semibold text-white hover:bg-[#0F2B5B] dark:bg-[#009BDE] dark:hover:bg-[#0284C7]"
                    >
                      <Sparkles className="h-4 w-4" aria-hidden="true" />
                      Load Starter MELCs
                    </button>
                    <button
                      type="button"
                      onClick={() => setBulkModalOpen(true)}
                      className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-200/80 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-white/[0.09] dark:bg-[#111114] dark:text-zinc-200 dark:hover:bg-white/[0.06]"
                    >
                      <ClipboardPaste className="h-4 w-4" aria-hidden="true" />
                      Bulk Paste MELCs
                    </button>
                  </div>
                </div>
              ) : filteredCompetencies.length === 0 ? (
                <div className={`${CARD_CLASS} p-8 text-center text-sm text-slate-500 dark:text-[#A1A1AA]`}>
                  No competencies match your current search or status filter.
                </div>
              ) : (
                <div className="space-y-3">
                  {filteredCompetencies.map((comp) => {
                    const linkedAssessments = comp.linkedAssessmentIds
                      .map((id) => assessmentById.get(id))
                      .filter((a): a is Assessment => Boolean(a));
                    const isConfirmingDelete = confirmDeleteMelcId === comp.id;

                    return (
                      <article key={comp.id} className={`${CARD_CLASS} p-4 sm:p-5`}>
                        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                          {/* Left: Code, Meta, Title, Linked Assessments */}
                          <div className="min-w-0 flex-1 space-y-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="inline-flex items-center gap-1 rounded-lg bg-[#EFF6FF] px-2.5 py-1 text-xs font-bold tracking-wide text-[#0038A8] dark:bg-[#38BDF8]/15 dark:text-[#38BDF8]">
                                <Tag className="h-3 w-3" aria-hidden="true" />
                                {comp.code}
                              </span>
                              {comp.domain && (
                                <span className="inline-flex items-center rounded-lg border border-slate-200/70 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 dark:border-white/[0.08] dark:bg-[#111114] dark:text-zinc-300">
                                  {comp.domain}
                                </span>
                              )}
                              {comp.weekLabel && (
                                <span className="inline-flex items-center gap-1 rounded-lg bg-amber-50 px-2.5 py-1 text-xs font-semibold text-[#D97706] dark:bg-[#F59E0B]/15 dark:text-[#F59E0B]">
                                  <Calendar className="h-3 w-3" aria-hidden="true" />
                                  {comp.weekLabel}
                                </span>
                              )}
                            </div>

                            <h3 className="text-base font-semibold leading-snug text-slate-900 dark:text-[#F4F4F5]">
                              {comp.title}
                            </h3>

                            {comp.notes && (
                              <p className="text-xs leading-relaxed text-slate-600 dark:text-[#A1A1AA]">
                                {comp.notes}
                              </p>
                            )}

                            {/* Linked Assessment Pills */}
                            {linkedAssessments.length > 0 && (
                              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                                <span className="text-xs font-semibold text-slate-500 dark:text-[#A1A1AA]">
                                  Assessments:
                                </span>
                                {linkedAssessments.map((asm) => {
                                  const cat = categoryById.get(asm.categoryId);
                                  return (
                                    <span
                                      key={asm.id}
                                      className="inline-flex items-center gap-1 rounded-lg border border-emerald-200/80 bg-emerald-50/70 px-2.5 py-1 text-xs font-medium text-[#15803D] dark:border-emerald-500/25 dark:bg-emerald-950/35 dark:text-[#10B981]"
                                    >
                                      <Link2 className="h-3 w-3" aria-hidden="true" />
                                      {cat ? `${cat.code} · ` : ''}
                                      {asm.title}
                                    </span>
                                  );
                                })}
                              </div>
                            )}
                          </div>

                          {/* Right: 1-Tap Status Pills */}
                          <div className="flex flex-col items-stretch gap-2.5 sm:items-end">
                            <div
                              role="group"
                              aria-label={`Pacing status for ${comp.code}`}
                              className="grid grid-cols-3 gap-1.5 rounded-xl border border-slate-200/75 bg-slate-50/80 p-1 dark:border-white/[0.07] dark:bg-[#111114]"
                            >
                              {(['planned', 'taught', 'assessed'] as CompetencyStatus[]).map(
                                (statusKey) => {
                                  const meta = COMPETENCY_STATUS_META[statusKey];
                                  const isSelected = comp.status === statusKey;
                                  return (
                                    <button
                                      key={statusKey}
                                      type="button"
                                      onClick={() =>
                                        void handleSetCompetencyStatus(comp, statusKey)
                                      }
                                      aria-pressed={isSelected}
                                      className={`min-h-[44px] rounded-lg border px-3 text-xs font-semibold transition-colors ${
                                        isSelected
                                          ? meta.activeClass
                                          : 'border-transparent text-slate-600 hover:bg-white hover:text-slate-900 dark:text-[#A1A1AA] dark:hover:bg-white/[0.06] dark:hover:text-[#F4F4F5]'
                                      }`}
                                    >
                                      {meta.label}
                                    </button>
                                  );
                                },
                              )}
                            </div>
                          </div>
                        </div>

                        {/* Action Bar */}
                        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/60 pt-3 dark:border-white/[0.06]">
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleOpenLinkAssessment(comp)}
                              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-200/80 bg-white px-3 text-xs font-semibold text-slate-700 transition-colors hover:border-[#0038A8]/40 hover:bg-[#EFF6FF] hover:text-[#0038A8] dark:border-white/[0.09] dark:bg-[#111114] dark:text-zinc-200 dark:hover:border-[#38BDF8]/40 dark:hover:bg-[#38BDF8]/10 dark:hover:text-[#38BDF8]"
                            >
                              <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
                              Link Assessment ({linkedAssessments.length})
                            </button>

                            <button
                              type="button"
                              onClick={() => handleDraftLessonFromMelc(comp)}
                              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#0038A8]/30 bg-[#EFF6FF] px-3 text-xs font-semibold text-[#0038A8] transition-colors hover:bg-blue-100/80 dark:border-[#38BDF8]/30 dark:bg-[#38BDF8]/12 dark:text-[#38BDF8] dark:hover:bg-[#38BDF8]/20"
                            >
                              <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                              Draft Lesson
                            </button>
                          </div>

                          {isConfirmingDelete ? (
                            <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-1.5 text-xs dark:border-red-500/30 dark:bg-red-950/35">
                              <span className="font-semibold text-[#CE1126] dark:text-[#F87171]">
                                Remove {comp.code}?
                              </span>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteMelcId(null)}
                                className="min-h-[36px] rounded-lg border border-slate-200 bg-white px-2.5 font-medium text-slate-700 hover:bg-slate-50 dark:border-white/[0.09] dark:bg-[#111114] dark:text-zinc-200"
                              >
                                Cancel
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleDeleteMelc(comp)}
                                className="min-h-[36px] rounded-lg bg-[#CE1126] px-2.5 font-semibold text-white hover:bg-red-700"
                              >
                                Delete
                              </button>
                            </div>
                          ) : (
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleOpenEditMelc(comp)}
                                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-3 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:text-zinc-200 dark:hover:bg-white/[0.06]"
                              >
                                <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteMelcId(comp.id)}
                                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-3 text-xs font-semibold text-[#CE1126] hover:bg-red-50 dark:text-[#F87171] dark:hover:bg-red-950/35"
                              >
                                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                Delete
                              </button>
                            </div>
                          )}
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* TAB 2: DLL / DLP LESSON PLANS */}
          {activeTab === 'lessons' && (
            <div className="space-y-4">
              {/* Toolbar */}
              <div className={`${CARD_CLASS} flex flex-col gap-3 p-4`}>
                <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                  <div className="flex flex-wrap items-center gap-4">
                    {/* Type Filter */}
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-xs font-semibold text-slate-500 dark:text-[#A1A1AA]">
                        Type:
                      </span>
                      {(
                        [
                          { key: 'all', label: 'All' },
                          { key: 'dll', label: 'DLL' },
                          { key: 'dlp', label: 'DLP' },
                        ] as const
                      ).map((opt) => {
                        const active = lessonTypeFilter === opt.key;
                        return (
                          <button
                            key={opt.key}
                            type="button"
                            onClick={() => setLessonTypeFilter(opt.key)}
                            aria-pressed={active}
                            className={`min-h-[38px] rounded-full px-3.5 text-xs font-semibold transition-colors ${
                              active
                                ? 'bg-[#0F2B5B] text-white dark:bg-[#F4F4F5] dark:text-[#111114]'
                                : 'border border-slate-200/80 bg-slate-50 text-slate-600 hover:bg-slate-100 dark:border-white/[0.08] dark:bg-[#111114] dark:text-[#A1A1AA] dark:hover:bg-white/[0.06]'
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>

                    {/* Status Filter */}
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-xs font-semibold text-slate-500 dark:text-[#A1A1AA]">
                        Status:
                      </span>
                      {(
                        [
                          { key: 'all', label: 'All' },
                          { key: 'draft', label: 'Draft' },
                          { key: 'ready', label: 'Ready' },
                          { key: 'taught', label: 'Taught' },
                        ] as const
                      ).map((opt) => {
                        const active = lessonStatusFilter === opt.key;
                        return (
                          <button
                            key={opt.key}
                            type="button"
                            onClick={() => setLessonStatusFilter(opt.key)}
                            aria-pressed={active}
                            className={`min-h-[38px] rounded-full px-3.5 text-xs font-semibold transition-colors ${
                              active
                                ? 'bg-[#0F2B5B] text-white dark:bg-[#F4F4F5] dark:text-[#111114]'
                                : 'border border-slate-200/80 bg-slate-50 text-slate-600 hover:bg-slate-100 dark:border-white/[0.08] dark:bg-[#111114] dark:text-[#A1A1AA] dark:hover:bg-white/[0.06]'
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* + New DLL / + New DLP */}
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleOpenNewLesson('dll')}
                      className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#0038A8] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#0F2B5B] dark:bg-[#009BDE] dark:hover:bg-[#0284C7]"
                    >
                      <Plus className="h-4 w-4" aria-hidden="true" />
                      New DLL
                    </button>
                    <button
                      type="button"
                      onClick={() => handleOpenNewLesson('dlp')}
                      className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#0038A8]/30 bg-[#EFF6FF] px-4 text-sm font-semibold text-[#0038A8] transition-colors hover:bg-blue-100/80 dark:border-[#38BDF8]/30 dark:bg-[#38BDF8]/12 dark:text-[#38BDF8] dark:hover:bg-[#38BDF8]/20"
                    >
                      <Plus className="h-4 w-4" aria-hidden="true" />
                      New DLP
                    </button>
                  </div>
                </div>
              </div>

              {/* Lesson Plans List */}
              {kpiStats.totalLessons === 0 ? (
                <div className={`${CARD_CLASS} p-8 text-center`}>
                  <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#EFF6FF] text-[#0038A8] dark:bg-[#38BDF8]/15 dark:text-[#38BDF8]">
                    <BookOpen className="h-6 w-6" aria-hidden="true" />
                  </div>
                  <h2 className="mt-4 text-lg font-bold text-[#0F2B5B] dark:text-[#F4F4F5]">
                    No Lesson Plans for Term {activeQuarter}
                  </h2>
                  <p className="mx-auto mt-1.5 max-w-lg text-sm text-slate-600 dark:text-[#A1A1AA]">
                    Build a structured Daily Lesson Log (DLL) or Detailed Lesson Plan (DLP)
                    aligned with your MELCs and export printable A4 DepEd-style PDFs.
                  </p>
                  <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => handleOpenNewLesson('dll')}
                      className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#0038A8] px-4 text-sm font-semibold text-white hover:bg-[#0F2B5B] dark:bg-[#009BDE] dark:hover:bg-[#0284C7]"
                    >
                      <Plus className="h-4 w-4" aria-hidden="true" />
                      New DLL
                    </button>
                    <button
                      type="button"
                      onClick={() => handleOpenNewLesson('dlp')}
                      className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#0038A8]/30 bg-[#EFF6FF] px-4 text-sm font-semibold text-[#0038A8] hover:bg-blue-100/80 dark:border-[#38BDF8]/30 dark:bg-[#38BDF8]/12 dark:text-[#38BDF8] dark:hover:bg-[#38BDF8]/20"
                    >
                      <Plus className="h-4 w-4" aria-hidden="true" />
                      New DLP
                    </button>
                  </div>
                </div>
              ) : filteredLessonPlans.length === 0 ? (
                <div className={`${CARD_CLASS} p-8 text-center text-sm text-slate-500 dark:text-[#A1A1AA]`}>
                  No lesson plans match your current Type or Status filter.
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  {filteredLessonPlans.map((plan) => {
                    const statusMeta = LESSON_STATUS_META[plan.status];
                    const linkedMelcs = plan.competencyIds
                      .map((id) => competencyById.get(id))
                      .filter((c): c is Competency => Boolean(c));
                    const isConfirmingDelete = confirmDeleteLessonId === plan.id;

                    return (
                      <article
                        key={plan.id}
                        className={`${CARD_CLASS} flex min-w-0 flex-col justify-between p-5`}
                      >
                        <div className="space-y-3">
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="inline-flex items-center rounded-lg bg-[#0F2B5B] px-2.5 py-1 text-xs font-bold uppercase tracking-wide text-white dark:bg-[#009BDE]">
                                {plan.planType.toUpperCase()}
                              </span>
                              <span
                                className={`inline-flex items-center rounded-lg px-2.5 py-1 text-xs font-semibold ${statusMeta.badgeClass}`}
                              >
                                {statusMeta.label}
                              </span>
                            </div>
                            <span className="text-xs tabular-nums text-slate-500 dark:text-[#A1A1AA]">
                              {plan.weekLabel ||
                                (plan.teachingDate ? formatShortDate(plan.teachingDate) : '')}
                            </span>
                          </div>

                          <div>
                            <h3 className="text-base font-bold text-[#0F2B5B] dark:text-[#F4F4F5]">
                              {plan.title}
                            </h3>
                            {plan.contentTopic && (
                              <p className="mt-1 line-clamp-2 text-xs text-slate-600 dark:text-[#A1A1AA]">
                                Topic: {plan.contentTopic}
                              </p>
                            )}
                          </div>

                          {plan.teachingDate && plan.weekLabel && (
                            <p className="flex items-center gap-1.5 text-xs tabular-nums text-slate-500 dark:text-[#A1A1AA]">
                              <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                              {formatShortDate(plan.teachingDate)}
                            </p>
                          )}

                          {linkedMelcs.length > 0 && (
                            <div className="flex flex-wrap gap-1.5">
                              {linkedMelcs.map((mc) => (
                                <span
                                  key={mc.id}
                                  className="inline-flex items-center gap-1 rounded-lg bg-[#EFF6FF] px-2 py-0.5 text-[11px] font-semibold text-[#0038A8] dark:bg-[#38BDF8]/15 dark:text-[#38BDF8]"
                                >
                                  <Tag className="h-2.5 w-2.5" aria-hidden="true" />
                                  {mc.code}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>

                        {/* Card Actions */}
                        <div className="mt-4 space-y-2 border-t border-slate-200/60 pt-3.5 dark:border-white/[0.06]">
                          <div className="grid grid-cols-2 gap-2">
                            <button
                              type="button"
                              onClick={() => handleOpenEditLesson(plan)}
                              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-slate-200/80 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-white/[0.09] dark:bg-[#111114] dark:text-zinc-200 dark:hover:bg-white/[0.06]"
                            >
                              <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                              Edit Plan
                            </button>

                            <button
                              type="button"
                              onClick={() => handleExportLessonPdf(plan)}
                              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-[#0038A8] px-3 text-xs font-semibold text-white hover:bg-[#0F2B5B] dark:bg-[#009BDE] dark:hover:bg-[#0284C7]"
                            >
                              <Download className="h-3.5 w-3.5" aria-hidden="true" />
                              Export PDF
                            </button>
                          </div>

                          {isConfirmingDelete ? (
                            <div className="flex items-center justify-between gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs dark:border-red-500/30 dark:bg-red-950/35">
                              <span className="font-semibold text-[#CE1126] dark:text-[#F87171]">
                                Delete this lesson plan?
                              </span>
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteLessonId(null)}
                                  className="min-h-[36px] rounded-lg border border-slate-200 bg-white px-2.5 font-medium text-slate-700 hover:bg-slate-50 dark:border-white/[0.09] dark:bg-[#111114] dark:text-zinc-200"
                                >
                                  Cancel
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleDeleteLesson(plan)}
                                  className="min-h-[36px] rounded-lg bg-[#CE1126] px-2.5 font-semibold text-white hover:bg-red-700"
                                >
                                  Delete
                                </button>
                              </div>
                            </div>
                          ) : (
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => void handleDuplicateLesson(plan)}
                                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-3 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:text-zinc-200 dark:hover:bg-white/[0.06]"
                              >
                                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                                Duplicate
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteLessonId(plan.id)}
                                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-3 text-xs font-semibold text-[#CE1126] hover:bg-red-50 dark:text-[#F87171] dark:hover:bg-red-950/35"
                              >
                                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                Delete
                              </button>
                            </div>
                          )}
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </>
      )}

      {/* MODAL 1: ADD / EDIT MELC */}
      {melcModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-3 backdrop-blur-xs sm:p-4 dark:bg-black/70"
          role="dialog"
          aria-modal="true"
          aria-labelledby="melc-modal-title"
        >
          <div ref={melcModalScrollRef} className={`${CARD_CLASS} max-h-[90dvh] w-full max-w-lg overflow-y-auto overscroll-y-contain p-4 sm:p-6`}>
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2
                  id="melc-modal-title"
                  className="text-lg font-bold text-[#0F2B5B] dark:text-[#F4F4F5]"
                >
                  {melcModal.id ? 'Edit MELC Competency' : 'Add MELC Competency'}
                </h2>
                <p className="mt-0.5 text-xs text-slate-600 dark:text-[#A1A1AA]">
                  {activeClass?.name} · Term {activeQuarter}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMelcModal(null)}
                aria-label="Close modal"
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:text-[#A1A1AA] dark:hover:bg-white/[0.06]"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={(e) => void handleSaveMelc(e)} className="mt-4 space-y-4">
              {melcFormError && (
                <div
                  ref={melcErrorRef}
                  role="alert"
                  className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-[#CE1126] dark:border-red-500/30 dark:bg-red-950/35 dark:text-[#F87171]"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{melcFormError}</span>
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="melc-code"
                    className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-zinc-200"
                  >
                    MELC Code *
                  </label>
                  <input
                    id="melc-code"
                    type="text"
                    required
                    value={melcModal.code}
                    onChange={(e) =>
                      setMelcModal((p) => (p ? { ...p, code: e.target.value } : p))
                    }
                    placeholder="e.g. M7NS-Ia-1"
                    className={INPUT_CLASS}
                  />
                </div>
                <div>
                  <label
                    htmlFor="melc-week"
                    className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-zinc-200"
                  >
                    Week Label
                  </label>
                  <input
                    id="melc-week"
                    type="text"
                    value={melcModal.weekLabel}
                    onChange={(e) =>
                      setMelcModal((p) =>
                        p ? { ...p, weekLabel: e.target.value } : p,
                      )
                    }
                    placeholder="e.g. Weeks 1–2"
                    className={INPUT_CLASS}
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="melc-title"
                  className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-zinc-200"
                >
                  Competency Description *
                </label>
                <textarea
                  id="melc-title"
                  required
                  rows={3}
                  value={melcModal.title}
                  onChange={(e) =>
                    setMelcModal((p) => (p ? { ...p, title: e.target.value } : p))
                  }
                  placeholder="Describe the learning competency..."
                  className={TEXTAREA_CLASS}
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="melc-domain"
                    className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-zinc-200"
                  >
                    Domain / Strand
                  </label>
                  <input
                    id="melc-domain"
                    type="text"
                    value={melcModal.domain}
                    onChange={(e) =>
                      setMelcModal((p) => (p ? { ...p, domain: e.target.value } : p))
                    }
                    placeholder="e.g. Number Sense"
                    className={INPUT_CLASS}
                  />
                </div>
                <div>
                  <label
                    htmlFor="melc-status"
                    className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-zinc-200"
                  >
                    Pacing Status
                  </label>
                  <select
                    id="melc-status"
                    value={melcModal.status}
                    onChange={(e) =>
                      setMelcModal((p) =>
                        p
                          ? { ...p, status: e.target.value as CompetencyStatus }
                          : p,
                      )
                    }
                    className={INPUT_CLASS}
                  >
                    <option value="planned">Planned</option>
                    <option value="taught">Taught</option>
                    <option value="assessed">Assessed</option>
                  </select>
                </div>
              </div>

              <div>
                <label
                  htmlFor="melc-notes"
                  className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-zinc-200"
                >
                  Teacher Notes
                </label>
                <textarea
                  id="melc-notes"
                  rows={2}
                  value={melcModal.notes}
                  onChange={(e) =>
                    setMelcModal((p) => (p ? { ...p, notes: e.target.value } : p))
                  }
                  placeholder="Optional teaching notes or remediation reminders..."
                  className={TEXTAREA_CLASS}
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setMelcModal(null)}
                  className="min-h-[44px] rounded-xl border border-slate-200/80 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-white/[0.09] dark:bg-[#111114] dark:text-zinc-200 dark:hover:bg-white/[0.06]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingMelc}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#0038A8] px-4 text-sm font-semibold text-white hover:bg-[#0F2B5B] disabled:opacity-60 dark:bg-[#009BDE] dark:hover:bg-[#0284C7]"
                >
                  {savingMelc ? 'Saving...' : melcModal.id ? 'Save Changes' : 'Add MELC'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: BULK PASTE MELCS WITH LIVE PREVIEW */}
      {bulkModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-3 backdrop-blur-xs sm:p-4 dark:bg-black/70"
          role="dialog"
          aria-modal="true"
          aria-labelledby="bulk-melcs-modal-title"
        >
          <div ref={bulkModalScrollRef} className={`${CARD_CLASS} max-h-[92dvh] w-full max-w-2xl overflow-y-auto overscroll-y-contain p-4 sm:p-6`}>
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2
                  id="bulk-melcs-modal-title"
                  className="text-lg font-bold text-[#0F2B5B] dark:text-[#F4F4F5]"
                >
                  Bulk Paste MELCs (Term {activeQuarter})
                </h2>
                <p className="mt-0.5 text-xs text-slate-600 dark:text-[#A1A1AA]">
                  Supports <code className="font-mono">CODE | Description | Week | Domain</code>,{' '}
                  <code className="font-mono">CODE - Description</code>, tab-separated, or 1
                  description per line.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setBulkModalOpen(false)}
                aria-label="Close modal"
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:text-[#A1A1AA] dark:hover:bg-white/[0.06]"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <div className="mt-4 space-y-4">
              <div>
                <label
                  htmlFor="bulk-melcs-textarea"
                  className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-zinc-200"
                >
                  Paste Competencies
                </label>
                <textarea
                  id="bulk-melcs-textarea"
                  rows={6}
                  value={bulkRawText}
                  onChange={(e) => setBulkRawText(e.target.value)}
                  placeholder={`M7NS-Ia-1 | Illustrates well-defined sets | Week 1 | Number Sense\nM7NS-Ib-1 - Represents the absolute value of a number on a number line\nPerform fundamental operations on integers`}
                  className={`${TEXTAREA_CLASS} font-mono text-xs`}
                />
              </div>

              <label className="flex cursor-pointer items-center gap-2.5 text-xs font-medium text-slate-700 dark:text-zinc-200">
                <input
                  type="checkbox"
                  checked={bulkSkipDuplicates}
                  onChange={(e) => setBulkSkipDuplicates(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-[#0038A8] focus:ring-[#0038A8]"
                />
                Skip MELCs whose code already exists in Term {activeQuarter}
              </label>

              {/* Live Preview */}
              <div className="rounded-xl border border-slate-200/75 bg-slate-50/75 p-3.5 dark:border-white/[0.07] dark:bg-[#111114]">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wide text-slate-600 dark:text-[#A1A1AA]">
                    Live Preview
                  </span>
                  <span className="text-xs font-semibold tabular-nums text-[#0038A8] dark:text-[#38BDF8]">
                    {bulkPreviewItems.length} parsed
                  </span>
                </div>

                {bulkPreviewItems.length === 0 ? (
                  <p className="mt-2 text-xs text-slate-500 dark:text-[#A1A1AA]">
                    Paste one or more lines above to preview parsed MELC codes, descriptions,
                    weeks, and domains.
                  </p>
                ) : (
                  <div className="mt-2.5 max-h-52 space-y-2 overflow-y-auto pr-1">
                    {bulkPreviewItems.map((item, idx) => (
                      <div
                        key={`${item.code}-${idx}`}
                        className="rounded-lg border border-slate-200/70 bg-white p-2.5 text-xs dark:border-white/[0.06] dark:bg-[#18181B]"
                      >
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="rounded bg-[#EFF6FF] px-2 py-0.5 font-bold text-[#0038A8] dark:bg-[#38BDF8]/15 dark:text-[#38BDF8]">
                            {item.code}
                          </span>
                          {item.weekLabel && (
                            <span className="rounded bg-amber-50 px-2 py-0.5 font-medium text-[#D97706] dark:bg-[#F59E0B]/15 dark:text-[#F59E0B]">
                              {item.weekLabel}
                            </span>
                          )}
                          {item.domain && (
                            <span className="rounded bg-slate-100 px-2 py-0.5 text-slate-600 dark:bg-white/[0.08] dark:text-zinc-300">
                              {item.domain}
                            </span>
                          )}
                        </div>
                        <p className="mt-1 text-slate-800 dark:text-[#F4F4F5]">{item.title}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setBulkModalOpen(false)}
                  className="min-h-[44px] rounded-xl border border-slate-200/80 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-white/[0.09] dark:bg-[#111114] dark:text-zinc-200 dark:hover:bg-white/[0.06]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={importingBulk || bulkPreviewItems.length === 0}
                  onClick={() => void handleImportBulkMelcs()}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#0038A8] px-4 text-sm font-semibold text-white hover:bg-[#0F2B5B] disabled:opacity-50 dark:bg-[#009BDE] dark:hover:bg-[#0284C7]"
                >
                  {importingBulk
                    ? 'Importing...'
                    : `Import ${bulkPreviewItems.length} MELC${bulkPreviewItems.length === 1 ? '' : 's'}`}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 3: LINK ASSESSMENTS TO MELC */}
      {linkingCompetency && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-3 backdrop-blur-xs sm:p-4 dark:bg-black/70"
          role="dialog"
          aria-modal="true"
          aria-labelledby="link-assessment-modal-title"
        >
          <div ref={linkingModalScrollRef} className={`${CARD_CLASS} max-h-[90dvh] w-full max-w-lg overflow-y-auto overscroll-y-contain p-4 sm:p-6`}>
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2
                  id="link-assessment-modal-title"
                  className="text-lg font-bold text-[#0F2B5B] dark:text-[#F4F4F5]"
                >
                  Link Assessments to {linkingCompetency.code}
                </h2>
                <p className="mt-1 line-clamp-2 text-xs text-slate-600 dark:text-[#A1A1AA]">
                  {linkingCompetency.title}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setLinkingCompetency(null)}
                aria-label="Close modal"
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:text-[#A1A1AA] dark:hover:bg-white/[0.06]"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <div className="mt-4 space-y-3">
              {!quarterAssessments || quarterAssessments.length === 0 ? (
                <div className="rounded-xl border border-slate-200/75 bg-slate-50/75 p-4 text-center dark:border-white/[0.07] dark:bg-[#111114]">
                  <p className="text-sm font-medium text-slate-700 dark:text-zinc-200">
                    No Term {activeQuarter} assessments in Class Record yet.
                  </p>
                  <p className="mt-1 text-xs text-slate-500 dark:text-[#A1A1AA]">
                    Create Written Works, Performance Tasks, or Term Exams in Class
                    Record first to align them here.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setLinkingCompetency(null);
                      navigate('/class-record');
                    }}
                    className="mt-3 inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#0038A8] px-4 text-xs font-semibold text-white hover:bg-[#0F2B5B] dark:bg-[#009BDE] dark:hover:bg-[#0284C7]"
                  >
                    Open Class Record
                  </button>
                </div>
              ) : (
                <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
                  {quarterAssessments.map((asm) => {
                    const checked = linkingAssessmentIds.includes(asm.id);
                    const cat = categoryById.get(asm.categoryId);
                    return (
                      <label
                        key={asm.id}
                        className={`flex min-h-[48px] cursor-pointer items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 transition-colors ${
                          checked
                            ? 'border-[#0038A8] bg-[#EFF6FF]/70 dark:border-[#38BDF8]/60 dark:bg-[#38BDF8]/10'
                            : 'border-slate-200/75 bg-white hover:bg-slate-50 dark:border-white/[0.07] dark:bg-[#111114] dark:hover:bg-white/[0.04]'
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => handleToggleAssessmentLink(asm.id)}
                            className="h-4 w-4 rounded border-slate-300 text-[#0038A8] focus:ring-[#0038A8]"
                          />
                          <div>
                            <p className="text-sm font-semibold text-slate-900 dark:text-[#F4F4F5]">
                              {asm.title}
                            </p>
                            <p className="text-xs tabular-nums text-slate-500 dark:text-[#A1A1AA]">
                              {cat ? `${cat.code} (${cat.name}) · ` : ''}
                              HPS {asm.totalPoints}
                              {asm.date ? ` · ${formatShortDate(asm.date)}` : ''}
                            </p>
                          </div>
                        </div>
                        {checked && (
                          <Check
                            className="h-4 w-4 shrink-0 text-[#0038A8] dark:text-[#38BDF8]"
                            aria-hidden="true"
                          />
                        )}
                      </label>
                    );
                  })}
                </div>
              )}

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setLinkingCompetency(null)}
                  className="min-h-[44px] rounded-xl border border-slate-200/80 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-white/[0.09] dark:bg-[#111114] dark:text-zinc-200 dark:hover:bg-white/[0.06]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={savingLinks}
                  onClick={() => void handleSaveAssessmentLinks()}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#0038A8] px-4 text-sm font-semibold text-white hover:bg-[#0F2B5B] disabled:opacity-60 dark:bg-[#009BDE] dark:hover:bg-[#0284C7]"
                >
                  {savingLinks ? 'Saving...' : 'Save Links'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 4: STRUCTURED DLL / DLP LESSON PLAN EDITOR */}
      {lessonModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-3 backdrop-blur-xs sm:p-4 dark:bg-black/70"
          role="dialog"
          aria-modal="true"
          aria-labelledby="lesson-modal-title"
        >
          <div ref={lessonModalScrollRef} className={`${CARD_CLASS} max-h-[92dvh] w-full max-w-4xl overflow-y-auto overscroll-y-contain p-4 sm:p-6`}>
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2
                  id="lesson-modal-title"
                  className="text-lg font-bold text-[#0F2B5B] dark:text-[#F4F4F5]"
                >
                  {lessonModal.id
                    ? `Edit ${lessonModal.planType.toUpperCase()}`
                    : `Create ${lessonModal.planType.toUpperCase()} Lesson Plan`}
                </h2>
                <p className="mt-0.5 text-xs text-slate-600 dark:text-[#A1A1AA]">
                  {activeClass?.name} ({activeClass?.subject}) · Term {activeQuarter}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setLessonModal(null)}
                aria-label="Close modal"
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:text-[#A1A1AA] dark:hover:bg-white/[0.06]"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <form
              onSubmit={(e) => void handleSaveLesson(e, false)}
              className="mt-5 space-y-6"
            >
              {lessonFormError && (
                <div
                  ref={lessonErrorRef}
                  role="alert"
                  className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-[#CE1126] dark:border-red-500/30 dark:bg-red-950/35 dark:text-[#F87171]"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{lessonFormError}</span>
                </div>
              )}

              {/* Header Details */}
              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <span className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-zinc-200">
                    Plan Format
                  </span>
                  <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-slate-200/75 bg-slate-50/80 p-1 dark:border-white/[0.07] dark:bg-[#111114]">
                    {(['dll', 'dlp'] as LessonPlanType[]).map((pt) => (
                      <button
                        key={pt}
                        type="button"
                        onClick={() =>
                          setLessonModal((p) => (p ? { ...p, planType: pt } : p))
                        }
                        aria-pressed={lessonModal.planType === pt}
                        className={`min-h-[38px] rounded-lg text-xs font-bold uppercase transition-colors ${
                          lessonModal.planType === pt
                            ? 'bg-[#0038A8] text-white dark:bg-[#009BDE]'
                            : 'text-slate-600 hover:bg-white dark:text-[#A1A1AA] dark:hover:bg-white/[0.06]'
                        }`}
                      >
                        {pt}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="lp-status"
                    className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-zinc-200"
                  >
                    Status
                  </label>
                  <select
                    id="lp-status"
                    value={lessonModal.status}
                    onChange={(e) =>
                      setLessonModal((p) =>
                        p ? { ...p, status: e.target.value as LessonPlanStatus } : p,
                      )
                    }
                    className={INPUT_CLASS}
                  >
                    <option value="draft">Draft</option>
                    <option value="ready">Ready</option>
                    <option value="taught">Taught</option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="lp-week"
                    className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-zinc-200"
                  >
                    Week Label
                  </label>
                  <input
                    id="lp-week"
                    type="text"
                    value={lessonModal.weekLabel}
                    onChange={(e) =>
                      setLessonModal((p) =>
                        p ? { ...p, weekLabel: e.target.value } : p,
                      )
                    }
                    placeholder="e.g. Week 1"
                    className={INPUT_CLASS}
                  />
                </div>

                <div>
                  <label
                    htmlFor="lp-date"
                    className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-zinc-200"
                  >
                    Teaching Date
                  </label>
                  <input
                    id="lp-date"
                    type="date"
                    value={lessonModal.teachingDate}
                    onChange={(e) =>
                      setLessonModal((p) =>
                        p ? { ...p, teachingDate: e.target.value } : p,
                      )
                    }
                    className={INPUT_CLASS}
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="lp-title"
                  className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-zinc-200"
                >
                  Lesson Title *
                </label>
                <input
                  id="lp-title"
                  type="text"
                  required
                  value={lessonModal.title}
                  onChange={(e) =>
                    setLessonModal((p) => (p ? { ...p, title: e.target.value } : p))
                  }
                  placeholder="e.g. Week 1: Operations on Sets & Venn Diagrams"
                  className={INPUT_CLASS}
                />
              </div>

              {/* Linked MELCs Multi-Select */}
              <div className="rounded-xl border border-slate-200/75 bg-slate-50/75 p-4 dark:border-white/[0.07] dark:bg-[#111114]">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-[#0F2B5B] dark:text-[#F4F4F5]">
                      <Layers className="h-3.5 w-3.5" aria-hidden="true" />
                      Aligned MELCs (Term {activeQuarter})
                    </h3>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-[#A1A1AA]">
                      Select target competencies, then auto-fill Learning Objectives.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handlePopulateObjectivesFromMelcs}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#0038A8]/30 bg-[#EFF6FF] px-3.5 text-xs font-semibold text-[#0038A8] hover:bg-blue-100/80 dark:border-[#38BDF8]/30 dark:bg-[#38BDF8]/12 dark:text-[#38BDF8] dark:hover:bg-[#38BDF8]/20"
                  >
                    <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                    Populate Objectives from MELCs
                  </button>
                </div>

                {!quarterCompetencies || quarterCompetencies.length === 0 ? (
                  <p className="mt-3 text-xs text-slate-500 dark:text-[#A1A1AA]">
                    No MELCs added for Term {activeQuarter} yet. You can add them in the
                    MELCs Tracker tab anytime.
                  </p>
                ) : (
                  <div className="mt-3 grid max-h-44 gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
                    {quarterCompetencies.map((comp) => {
                      const checked = lessonModal.competencyIds.includes(comp.id);
                      return (
                        <label
                          key={comp.id}
                          className={`flex cursor-pointer items-start gap-2.5 rounded-xl border p-2.5 text-xs transition-colors ${
                            checked
                              ? 'border-[#0038A8] bg-white dark:border-[#38BDF8]/60 dark:bg-[#18181B]'
                              : 'border-slate-200/70 bg-white/70 hover:bg-white dark:border-white/[0.06] dark:bg-[#18181B]/70'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => handleToggleLessonCompetency(comp.id)}
                            className="mt-0.5 h-4 w-4 rounded border-slate-300 text-[#0038A8] focus:ring-[#0038A8]"
                          />
                          <div className="min-w-0">
                            <span className="font-bold text-[#0038A8] dark:text-[#38BDF8]">
                              {comp.code}
                            </span>
                            <p className="mt-0.5 line-clamp-2 text-slate-700 dark:text-zinc-200">
                              {comp.title}
                            </p>
                          </div>
                        </label>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* I. OBJECTIVES */}
              <div className="space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-wide text-[#0F2B5B] dark:text-[#F4F4F5]">
                  I. Objectives
                </h3>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="lp-content-std"
                      className="mb-1 block text-xs font-semibold text-slate-700 dark:text-zinc-200"
                    >
                      A. Content Standards
                    </label>
                    <textarea
                      id="lp-content-std"
                      rows={2}
                      value={lessonModal.contentStandards}
                      onChange={(e) =>
                        setLessonModal((p) =>
                          p ? { ...p, contentStandards: e.target.value } : p,
                        )
                      }
                      placeholder="The learner demonstrates understanding of..."
                      className={TEXTAREA_CLASS}
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="lp-perf-std"
                      className="mb-1 block text-xs font-semibold text-slate-700 dark:text-zinc-200"
                    >
                      B. Performance Standards
                    </label>
                    <textarea
                      id="lp-perf-std"
                      rows={2}
                      value={lessonModal.performanceStandards}
                      onChange={(e) =>
                        setLessonModal((p) =>
                          p ? { ...p, performanceStandards: e.target.value } : p,
                        )
                      }
                      placeholder="The learner is able to..."
                      className={TEXTAREA_CLASS}
                    />
                  </div>
                </div>
                <div>
                  <label
                    htmlFor="lp-objectives"
                    className="mb-1 block text-xs font-semibold text-slate-700 dark:text-zinc-200"
                  >
                    C. Learning Competencies / Objectives
                  </label>
                  <textarea
                    id="lp-objectives"
                    rows={3}
                    value={lessonModal.learningObjectives}
                    onChange={(e) =>
                      setLessonModal((p) =>
                        p ? { ...p, learningObjectives: e.target.value } : p,
                      )
                    }
                    placeholder="Specific lesson objectives (or click Populate Objectives from MELCs above)..."
                    className={TEXTAREA_CLASS}
                  />
                </div>
              </div>

              {/* II. CONTENT & III. LEARNING RESOURCES */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="lp-topic"
                    className="mb-1 block text-xs font-semibold text-slate-700 dark:text-zinc-200"
                  >
                    II. Content / Topic
                  </label>
                  <textarea
                    id="lp-topic"
                    rows={2}
                    value={lessonModal.contentTopic}
                    onChange={(e) =>
                      setLessonModal((p) =>
                        p ? { ...p, contentTopic: e.target.value } : p,
                      )
                    }
                    placeholder="Lesson topic or subject matter..."
                    className={TEXTAREA_CLASS}
                  />
                </div>
                <div>
                  <label
                    htmlFor="lp-resources"
                    className="mb-1 block text-xs font-semibold text-slate-700 dark:text-zinc-200"
                  >
                    III. Learning Resources
                  </label>
                  <textarea
                    id="lp-resources"
                    rows={2}
                    value={lessonModal.learningResources}
                    onChange={(e) =>
                      setLessonModal((p) =>
                        p ? { ...p, learningResources: e.target.value } : p,
                      )
                    }
                    placeholder="LM pages, TG pages, SLMs, slides, manipulatives..."
                    className={TEXTAREA_CLASS}
                  />
                </div>
              </div>

              {/* IV. PROCEDURES (A–H) */}
              <div className="space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-wide text-[#0F2B5B] dark:text-[#F4F4F5]">
                  IV. Procedures (A–H)
                </h3>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {PROCEDURE_FIELDS.map((field) => (
                    <div key={field.key}>
                      <label
                        htmlFor={`lp-proc-${field.key}`}
                        className="mb-1 block text-xs font-semibold text-slate-700 dark:text-zinc-200"
                      >
                        {field.letter}. {field.label}
                      </label>
                      <textarea
                        id={`lp-proc-${field.key}`}
                        rows={2}
                        value={lessonModal.procedures[field.key]}
                        onChange={(e) =>
                          setLessonModal((p) =>
                            p
                              ? {
                                  ...p,
                                  procedures: {
                                    ...p.procedures,
                                    [field.key]: e.target.value,
                                  },
                                }
                              : p,
                          )
                        }
                        placeholder={field.placeholder}
                        className={TEXTAREA_CLASS}
                      />
                    </div>
                  ))}
                </div>
              </div>

              {/* V. REMARKS & VI. REFLECTION */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="lp-remarks"
                    className="mb-1 block text-xs font-semibold text-slate-700 dark:text-zinc-200"
                  >
                    V. Remarks
                  </label>
                  <textarea
                    id="lp-remarks"
                    rows={2}
                    value={lessonModal.remarks}
                    onChange={(e) =>
                      setLessonModal((p) =>
                        p ? { ...p, remarks: e.target.value } : p,
                      )
                    }
                    placeholder="Carry over, mastery summary, or schedule notes..."
                    className={TEXTAREA_CLASS}
                  />
                </div>
                <div>
                  <label
                    htmlFor="lp-reflection"
                    className="mb-1 block text-xs font-semibold text-slate-700 dark:text-zinc-200"
                  >
                    VI. Reflection
                  </label>
                  <textarea
                    id="lp-reflection"
                    rows={2}
                    value={lessonModal.reflection}
                    onChange={(e) =>
                      setLessonModal((p) =>
                        p ? { ...p, reflection: e.target.value } : p,
                      )
                    }
                    placeholder="Learners needing remediation, effective strategies..."
                    className={TEXTAREA_CLASS}
                  />
                </div>
              </div>

              {/* Footer Buttons */}
              <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-slate-200/70 pt-4 dark:border-white/[0.08]">
                <button
                  type="button"
                  onClick={() => setLessonModal(null)}
                  className="min-h-[44px] rounded-xl border border-slate-200/80 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-white/[0.09] dark:bg-[#111114] dark:text-zinc-200 dark:hover:bg-white/[0.06]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={savingLesson}
                  onClick={(e) => void handleSaveLesson(e, true)}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#0038A8]/30 bg-[#EFF6FF] px-4 text-sm font-semibold text-[#0038A8] hover:bg-blue-100/80 disabled:opacity-60 dark:border-[#38BDF8]/30 dark:bg-[#38BDF8]/12 dark:text-[#38BDF8] dark:hover:bg-[#38BDF8]/20"
                >
                  <Download className="h-4 w-4" aria-hidden="true" />
                  Save &amp; Export PDF
                </button>
                <button
                  type="submit"
                  disabled={savingLesson}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#0038A8] px-4 text-sm font-semibold text-white hover:bg-[#0F2B5B] disabled:opacity-60 dark:bg-[#009BDE] dark:hover:bg-[#0284C7]"
                >
                  {savingLesson
                    ? 'Saving...'
                    : lessonModal.id
                      ? 'Save Changes'
                      : 'Save Lesson Plan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default CurriculumPage;
