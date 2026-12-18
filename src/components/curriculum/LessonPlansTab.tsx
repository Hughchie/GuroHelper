import {
  BookOpen,
  Calendar,
  Copy,
  Download,
  Edit3,
  Plus,
  Tag,
  Trash2,
} from 'lucide-react';
import type {
  Competency,
  LessonPlan,
  LessonPlanType,
  Quarter,
} from '../../types/models';
import {
  CARD_CLASS,
  LESSON_STATUS_META,
  formatShortDate,
  type LessonStatusFilter,
  type LessonTypeFilter,
} from './curriculumHelpers';

export interface LessonPlansTabProps {
  activeQuarter: Quarter;
  totalLessonsCount: number;
  lessonTypeFilter: LessonTypeFilter;
  lessonStatusFilter: LessonStatusFilter;
  filteredLessonPlans: LessonPlan[];
  competencyById: Map<string, Competency>;
  confirmDeleteLessonId: string | null;
  onTypeFilterChange: (filter: LessonTypeFilter) => void;
  onStatusFilterChange: (filter: LessonStatusFilter) => void;
  onOpenNewLesson: (planType: LessonPlanType) => void;
  onOpenEditLesson: (plan: LessonPlan) => void;
  onExportLessonPdf: (plan: LessonPlan) => void;
  onDuplicateLesson: (plan: LessonPlan) => void;
  onRequestDeleteLesson: (id: string | null) => void;
  onConfirmDeleteLesson: (plan: LessonPlan) => void;
}

export function LessonPlansTab({
  activeQuarter,
  totalLessonsCount,
  lessonTypeFilter,
  lessonStatusFilter,
  filteredLessonPlans,
  competencyById,
  confirmDeleteLessonId,
  onTypeFilterChange,
  onStatusFilterChange,
  onOpenNewLesson,
  onOpenEditLesson,
  onExportLessonPdf,
  onDuplicateLesson,
  onRequestDeleteLesson,
  onConfirmDeleteLesson,
}: LessonPlansTabProps) {
  return (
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
                    onClick={() => onTypeFilterChange(opt.key)}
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
                    onClick={() => onStatusFilterChange(opt.key)}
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
              onClick={() => onOpenNewLesson('dll')}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#0038A8] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#0F2B5B] dark:bg-[#009BDE] dark:hover:bg-[#0284C7]"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              New DLL
            </button>
            <button
              type="button"
              onClick={() => onOpenNewLesson('dlp')}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#0038A8]/30 bg-[#EFF6FF] px-4 text-sm font-semibold text-[#0038A8] transition-colors hover:bg-blue-100/80 dark:border-[#38BDF8]/30 dark:bg-[#38BDF8]/12 dark:text-[#38BDF8] dark:hover:bg-[#38BDF8]/20"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              New DLP
            </button>
          </div>
        </div>
      </div>

      {/* Lesson Plans List */}
      {totalLessonsCount === 0 ? (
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
              onClick={() => onOpenNewLesson('dll')}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#0038A8] px-4 text-sm font-semibold text-white hover:bg-[#0F2B5B] dark:bg-[#009BDE] dark:hover:bg-[#0284C7]"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              New DLL
            </button>
            <button
              type="button"
              onClick={() => onOpenNewLesson('dlp')}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#0038A8]/30 bg-[#EFF6FF] px-4 text-sm font-semibold text-[#0038A8] hover:bg-blue-100/80 dark:border-[#38BDF8]/30 dark:bg-[#38BDF8]/12 dark:text-[#38BDF8] dark:hover:bg-[#38BDF8]/20"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              New DLP
            </button>
          </div>
        </div>
      ) : filteredLessonPlans.length === 0 ? (
        <div
          className={`${CARD_CLASS} p-8 text-center text-sm text-slate-500 dark:text-[#A1A1AA]`}
        >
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
                      onClick={() => onOpenEditLesson(plan)}
                      className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-slate-200/80 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-white/[0.09] dark:bg-[#111114] dark:text-zinc-200 dark:hover:bg-white/[0.06]"
                    >
                      <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                      Edit Plan
                    </button>

                    <button
                      type="button"
                      onClick={() => onExportLessonPdf(plan)}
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
                          onClick={() => onRequestDeleteLesson(null)}
                          className="min-h-[36px] rounded-lg border border-slate-200 bg-white px-2.5 font-medium text-slate-700 hover:bg-slate-50 dark:border-white/[0.09] dark:bg-[#111114] dark:text-zinc-200"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => onConfirmDeleteLesson(plan)}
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
                        onClick={() => onDuplicateLesson(plan)}
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-3 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:text-zinc-200 dark:hover:bg-white/[0.06]"
                      >
                        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                        Duplicate
                      </button>
                      <button
                        type="button"
                        onClick={() => onRequestDeleteLesson(plan.id)}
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
  );
}
