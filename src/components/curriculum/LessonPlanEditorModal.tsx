import React from 'react';
import { AlertCircle, Download, Layers, Sparkles, X } from 'lucide-react';
import type {
  ClassSection,
  Competency,
  LessonPlanStatus,
  LessonPlanType,
  Quarter,
} from '../../types/models';
import {
  CARD_CLASS,
  INPUT_CLASS,
  PROCEDURE_FIELDS,
  TEXTAREA_CLASS,
  type LessonFormDraft,
} from './curriculumHelpers';

export interface LessonPlanEditorModalProps {
  lessonModal: LessonFormDraft;
  activeClass: ClassSection | null;
  activeQuarter: Quarter;
  quarterCompetencies: Competency[] | undefined;
  lessonFormError: string | null;
  savingLesson: boolean;
  lessonErrorRef: React.RefObject<HTMLDivElement | null>;
  lessonModalScrollRef: React.RefObject<HTMLDivElement | null>;
  onChange: React.Dispatch<React.SetStateAction<LessonFormDraft | null>>;
  onToggleCompetency: (competencyId: string) => void;
  onPopulateObjectivesFromMelcs: () => void;
  onSubmit: (e: React.FormEvent, exportPdfAfterSave?: boolean) => void;
  onClose: () => void;
}

export function LessonPlanEditorModal({
  lessonModal,
  activeClass,
  activeQuarter,
  quarterCompetencies,
  lessonFormError,
  savingLesson,
  lessonErrorRef,
  lessonModalScrollRef,
  onChange,
  onToggleCompetency,
  onPopulateObjectivesFromMelcs,
  onSubmit,
  onClose,
}: LessonPlanEditorModalProps) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-3 backdrop-blur-xs sm:p-4 dark:bg-black/70"
      role="dialog"
      aria-modal="true"
      aria-labelledby="lesson-modal-title"
    >
      <div
        ref={lessonModalScrollRef}
        className={`${CARD_CLASS} max-h-[92dvh] w-full max-w-4xl overflow-y-auto overscroll-y-contain p-4 sm:p-6`}
      >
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
            onClick={onClose}
            aria-label="Close modal"
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:text-[#A1A1AA] dark:hover:bg-white/[0.06]"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={(e) => onSubmit(e, false)} className="mt-5 space-y-6">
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
                      onChange((p) => (p ? { ...p, planType: pt } : p))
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
                  onChange((p) =>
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
                  onChange((p) => (p ? { ...p, weekLabel: e.target.value } : p))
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
                  onChange((p) => (p ? { ...p, teachingDate: e.target.value } : p))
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
                onChange((p) => (p ? { ...p, title: e.target.value } : p))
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
                onClick={onPopulateObjectivesFromMelcs}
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
                        onChange={() => onToggleCompetency(comp.id)}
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
                    onChange((p) =>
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
                    onChange((p) =>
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
                  onChange((p) =>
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
                  onChange((p) => (p ? { ...p, contentTopic: e.target.value } : p))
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
                  onChange((p) =>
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
                      onChange((p) =>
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
                  onChange((p) => (p ? { ...p, remarks: e.target.value } : p))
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
                  onChange((p) => (p ? { ...p, reflection: e.target.value } : p))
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
              onClick={onClose}
              className="min-h-[44px] rounded-xl border border-slate-200/80 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-white/[0.09] dark:bg-[#111114] dark:text-zinc-200 dark:hover:bg-white/[0.06]"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={savingLesson}
              onClick={(e) => onSubmit(e, true)}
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
  );
}
