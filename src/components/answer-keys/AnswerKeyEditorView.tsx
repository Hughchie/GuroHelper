import React from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  ClipboardPaste,
  Link2,
  Loader2,
  Plus,
  Printer,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { GMRC_DOMAIN_GROUPS, resolveDomainCategoryId } from '../../lib/grading';
import { getQuestionOptions } from '../../lib/omr';
import type {
  AnswerKeyItem,
  Assessment,
  ClassSection,
  Competency,
  GmrcDomainCategoryId,
  GradingProfile,
  Quarter,
  QuestionType,
} from '../../types/models';
import {
  ITEM_COUNT_PRESETS,
  MAX_ITEMS,
  QUESTION_TYPE_LABELS,
  formatPoints,
  type EditorDraft,
  type EditorStats,
  type GroupedAssessmentOption,
} from './answerKeysHelpers';

export interface AnswerKeyEditorViewProps {
  editor: EditorDraft;
  activeClass: ClassSection | null;
  activeQuarter: Quarter;
  activeProfile: GradingProfile | null;
  quarterCompetencies: Competency[] | undefined;
  groupedAssessmentOptions: GroupedAssessmentOption[];
  linkedEditorAssessment: Assessment | undefined;
  linkedEditorTotalPoints: number | undefined;
  liveTotalPoints: number;
  editorStats: EditorStats;
  editorShowsGmrcDomains: boolean;
  editorDomainTotals: Record<string, number> | null;
  customCountInput: string;
  bulkInput: string;
  bulkNotice: string | null;
  showBulkHelper: boolean;
  saving: boolean;
  downloadingKeyId: string | null;
  editorError: string | null;
  invalidItemNumbers: number[];
  editorErrorRef: React.RefObject<HTMLDivElement | null>;
  editorPaneRef: React.RefObject<HTMLDivElement | null>;
  bulkHelperRef: React.RefObject<HTMLDivElement | null>;
  onCancel: () => void;
  onSave: (andDownloadPdf?: boolean) => void;
  onUpdateEditor: React.Dispatch<React.SetStateAction<EditorDraft | null>>;
  onClearEditorError: () => void;
  onOpenQuickAssessmentModal: () => void;
  onSyncLinkedAssessmentHps: () => void;
  onChoiceCountChange: (choiceCount: 4 | 5) => void;
  onApplyItemCount: (count: number) => void;
  onCustomCountInputChange: (val: string) => void;
  onToggleBulkHelper: () => void;
  onHideBulkHelper: () => void;
  onBulkInputChange: (val: string) => void;
  onApplyBulkPaste: () => void;
  onSetAllPoints: (pts: number) => void;
  onUpdateItem: (itemNumber: number, patch: Partial<AnswerKeyItem>) => void;
  onRemoveItem: (itemNumber: number) => void;
  onAddSingleItem: () => void;
}

