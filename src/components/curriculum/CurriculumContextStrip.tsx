import { FileText, Link2, ListChecks } from 'lucide-react';
import type { ClassSection, Quarter } from '../../types/models';
import {
  CARD_CLASS,
  INPUT_CLASS,
  QUARTERS,
  type CurriculumKpiStats,
} from './curriculumHelpers';

export interface CurriculumContextStripProps {
  sortedClasses: ClassSection[];
  activeClass: ClassSection | null;
  activeQuarter: Quarter;
  kpiStats: CurriculumKpiStats;
  quarterAssessmentsCount: number;
  onSelectClass: (classId: string) => void;
  onSelectQuarter: (quarter: Quarter) => void;
}

export function CurriculumContextStrip({
  sortedClasses,
  activeClass,
  activeQuarter,
  kpiStats,
  quarterAssessmentsCount,
  onSelectClass,
  onSelectQuarter,
}: CurriculumContextStripProps) {
  return (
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
              onChange={(e) => onSelectClass(e.target.value)}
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
                    onClick={() => onSelectQuarter(q)}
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
            of {quarterAssessmentsCount} Q{activeQuarter} Class Record items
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
    </>
  );
}
