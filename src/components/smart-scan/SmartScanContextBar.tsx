import { Plus } from 'lucide-react';
import { updateSettings } from '../../db/repositories';
import type {
  AnswerKey,
  Assessment,
  ClassSection,
  GradingProfile,
  Quarter,
} from '../../types/models';
import { CARD_SURFACE_CLASS, INPUT_CLASS, QUARTERS } from './smartScanHelpers';

export interface SmartScanContextBarProps {
  activeClasses: ClassSection[];
  activeClass: ClassSection | null;
  activeQuarter: Quarter;
  classQuarterAnswerKeys: AnswerKey[];
  selectedAnswerKeyId: string;
  onSelectAnswerKey: (id: string) => void;
  quarterAssessments: Assessment[];
  targetAssessmentId: string;
  onSelectTargetAssessment: (id: string) => void;
  activeGradingProfile: GradingProfile | null;
  onOpenCreateAssessment: () => void;
  onManageKeys: () => void;
}

export function SmartScanContextBar({
  activeClasses,
  activeClass,
  activeQuarter,
  classQuarterAnswerKeys,
  selectedAnswerKeyId,
  onSelectAnswerKey,
  quarterAssessments,
  targetAssessmentId,
  onSelectTargetAssessment,
  activeGradingProfile,
  onOpenCreateAssessment,
  onManageKeys,
}: SmartScanContextBarProps) {
  return (
    <section aria-label="Scan Context" className={`${CARD_SURFACE_CLASS} p-4 sm:p-5`}>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Active Class */}
        <div className="min-w-0 lg:col-span-3">
          <label
            htmlFor="scan-class-select"
            className="mb-1.5 block text-xs font-semibold tracking-wide text-slate-500 uppercase dark:text-zinc-400"
          >
            Class Section
          </label>
          <select
            id="scan-class-select"
            value={activeClass?.id ?? ''}
            onChange={(e) => {
              void updateSettings({ activeClassId: e.target.value || null });
            }}
            className={INPUT_CLASS}
          >
            {activeClasses.map((cls) => (
              <option key={cls.id} value={cls.id}>
                {cls.name} · {cls.subject}
              </option>
            ))}
          </select>
        </div>

        {/* Active Term */}
        <div className="min-w-0 lg:col-span-3">
          <span className="mb-1.5 block text-xs font-semibold tracking-wide text-slate-500 uppercase dark:text-zinc-400">
            Term
          </span>
          <div className="grid grid-cols-3 gap-1.5">
            {QUARTERS.map((q) => {
              const selected = activeQuarter === q;
              return (
                <button
                  key={q}
                  type="button"
                  onClick={() => void updateSettings({ activeQuarter: q })}
                  className={`min-h-[44px] rounded-xl border text-sm font-semibold tabular-nums transition-colors ${
                    selected
                      ? 'border-[#0038A8] bg-[#0038A8] text-white shadow-xs dark:border-[#38BDF8]/50 dark:bg-[#009BDE] dark:text-white'
                      : 'border-slate-200/80 bg-white text-slate-700 hover:bg-slate-50 dark:border-white/[0.08] dark:bg-[#111114] dark:text-zinc-300 dark:hover:bg-white/[0.06]'
                  }`}
                >
                  T{q}
                </button>
              );
            })}
          </div>
        </div>

        {/* Answer Key Selector */}
        <div className="min-w-0 lg:col-span-3">
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <label
              htmlFor="scan-answer-key-select"
              className="text-xs font-semibold tracking-wide text-slate-500 uppercase dark:text-zinc-400"
            >
              Answer Key
            </label>
            <button
              type="button"
              onClick={onManageKeys}
              className="text-xs font-semibold text-[#0038A8] hover:underline dark:text-[#38BDF8]"
            >
              Manage Keys
            </button>
          </div>
          <select
            id="scan-answer-key-select"
            value={selectedAnswerKeyId}
            onChange={(e) => onSelectAnswerKey(e.target.value)}
            disabled={classQuarterAnswerKeys.length === 0}
            className={`${INPUT_CLASS} disabled:opacity-60`}
          >
            {classQuarterAnswerKeys.length === 0 ? (
              <option value="">No Answer Keys in Q{activeQuarter}</option>
            ) : (
              classQuarterAnswerKeys.map((key) => (
                <option key={key.id} value={key.id}>
                  {key.title} ({key.items.length} items · {key.totalPoints} pts)
                </option>
              ))
            )}
          </select>
        </div>

        {/* Target Assessment Selector + Inline Create */}
        <div className="min-w-0 lg:col-span-3">
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <label
              htmlFor="scan-assessment-select"
              className="text-xs font-semibold tracking-wide text-slate-500 uppercase dark:text-zinc-400"
            >
              Target Assessment
            </label>
            {activeGradingProfile && activeClass && (
              <button
                type="button"
                onClick={onOpenCreateAssessment}
                className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-xs font-semibold text-[#0038A8] hover:underline dark:text-[#38BDF8]"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Create Assessment
              </button>
            )}
          </div>
          <div className="flex gap-2">
            <select
              id="scan-assessment-select"
              value={targetAssessmentId}
              onChange={(e) => onSelectTargetAssessment(e.target.value)}
              className={INPUT_CLASS}
            >
              <option value="">Choose Class Record Assessment...</option>
              {quarterAssessments.map((assess) => (
                <option key={assess.id} value={assess.id}>
                  {assess.title} ({assess.totalPoints} pts)
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>
    </section>
  );
}
