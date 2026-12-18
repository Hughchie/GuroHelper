import type {
  Competency,
  CompetencyStatus,
  LessonPlanProcedures,
  LessonPlanStatus,
  LessonPlanType,
  Quarter,
} from '../../types/models';

export const QUARTERS: Quarter[] = [1, 2, 3];

export type ActiveTab = 'melcs' | 'lessons';
export type MelcStatusFilter = 'all' | CompetencyStatus;
export type LessonTypeFilter = 'all' | LessonPlanType;
export type LessonStatusFilter = 'all' | LessonPlanStatus;

export interface CurriculumFeedback {
  type: 'success' | 'error';
  message: string;
}

export interface CurriculumKpiStats {
  totalMelcs: number;
  plannedCount: number;
  taughtCount: number;
  assessedCount: number;
  pacingPercent: number;
  linkedAssessmentsCount: number;
  totalLessons: number;
  dllCount: number;
  dlpCount: number;
}

export const COMPETENCY_STATUS_META: Record<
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

export const LESSON_STATUS_META: Record<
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

export const PROCEDURE_FIELDS: ReadonlyArray<{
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

export const EMPTY_PROCEDURES: LessonPlanProcedures = {
  review: '',
  motivation: '',
  presentation: '',
  discussion: '',
  application: '',
  generalization: '',
  evaluation: '',
  assignment: '',
};

export interface MelcFormDraft {
  id: string | null;
  code: string;
  title: string;
  domain: string;
  weekLabel: string;
  status: CompetencyStatus;
  notes: string;
}

export interface LessonFormDraft {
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

export function createEmptyLessonDraft(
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

export function formatShortDate(iso: string): string {
  if (!iso) return '';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export const INPUT_CLASS =
  'min-h-[44px] w-full min-w-0 max-w-full rounded-xl border border-slate-200/80 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0038A8] focus:outline-none focus:ring-2 focus:ring-[#0038A8]/20 dark:border-white/[0.09] dark:bg-[#111114] dark:text-[#F4F4F5] dark:placeholder:text-zinc-500 dark:focus:border-[#38BDF8]/60 dark:focus:ring-[#38BDF8]/20';

export const TEXTAREA_CLASS =
  'w-full rounded-xl border border-slate-200/80 bg-white px-3 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0038A8] focus:outline-none focus:ring-2 focus:ring-[#0038A8]/20 dark:border-white/[0.09] dark:bg-[#111114] dark:text-[#F4F4F5] dark:placeholder:text-zinc-500 dark:focus:border-[#38BDF8]/60 dark:focus:ring-[#38BDF8]/20';

export const CARD_CLASS =
  'rounded-2xl border border-slate-200/65 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04),0_6px_20px_-6px_rgba(15,23,42,0.05)] dark:border-white/[0.07] dark:bg-[#18181B]/95 dark:shadow-[0_1px_2px_rgba(0,0,0,0.45),0_10px_28px_-10px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.04)]';
