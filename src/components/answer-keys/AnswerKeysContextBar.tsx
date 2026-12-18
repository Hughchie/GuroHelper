import { Plus } from 'lucide-react';
import type { ClassSection, Quarter } from '../../types/models';
import { QUARTERS } from './answerKeysHelpers';

export interface AnswerKeysContextBarProps {
  sortedClasses: ClassSection[];
  activeClassId: string | null;
  activeQuarter: Quarter;
  isEditing: boolean;
  onSelectClass: (classId: string) => void;
  onSelectQuarter: (quarter: Quarter) => void;
  onStartCreate: () => void;
}

export function AnswerKeysContextBar({
  sortedClasses,
  activeClassId,
  activeQuarter,
  isEditing,
  onSelectClass,
  onSelectQuarter,
  onStartCreate,
}: AnswerKeysContextBarProps) {
  return (
    <section
      aria-label="Class and Term Selector"
      className="flex flex-col gap-3 rounded-2xl border border-slate-200/65 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_6px_20px_-6px_rgba(15,23,42,0.05)] sm:flex-row sm:items-center sm:justify-between dark:border-white/[0.07] dark:bg-[#18181B]/95 dark:shadow-[0_1px_2px_rgba(0,0,0,0.45),0_10px_28px_-10px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.04)]"
    >
      <div className="flex min-w-0 flex-1 flex-col gap-3 sm:flex-row sm:items-center">
        <div className="w-full min-w-0 flex-1 sm:max-w-xs">
          <label
            htmlFor="ak-class-select"
            className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-[#A1A1AA]"
          >
            Active Class
          </label>
          <select
            id="ak-class-select"
            value={activeClassId ?? ''}
            onChange={(e) => onSelectClass(e.target.value)}
            className="min-h-[44px] w-full min-w-0 max-w-full rounded-xl border border-slate-200/80 bg-white px-3 text-sm font-medium text-slate-900 focus:border-[#0038A8] focus:outline-none focus:ring-2 focus:ring-[#0038A8]/20 dark:border-white/[0.09] dark:bg-[#111114] dark:text-[#F4F4F5] dark:focus:border-[#38BDF8]/60 dark:focus:ring-[#38BDF8]/20"
          >
            {sortedClasses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} — {c.subject}
              </option>
            ))}
          </select>
        </div>

        <div>
          <span className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-[#A1A1AA]">
            Term
          </span>
          <div className="inline-flex rounded-xl border border-slate-200/60 bg-slate-50/80 p-1 dark:border-white/[0.06] dark:bg-[#111114]/90">
            {QUARTERS.map((q) => {
              const active = q === activeQuarter;
              return (
                <button
                  key={q}
                  type="button"
                  onClick={() => onSelectQuarter(q)}
                  aria-pressed={active}
                  className={`min-h-[38px] min-w-[44px] rounded-lg px-3 text-sm font-semibold tabular-nums transition-colors ${
                    active
                      ? 'bg-[#0038A8] text-white shadow-xs dark:bg-[#009BDE]'
                      : 'text-slate-600 hover:text-slate-900 dark:text-[#A1A1AA] dark:hover:text-[#F4F4F5]'
                  }`}
                >
                  T{q}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {!isEditing && (
        <div className="flex items-end">
          <button
            type="button"
            onClick={onStartCreate}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#0038A8] px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-[#0F2B5B] focus:outline-none focus:ring-2 focus:ring-[#0038A8] focus:ring-offset-2 sm:w-auto dark:bg-[#009BDE] dark:hover:bg-[#0284C7] dark:focus:ring-[#38BDF8] dark:focus:ring-offset-[#09090B]"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            New Answer Key
          </button>
        </div>
      )}
    </section>
  );
}
