import React from 'react';
import { Check, X } from 'lucide-react';
import type {
  Assessment,
  Competency,
  GradingCategory,
  Quarter,
} from '../../types/models';
import { CARD_CLASS, formatShortDate } from './curriculumHelpers';

export interface LinkAssessmentsModalProps {
  linkingCompetency: Competency;
  activeQuarter: Quarter;
  quarterAssessments: Assessment[] | undefined;
  categoryById: Map<string, GradingCategory>;
  linkingAssessmentIds: string[];
  savingLinks: boolean;
  linkingModalScrollRef: React.RefObject<HTMLDivElement | null>;
  onToggleAssessmentLink: (assessmentId: string) => void;
  onSaveLinks: () => void;
  onOpenClassRecord: () => void;
  onClose: () => void;
}

export function LinkAssessmentsModal({
  linkingCompetency,
  activeQuarter,
  quarterAssessments,
  categoryById,
  linkingAssessmentIds,
  savingLinks,
  linkingModalScrollRef,
  onToggleAssessmentLink,
  onSaveLinks,
  onOpenClassRecord,
  onClose,
}: LinkAssessmentsModalProps) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-3 backdrop-blur-xs sm:p-4 dark:bg-black/70"
      role="dialog"
      aria-modal="true"
      aria-labelledby="link-assessment-modal-title"
    >
      <div
        ref={linkingModalScrollRef}
        className={`${CARD_CLASS} max-h-[90dvh] w-full max-w-lg overflow-y-auto overscroll-y-contain p-4 sm:p-6`}
      >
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
            onClick={onClose}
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
                Create Written Works, Performance Tasks, or Term Exams in Class Record
                first to align them here.
              </p>
              <button
                type="button"
                onClick={onOpenClassRecord}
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
                        onChange={() => onToggleAssessmentLink(asm.id)}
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
              onClick={onClose}
              className="min-h-[44px] rounded-xl border border-slate-200/80 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-white/[0.09] dark:bg-[#111114] dark:text-zinc-200 dark:hover:bg-white/[0.06]"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={savingLinks}
              onClick={onSaveLinks}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#0038A8] px-4 text-sm font-semibold text-white hover:bg-[#0F2B5B] disabled:opacity-60 dark:bg-[#009BDE] dark:hover:bg-[#0284C7]"
            >
              {savingLinks ? 'Saving...' : 'Save Links'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