export function AnswerKeyEditorView({
  editor,
  activeClass,
  activeQuarter,
  activeProfile,
  quarterCompetencies,
  groupedAssessmentOptions,
  linkedEditorAssessment,
  linkedEditorTotalPoints,
  liveTotalPoints,
  editorStats,
  editorShowsGmrcDomains,
  editorDomainTotals,
  customCountInput,
  bulkInput,
  bulkNotice,
  showBulkHelper,
  saving,
  downloadingKeyId,
  editorError,
  invalidItemNumbers,
  editorErrorRef,
  editorPaneRef,
  bulkHelperRef,
  onCancel,
  onSave,
  onUpdateEditor,
  onClearEditorError,
  onOpenQuickAssessmentModal,
  onSyncLinkedAssessmentHps,
  onChoiceCountChange,
  onApplyItemCount,
  onCustomCountInputChange,
  onToggleBulkHelper,
  onHideBulkHelper,
  onBulkInputChange,
  onApplyBulkPaste,
  onSetAllPoints,
  onUpdateItem,
  onRemoveItem,
  onAddSingleItem,
}: AnswerKeyEditorViewProps) {
  return (
    <div ref={editorPaneRef} className="scroll-mt-24 space-y-5">
      {/* Editor Top Bar */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200/65 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_6px_20px_-6px_rgba(15,23,42,0.05)] sm:flex-row sm:items-center sm:justify-between sm:p-5 dark:border-white/[0.07] dark:bg-[#18181B]/95 dark:shadow-[0_1px_2px_rgba(0,0,0,0.45),0_10px_28px_-10px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.04)]">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onCancel}
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-slate-200/80 bg-white text-slate-700 hover:bg-slate-50 dark:border-white/[0.09] dark:bg-[#111114] dark:text-zinc-200 dark:hover:bg-white/[0.06]"
            aria-label="Back to Answer Keys list"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          </button>
          <div>
            <h2 className="text-lg font-bold text-[#0F2B5B] dark:text-[#F4F4F5]">
              {editor.id ? 'Edit Answer Key' : 'New Master Answer Key'}
            </h2>
            <p className="text-xs text-slate-600 dark:text-[#A1A1AA]">
              {activeClass?.name} ({activeClass?.subject}) · Term {activeQuarter}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="min-h-[44px] rounded-xl border border-slate-200/80 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-white/[0.09] dark:bg-[#111114] dark:text-zinc-200 dark:hover:bg-white/[0.06]"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => onSave(false)}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#0038A8] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0F2B5B] disabled:opacity-60 dark:bg-[#009BDE] dark:hover:bg-[#0284C7]"
          >
            {saving ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
            )}
            Save Answer Key
          </button>
        </div>
      </div>

      {editorError && (
        <div
          ref={editorErrorRef}
          role="alert"
          className="flex items-start gap-2.5 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-[#CE1126] dark:border-red-500/30 dark:bg-red-950/35 dark:text-[#F87171]"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="font-medium">{editorError}</span>
        </div>
      )}

      {/* Builder Metadata & Assessment Link Card */}
      <section className="rounded-2xl border border-slate-200/65 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_6px_20px_-6px_rgba(15,23,42,0.05)] dark:border-white/[0.07] dark:bg-[#18181B]/95 dark:shadow-[0_1px_2px_rgba(0,0,0,0.45),0_10px_28px_-10px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.04)]">
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div className="min-w-0">
            <label
              htmlFor="ak-title-input"
              className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-zinc-200"
            >
              Answer Key Title <span className="text-[#CE1126] dark:text-[#F87171]">*</span>
            </label>
            <input
              id="ak-title-input"
              type="text"
              value={editor.title}
              onChange={(e) => {
                onClearEditorError();
                onUpdateEditor((prev) => (prev ? { ...prev, title: e.target.value } : prev));
              }}
              placeholder="e.g., WW #1: Quadratic Equations"
              className="min-h-[44px] w-full rounded-xl border border-slate-200/80 bg-white px-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0038A8] focus:outline-none focus:ring-2 focus:ring-[#0038A8]/20 dark:border-white/[0.09] dark:bg-[#111114] dark:text-[#F4F4F5] dark:placeholder:text-zinc-500 dark:focus:border-[#38BDF8]/60 dark:focus:ring-[#38BDF8]/20"
            />
          </div>

          <div className="min-w-0">
            <label
              htmlFor="ak-assessment-select"
              className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-zinc-200"
            >
              Link to Class Record Assessment
            </label>
            <div className="flex min-w-0 flex-col gap-2 sm:flex-row">
              <select
                id="ak-assessment-select"
                value={
                  editor.domainGroupId
                    ? `group:${editor.domainGroupId}`
                    : (editor.assessmentId ?? '')
                }
                onChange={(e) => {
                  const val = e.target.value;
                  if (!val) {
                    onUpdateEditor((prev) =>
                      prev ? { ...prev, assessmentId: null, domainGroupId: null } : prev,
                    );
                    return;
                  }
                  const opt = groupedAssessmentOptions.find((o) => o.value === val);
                  if (opt) {
                    onUpdateEditor((prev) =>
                      prev
                        ? {
                            ...prev,
                            assessmentId: opt.assessmentId,
                            domainGroupId: opt.domainGroupId,
                            gmrcGroupType: opt.groupType ?? prev.gmrcGroupType,
                          }
                        : prev,
                    );
                  }
                }}
                className="min-h-[44px] w-full min-w-0 max-w-full flex-1 rounded-xl border border-slate-200/80 bg-white px-3 text-sm text-slate-900 focus:border-[#0038A8] focus:outline-none focus:ring-2 focus:ring-[#0038A8]/20 dark:border-white/[0.09] dark:bg-[#111114] dark:text-[#F4F4F5] dark:focus:border-[#38BDF8]/60 dark:focus:ring-[#38BDF8]/20"
              >
                <option value="">Unlinked (link later)</option>
                {groupedAssessmentOptions.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>

              {activeProfile && activeProfile.categories.length > 0 && (
                <button
                  type="button"
                  onClick={onOpenQuickAssessmentModal}
                  className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-xl border border-slate-200/80 bg-slate-50 px-3.5 text-sm font-semibold text-[#0F2B5B] hover:bg-slate-100 dark:border-white/[0.09] dark:bg-[#111114] dark:text-[#38BDF8] dark:hover:bg-white/[0.06]"
                >
                  <Link2 className="h-4 w-4" aria-hidden="true" />
                  New &amp; Link
                </button>
              )}
            </div>

            {(linkedEditorAssessment || editor.domainGroupId) &&
              linkedEditorTotalPoints !== undefined &&
              linkedEditorTotalPoints !== liveTotalPoints &&
              liveTotalPoints > 0 && (
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200/80 bg-amber-50/70 px-3 py-2 text-xs text-amber-900 dark:border-[#F59E0B]/25 dark:bg-[#F59E0B]/10 dark:text-[#F59E0B]">
                  <span>
                    Linked assessment HPS is{' '}
                    <strong className="tabular-nums">{linkedEditorTotalPoints} pts</strong>,
                    while this key totals{' '}
                    <strong className="tabular-nums">{formatPoints(liveTotalPoints)} pts</strong>.
                  </span>
                  <button
                    type="button"
                    onClick={onSyncLinkedAssessmentHps}
                    className="font-semibold underline hover:no-underline"
                  >
                    Update Assessment HPS
                  </button>
                </div>
              )}
          </div>
        </div>

        {/* Generator Controls: Choice Count + Quick Item Count + Bulk Paste */}
        <div className="mt-5 grid grid-cols-1 gap-4 border-t border-slate-200/60 pt-5 lg:grid-cols-12 dark:border-white/[0.06]">
          {/* Choice Count */}
          <div className="min-w-0 lg:col-span-4">
            <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-[#A1A1AA]">
              Default MCQ Choices
            </span>
            <div className="grid grid-cols-2 gap-2 rounded-xl border border-slate-200/60 bg-slate-50/80 p-1 dark:border-white/[0.06] dark:bg-[#111114]/90">
              <button
                type="button"
                onClick={() => onChoiceCountChange(4)}
                aria-pressed={editor.choiceCount === 4}
                className={`min-h-[44px] rounded-lg px-3 text-sm font-semibold transition-colors ${
                  editor.choiceCount === 4
                    ? 'bg-[#0038A8] text-white shadow-xs dark:bg-[#009BDE]'
                    : 'text-slate-600 hover:text-slate-900 dark:text-[#A1A1AA] dark:hover:text-[#F4F4F5]'
                }`}
              >
                4 Choices (A–D)
              </button>
              <button
                type="button"
                onClick={() => onChoiceCountChange(5)}
                aria-pressed={editor.choiceCount === 5}
                className={`min-h-[44px] rounded-lg px-3 text-sm font-semibold transition-colors ${
                  editor.choiceCount === 5
                    ? 'bg-[#0038A8] text-white shadow-xs dark:bg-[#009BDE]'
                    : 'text-slate-600 hover:text-slate-900 dark:text-[#A1A1AA] dark:hover:text-[#F4F4F5]'
                }`}
              >
                5 Choices (A–E)
              </button>
            </div>
          </div>

          {/* Quick Item Count Generator */}
          <div className="min-w-0 lg:col-span-8">
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-[#A1A1AA]">
                Quick Item-Count Generator (1–{MAX_ITEMS})
              </span>
              <span className="text-xs tabular-nums text-slate-500 dark:text-[#A1A1AA]">
                {editor.items.length > 30
                  ? '3-column A4 OMR layout'
                  : '2-column A4 OMR layout'}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {ITEM_COUNT_PRESETS.map((preset) => {
                const isCurrent = editor.items.length === preset;
                return (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => onApplyItemCount(preset)}
                    className={`min-h-[44px] min-w-[52px] rounded-xl border px-3 text-sm font-semibold tabular-nums transition-colors ${
                      isCurrent
                        ? 'border-[#0038A8] bg-[#EFF6FF] text-[#0038A8] dark:border-[#38BDF8]/60 dark:bg-[#38BDF8]/15 dark:text-[#38BDF8]'
                        : 'border-slate-200/80 bg-white text-slate-700 hover:bg-slate-50 dark:border-white/[0.09] dark:bg-[#111114] dark:text-zinc-200 dark:hover:bg-white/[0.06]'
                    }`}
                  >
                    {preset}
                  </button>
                );
              })}

              <div className="flex items-center gap-1.5">
                <input
                  type="number"
                  min={1}
                  max={MAX_ITEMS}
                  value={customCountInput}
                  onChange={(e) => onCustomCountInputChange(e.target.value)}
                  aria-label="Custom item count (1 to 60)"
                  className="min-h-[44px] w-20 rounded-xl border border-slate-200/80 bg-white px-3 text-center text-sm font-semibold tabular-nums text-slate-900 focus:border-[#0038A8] focus:outline-none focus:ring-2 focus:ring-[#0038A8]/20 dark:border-white/[0.09] dark:bg-[#111114] dark:text-[#F4F4F5] dark:focus:border-[#38BDF8]/60 dark:focus:ring-[#38BDF8]/20"
                />
                <button
                  type="button"
                  onClick={() => {
                    const parsed = Number(customCountInput);
                    if (Number.isFinite(parsed)) {
                      onApplyItemCount(parsed);
                    }
                  }}
                  className="min-h-[44px] rounded-xl border border-slate-200/80 bg-slate-50 px-3.5 text-sm font-semibold text-slate-700 hover:bg-slate-100 dark:border-white/[0.09] dark:bg-[#111114] dark:text-zinc-200 dark:hover:bg-white/[0.06]"
                >
                  Apply
                </button>
              </div>

              <button
                type="button"
                onClick={onToggleBulkHelper}
                aria-expanded={showBulkHelper}
                className={`ml-auto inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border px-3.5 text-sm font-semibold transition-colors ${
                  showBulkHelper
                    ? 'border-[#0038A8]/40 bg-[#EFF6FF] text-[#0038A8] dark:border-[#38BDF8]/40 dark:bg-[#38BDF8]/15 dark:text-[#38BDF8]'
                    : 'border-slate-200/80 bg-white text-slate-700 hover:bg-slate-50 dark:border-white/[0.09] dark:bg-[#111114] dark:text-zinc-200 dark:hover:bg-white/[0.06]'
                }`}
              >
                <ClipboardPaste className="h-4 w-4" aria-hidden="true" />
                Bulk Paste Answers
              </button>
            </div>
          </div>
        </div>

        {/* Bulk-Paste Answer String Helper */}
        {showBulkHelper && (
          <div
            ref={bulkHelperRef}
            className="mt-4 scroll-mt-24 rounded-xl border border-slate-200/60 bg-slate-50/75 p-4 dark:border-white/[0.06] dark:bg-[#111114]/90"
          >
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-[#F4F4F5]">
                  Bulk-Paste Answer String Helper
                </h3>
                <p className="mt-0.5 text-xs text-slate-600 dark:text-[#A1A1AA]">
                  Paste a letter sequence (e.g.{' '}
                  <code className="rounded bg-slate-200/70 px-1 py-0.5 font-mono text-[11px] dark:bg-white/10">
                    ABCDABCD
                  </code>
                  ) or numbered answers (e.g.{' '}
                  <code className="rounded bg-slate-200/70 px-1 py-0.5 font-mono text-[11px] dark:bg-white/10">
                    1. A 2. B 3. T 4. F
                  </code>
                  ).
                </p>
              </div>
              <button
                type="button"
                onClick={onHideBulkHelper}
                className="self-start text-xs font-medium text-slate-500 hover:text-slate-700 dark:text-[#A1A1AA] dark:hover:text-[#F4F4F5]"
              >
                Hide
              </button>
            </div>

            <div className="mt-3 flex flex-col gap-2.5 sm:flex-row">
              <textarea
                rows={2}
                value={bulkInput}
                onChange={(e) => onBulkInputChange(e.target.value)}
                placeholder="Paste answers here: ABCDABCD... or 1. A 2. B 3. C 4. T"
                aria-label="Bulk paste answer string"
                className="min-h-[64px] flex-1 rounded-xl border border-slate-200/80 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0038A8] focus:outline-none focus:ring-2 focus:ring-[#0038A8]/20 dark:border-white/[0.09] dark:bg-[#111114] dark:text-[#F4F4F5] dark:placeholder:text-zinc-500 dark:focus:border-[#38BDF8]/60 dark:focus:ring-[#38BDF8]/20"
              />
              <div className="flex flex-row gap-2 sm:flex-col">
                <button
                  type="button"
                  onClick={onApplyBulkPaste}
                  className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#0038A8] px-4 text-sm font-semibold text-white hover:bg-[#0F2B5B] dark:bg-[#009BDE] dark:hover:bg-[#0284C7]"
                >
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                  Populate Items
                </button>
              </div>
            </div>

            {bulkNotice && (
              <p className="mt-2 text-xs font-medium text-[#0038A8] dark:text-[#38BDF8]">
                {bulkNotice}
              </p>
            )}
          </div>
        )}
      </section>

      {/* Live Summary Strip */}
      <section
        aria-label="Answer key summary"
        className="flex flex-col gap-3 rounded-2xl border border-slate-200/65 bg-white px-5 py-3.5 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_6px_20px_-6px_rgba(15,23,42,0.05)] dark:border-white/[0.07] dark:bg-[#18181B]/95 dark:shadow-[0_1px_2px_rgba(0,0,0,0.45),0_10px_28px_-10px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.04)]"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
            <div>
              <span className="text-slate-500 dark:text-[#A1A1AA]">Items: </span>
              <strong className="font-bold tabular-nums text-slate-900 dark:text-[#F4F4F5]">
                {editor.items.length}
              </strong>
              <span className="text-xs tabular-nums text-slate-400 dark:text-zinc-500">
                {' '}
                / {MAX_ITEMS}
              </span>
            </div>
            <div>
              <span className="text-slate-500 dark:text-[#A1A1AA]">Answered: </span>
              <strong
                className={`font-bold tabular-nums ${
                  editorStats.answeredCount === editor.items.length
                    ? 'text-[#15803D] dark:text-[#10B981]'
                    : 'text-[#D97706] dark:text-[#F59E0B]'
                }`}
              >
                {editorStats.answeredCount}/{editor.items.length}
              </strong>
            </div>
            <div className="text-xs tabular-nums text-slate-600 dark:text-[#A1A1AA]">
              {editorStats.mcqCount} MCQ · {editorStats.tfCount} T/F · {editorStats.shortCount}{' '}
              Short
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1.5 text-xs">
              <span className="text-slate-500 dark:text-[#A1A1AA]">Set all pts:</span>
              {[1, 2].map((pt) => (
                <button
                  key={pt}
                  type="button"
                  onClick={() => onSetAllPoints(pt)}
                  className="min-h-[32px] rounded-lg border border-slate-200/80 bg-slate-50 px-2.5 font-semibold tabular-nums text-slate-700 hover:bg-slate-100 dark:border-white/[0.08] dark:bg-[#111114] dark:text-zinc-200 dark:hover:bg-white/[0.06]"
                >
                  {pt} pt{pt > 1 ? 's' : ''}
                </button>
              ))}
            </div>

            <div className="rounded-xl border border-blue-200/70 bg-[#EFF6FF] px-3.5 py-1.5 text-sm font-bold tabular-nums text-[#0F2B5B] dark:border-[#38BDF8]/30 dark:bg-[#38BDF8]/10 dark:text-[#38BDF8]">
              Total: {formatPoints(liveTotalPoints)} pts
            </div>
          </div>
        </div>

        {editorShowsGmrcDomains && editorDomainTotals && (
          <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-slate-200/60 pt-2.5 text-xs dark:border-white/[0.06]">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold text-slate-600 dark:text-zinc-300">
                GMRC Domain Split:
              </span>
              {!editor.domainGroupId && (
                <div className="inline-flex rounded-lg border border-slate-200/75 bg-slate-50 p-0.5 dark:border-white/[0.08] dark:bg-[#111114]">
                  {(['ww', 'pt'] as const).map((gType) => (
                    <button
                      key={gType}
                      type="button"
                      onClick={() =>
                        onUpdateEditor((prev) =>
                          prev
                            ? {
                                ...prev,
                                gmrcGroupType: gType,
                                items: prev.items.map((it) => ({
                                  ...it,
                                  domainCategoryId: resolveDomainCategoryId(
                                    it.domainCategoryId,
                                    gType,
                                  ),
                                })),
                              }
                            : prev,
                        )
                      }
                      className={`rounded-md px-2.5 py-1 text-xs font-semibold transition ${
                        editor.gmrcGroupType === gType
                          ? 'bg-[#0038A8] text-white dark:bg-[#009BDE]'
                          : 'text-slate-600 hover:text-slate-900 dark:text-zinc-400'
                      }`}
                    >
                      {gType === 'ww' ? 'WW (Cog / Aff)' : 'PT (Cog / Aff / Beh)'}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {GMRC_DOMAIN_GROUPS[editor.gmrcGroupType].map((d) => (
                <span
                  key={d.id}
                  className="rounded-lg border border-slate-200/70 bg-slate-50 px-2.5 py-1 font-semibold tabular-nums text-slate-700 dark:border-white/[0.08] dark:bg-[#111114] dark:text-zinc-200"
                >
                  {d.code} ({d.label}): {formatPoints(editorDomainTotals[d.id] ?? 0)} pts
                </span>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Per-Item Answer Builder Rows */}
      <section
        aria-label="Answer key items"
        className="rounded-2xl border border-slate-200/65 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04),0_6px_20px_-6px_rgba(15,23,42,0.05)] dark:border-white/[0.07] dark:bg-[#18181B]/95 dark:shadow-[0_1px_2px_rgba(0,0,0,0.45),0_10px_28px_-10px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.04)]"
      >
        <div className="divide-y divide-slate-200/60 dark:divide-white/[0.06]">
          {editor.items.map((item) => {
            const isInvalid = invalidItemNumbers.includes(item.number);
            const options = getQuestionOptions(item.type);

            return (
              <div
                key={item.number}
                className={`flex flex-col gap-3 p-4 transition-colors lg:flex-row lg:items-center lg:justify-between ${
                  isInvalid
                    ? 'bg-red-50/70 dark:bg-red-950/20'
                    : 'hover:bg-slate-50/60 dark:hover:bg-white/[0.02]'
                }`}
              >
                {/* Left: Item Number + Bubble Selector / Short Input */}
                <div className="flex min-w-0 flex-wrap items-center gap-3">
                  <span
                    className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-sm font-bold tabular-nums ${
                      isInvalid
                        ? 'bg-[#CE1126] text-white'
                        : 'border border-slate-200/70 bg-slate-100/80 text-[#0F2B5B] dark:border-white/[0.08] dark:bg-[#111114]/90 dark:text-[#F4F4F5]'
                    }`}
                  >
                    {item.number}
                  </span>

                  {item.type === 'short' ? (
                    <input
                      type="text"
                      value={item.correctAnswer}
                      onChange={(e) =>
                        onUpdateItem(item.number, {
                          correctAnswer: e.target.value,
                        })
                      }
                      placeholder="Expected answer (graded on review)"
                      aria-label={`Expected answer for item ${item.number}`}
                      className="min-h-[44px] w-full min-w-0 flex-1 rounded-xl border border-slate-200/80 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0038A8] focus:outline-none focus:ring-2 focus:ring-[#0038A8]/20 sm:w-64 sm:min-w-[220px] dark:border-white/[0.09] dark:bg-[#111114] dark:text-[#F4F4F5] dark:placeholder:text-zinc-500 dark:focus:border-[#38BDF8]/60 dark:focus:ring-[#38BDF8]/20"
                    />
                  ) : (
                    <div
                      role="group"
                      aria-label={`Correct answer for item ${item.number}`}
                      className="flex flex-wrap items-center gap-1.5"
                    >
                      {options.map((opt) => {
                        const selected = item.correctAnswer.toUpperCase() === opt;
                        return (
                          <button
                            key={opt}
                            type="button"
                            onClick={() =>
                              onUpdateItem(item.number, {
                                correctAnswer: opt,
                              })
                            }
                            aria-pressed={selected}
                            className={`inline-flex min-h-[44px] ${
                              item.type === 'tf' ? 'min-w-[54px]' : 'min-w-[44px]'
                            } items-center justify-center rounded-full border text-sm font-bold transition-all active:scale-95 ${
                              selected
                                ? 'border-[#0038A8] bg-[#0038A8] text-white shadow-xs dark:border-[#009BDE] dark:bg-[#009BDE] dark:text-white'
                                : 'border-slate-200/80 bg-white text-slate-700 hover:border-[#0038A8]/50 hover:bg-[#EFF6FF] hover:text-[#0038A8] dark:border-white/[0.09] dark:bg-[#111114] dark:text-zinc-200 dark:hover:border-[#38BDF8]/50 dark:hover:bg-[#38BDF8]/10 dark:hover:text-[#38BDF8]'
                            }`}
                          >
                            {opt}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Right: Domain (GMRC), Question Type, Points, Remove */}
                <div className="flex flex-wrap items-center gap-2.5">
                  {editorShowsGmrcDomains && (
                    <select
                      value={resolveDomainCategoryId(
                        item.domainCategoryId,
                        editor.gmrcGroupType,
                      )}
                      onChange={(e) =>
                        onUpdateItem(item.number, {
                          domainCategoryId: e.target.value as GmrcDomainCategoryId,
                        })
                      }
                      aria-label={`Domain for item ${item.number}`}
                      className="min-h-[44px] rounded-xl border border-blue-200/80 bg-[#EFF6FF]/60 px-2.5 text-xs font-semibold text-[#0F2B5B] focus:border-[#0038A8] focus:outline-none focus:ring-2 focus:ring-[#0038A8]/20 dark:border-[#38BDF8]/30 dark:bg-[#38BDF8]/10 dark:text-[#38BDF8]"
                    >
                      {GMRC_DOMAIN_GROUPS[editor.gmrcGroupType].map((domain) => (
                        <option key={domain.id} value={domain.id}>
                          {domain.label} ({domain.code})
                        </option>
                      ))}
                    </select>
                  )}

                  <select
                    value={item.type}
                    onChange={(e) =>
                      onUpdateItem(item.number, {
                        type: e.target.value as QuestionType,
                      })
                    }
                    aria-label={`Question type for item ${item.number}`}
                    className="min-h-[44px] rounded-xl border border-slate-200/80 bg-white px-2.5 text-xs font-semibold text-slate-700 focus:border-[#0038A8] focus:outline-none focus:ring-2 focus:ring-[#0038A8]/20 dark:border-white/[0.09] dark:bg-[#111114] dark:text-zinc-200 dark:focus:border-[#38BDF8]/60 dark:focus:ring-[#38BDF8]/20"
                  >
                    {(Object.keys(QUESTION_TYPE_LABELS) as QuestionType[]).map((qt) => (
                      <option key={qt} value={qt}>
                        {QUESTION_TYPE_LABELS[qt]}
                      </option>
                    ))}
                  </select>

                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      min={0.25}
                      step="any"
                      value={item.points}
                      onChange={(e) =>
                        onUpdateItem(item.number, {
                          points: Number(e.target.value),
                        })
                      }
                      aria-label={`Points for item ${item.number}`}
                      className="min-h-[44px] w-20 rounded-xl border border-slate-200/80 bg-white px-2.5 text-center text-sm font-semibold tabular-nums text-slate-900 focus:border-[#0038A8] focus:outline-none focus:ring-2 focus:ring-[#0038A8]/20 dark:border-white/[0.09] dark:bg-[#111114] dark:text-[#F4F4F5] dark:focus:border-[#38BDF8]/60 dark:focus:ring-[#38BDF8]/20"
                    />
                    <span className="text-xs font-medium text-slate-500 dark:text-[#A1A1AA]">
                      pts
                    </span>
                  </div>

                  {editor.items.length > 1 && (
                    <button
                      type="button"
                      onClick={() => onRemoveItem(item.number)}
                      title={`Remove item #${item.number}`}
                      aria-label={`Remove item ${item.number}`}
                      className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-slate-400 transition-colors hover:bg-red-50 hover:text-[#CE1126] dark:text-zinc-500 dark:hover:bg-red-950/35 dark:hover:text-[#F87171]"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Add Item + Bottom Save Actions */}
        <datalist id="melc-competency-options">
          {(quarterCompetencies ?? []).map((comp) => (
            <option key={comp.id} value={comp.code}>
              {comp.title}
            </option>
          ))}
        </datalist>

        <div className="flex flex-col gap-3 border-t border-slate-200/60 p-4 sm:flex-row sm:items-center sm:justify-between dark:border-white/[0.06]">
          <button
            type="button"
            disabled={editor.items.length >= MAX_ITEMS}
            onClick={onAddSingleItem}
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-slate-200/80 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-white/[0.09] dark:bg-[#111114] dark:text-zinc-200 dark:hover:bg-white/[0.06]"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Add Item ({editor.items.length}/{MAX_ITEMS})
          </button>

          <div className="flex flex-wrap items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onCancel}
              className="min-h-[44px] rounded-xl border border-slate-200/80 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-white/[0.09] dark:bg-[#111114] dark:text-zinc-200 dark:hover:bg-white/[0.06]"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => onSave(false)}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#0038A8]/30 bg-[#EFF6FF] px-4 py-2 text-sm font-semibold text-[#0038A8] hover:bg-blue-100 disabled:opacity-60 dark:border-[#38BDF8]/30 dark:bg-[#38BDF8]/10 dark:text-[#38BDF8] dark:hover:bg-[#38BDF8]/20"
            >
              Save Key
            </button>
            <button
              type="button"
              disabled={saving || downloadingKeyId !== null}
              onClick={() => onSave(true)}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#0038A8] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0F2B5B] disabled:opacity-60 dark:bg-[#009BDE] dark:hover:bg-[#0284C7]"
            >
              <Printer className="h-4 w-4" aria-hidden="true" />
              Save &amp; Download OMR PDF
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
