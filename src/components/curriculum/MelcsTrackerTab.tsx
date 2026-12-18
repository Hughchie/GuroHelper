import {
  Calendar,
  ClipboardPaste,
  Edit3,
  FileText,
  Link2,
  ListChecks,
  Plus,
  Search,
  Sparkles,
  Tag,
  Trash2,
} from 'lucide-react';
import type {
  Assessment,
  ClassSection,
  Competency,
  CompetencyStatus,
  GradingCategory,
  Quarter,
} from '../../types/models';
import {
  CARD_CLASS,
  COMPETENCY_STATUS_META,
  INPUT_CLASS,
  type MelcStatusFilter,
} from './curriculumHelpers';

export interface MelcsTrackerTabProps {
  activeClass: ClassSection | null;
  activeQuarter: Quarter;
  totalMelcsCount: number;
  melcSearch: string;
  melcStatusFilter: MelcStatusFilter;
  filteredCompetencies: Competency[];
  assessmentById: Map<string, Assessment>;
  categoryById: Map<string, GradingCategory>;
  confirmDeleteMelcId: string | null;
  onSearchChange: (value: string) => void;
  onStatusFilterChange: (filter: MelcStatusFilter) => void;
  onLoadStarterMelcs: () => void;
  onOpenBulkModal: (resetFields?: boolean) => void;
  onOpenAddMelc: () => void;
  onOpenEditMelc: (comp: Competency) => void;
  onSetCompetencyStatus: (comp: Competency, status: CompetencyStatus) => void;
  onOpenLinkAssessment: (comp: Competency) => void;
  onDraftLessonFromMelc: (comp: Competency) => void;
  onRequestDeleteMelc: (id: string | null) => void;
  onConfirmDeleteMelc: (comp: Competency) => void;
}

export function MelcsTrackerTab({
  activeClass,
  activeQuarter,
  totalMelcsCount,
  melcSearch,
  melcStatusFilter,
  filteredCompetencies,
  assessmentById,
  categoryById,
  confirmDeleteMelcId,
  onSearchChange,
  onStatusFilterChange,
  onLoadStarterMelcs,
  onOpenBulkModal,
  onOpenAddMelc,
  onOpenEditMelc,
  onSetCompetencyStatus,
  onOpenLinkAssessment,
  onDraftLessonFromMelc,
  onRequestDeleteMelc,
  onConfirmDeleteMelc,
}: MelcsTrackerTabProps) {
  return (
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
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search by MELC code, description, domain, or week..."
              aria-label="Search MELCs"
              className={`${INPUT_CLASS} pl-10`}
            />
          </div>

          {/* Primary Action Buttons */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onLoadStarterMelcs}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#0038A8]/30 bg-[#EFF6FF] px-3.5 text-sm font-semibold text-[#0038A8] transition-colors hover:bg-blue-100/80 dark:border-[#38BDF8]/30 dark:bg-[#38BDF8]/12 dark:text-[#38BDF8] dark:hover:bg-[#38BDF8]/20"
            >
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              Load Starter MELCs
            </button>

            <button
              type="button"
              onClick={() => onOpenBulkModal(true)}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-200/80 bg-white px-3.5 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-white/[0.09] dark:bg-[#111114] dark:text-zinc-200 dark:hover:bg-white/[0.06]"
            >
              <ClipboardPaste className="h-4 w-4" aria-hidden="true" />
              Bulk Paste MELCs
            </button>

            <button
              type="button"
              onClick={onOpenAddMelc}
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
                onClick={() => onStatusFilterChange(item.key)}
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
      {totalMelcsCount === 0 ? (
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
              onClick={onLoadStarterMelcs}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#0038A8] px-4 text-sm font-semibold text-white hover:bg-[#0F2B5B] dark:bg-[#009BDE] dark:hover:bg-[#0284C7]"
            >
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              Load Starter MELCs
            </button>
            <button
              type="button"
              onClick={() => onOpenBulkModal(false)}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-200/80 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-white/[0.09] dark:bg-[#111114] dark:text-zinc-200 dark:hover:bg-white/[0.06]"
            >
              <ClipboardPaste className="h-4 w-4" aria-hidden="true" />
              Bulk Paste MELCs
            </button>
          </div>
        </div>
      ) : filteredCompetencies.length === 0 ? (
        <div
          className={`${CARD_CLASS} p-8 text-center text-sm text-slate-500 dark:text-[#A1A1AA]`}
        >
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
                              onClick={() => onSetCompetencyStatus(comp, statusKey)}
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
                      onClick={() => onOpenLinkAssessment(comp)}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-200/80 bg-white px-3 text-xs font-semibold text-slate-700 transition-colors hover:border-[#0038A8]/40 hover:bg-[#EFF6FF] hover:text-[#0038A8] dark:border-white/[0.09] dark:bg-[#111114] dark:text-zinc-200 dark:hover:border-[#38BDF8]/40 dark:hover:bg-[#38BDF8]/10 dark:hover:text-[#38BDF8]"
                    >
                      <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Link Assessment ({linkedAssessments.length})
                    </button>

                    <button
                      type="button"
                      onClick={() => onDraftLessonFromMelc(comp)}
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
                        onClick={() => onRequestDeleteMelc(null)}
                        className="min-h-[36px] rounded-lg border border-slate-200 bg-white px-2.5 font-medium text-slate-700 hover:bg-slate-50 dark:border-white/[0.09] dark:bg-[#111114] dark:text-zinc-200"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => onConfirmDeleteMelc(comp)}
                        className="min-h-[36px] rounded-lg bg-[#CE1126] px-2.5 font-semibold text-white hover:bg-red-700"
                      >
                        Delete
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onOpenEditMelc(comp)}
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-3 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:text-zinc-200 dark:hover:bg-white/[0.06]"
                      >
                        <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => onRequestDeleteMelc(comp.id)}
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
