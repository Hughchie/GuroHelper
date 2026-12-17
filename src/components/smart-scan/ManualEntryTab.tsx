import React from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  Loader2,
  PenLine,
  RotateCcw,
  Sparkles,
  X,
} from 'lucide-react';
import { INVALID_OMR_ANSWER, getQuestionOptions } from '../../lib/omr';
import { EmptyState } from '../EmptyState';
import type {
  AnswerKey,
  AnswerKeyItem,
  ClassSection,
  Quarter,
  ScanQueueItem,
  ScannedAnswerDetail,
  Student,
  Submission,
} from '../../types/models';
import {
  CARD_SURFACE_CLASS,
  INNER_WELL_CLASS,
  INPUT_CLASS,
  formatQuestionTypeLabel,
  formatStudentLabel,
} from './smartScanHelpers';

export interface ManualEntryTabProps {
  activeClass: ClassSection | null;
  activeQuarter: Quarter;
  selectedAnswerKey: AnswerKey | null;
  otherQuarterKeyCount: number;
  targetAssessmentId: string;
  classStudents: Student[];
  ungradedStudents: Student[];
  submissionByStudentId: Map<string, Submission>;
  queuedByStudentId: Map<string, ScanQueueItem>;
  manualStudentId: string;
  manualQuickText: string;
  manualError: string | null;
  manualErrorRef: React.RefObject<HTMLDivElement | null>;
  manualSaving: 'sync' | 'next' | 'queue' | null;
  manualGraded: {
    answers: ScannedAnswerDetail[];
    totalScore: number;
    maxScore: number;
    flaggedCount: number;
  };
  manualPercent: number;
  manualKeyItemMap: Map<number, AnswerKeyItem>;
  onCreateAnswerKey: () => void;
  onDismissError: () => void;
  onSelectStudentId: (id: string) => void;
  onSelectNextUngraded: () => void;
  onQuickTextChange: (val: string) => void;
  onApplyQuickString: () => void;
  onManualItemAnswer: (itemNumber: number, nextSelectedAnswer: string | null) => void;
  onSaveManualEntry: (mode: 'sync' | 'next' | 'queue') => void;
  onClearManualAnswers: () => void;
}

export function ManualEntryTab({
  activeClass,
  activeQuarter,
  selectedAnswerKey,
  otherQuarterKeyCount,
  targetAssessmentId,
  classStudents,
  ungradedStudents,
  submissionByStudentId,
  queuedByStudentId,
  manualStudentId,
  manualQuickText,
  manualError,
  manualErrorRef,
  manualSaving,
  manualGraded,
  manualPercent,
  manualKeyItemMap,
  onCreateAnswerKey,
  onDismissError,
  onSelectStudentId,
  onSelectNextUngraded,
  onQuickTextChange,
  onApplyQuickString,
  onManualItemAnswer,
  onSaveManualEntry,
  onClearManualAnswers,
}: ManualEntryTabProps) {
  if (!selectedAnswerKey) {
    return (
      <EmptyState
        icon={<PenLine className="h-7 w-7" aria-hidden="true" />}
        title={`No Answer Key for ${activeClass?.name ?? 'Class'} · T${activeQuarter}`}
        description={
          otherQuarterKeyCount > 0
            ? `You have ${otherQuarterKeyCount} Answer Key${otherQuarterKeyCount === 1 ? '' : 's'} in another term. Switch terms above or create a new Answer Key for Term ${activeQuarter}.`
            : 'Create a Master Answer Key first so Manual Entry knows the items, choices, and point values to auto-grade.'
        }
        actionLabel="Create Answer Key"
        onAction={onCreateAnswerKey}
      />
    );
  }

  return (
    <div className="space-y-5">
      {/* Inline Error Banner at top of Manual Entry form */}
      {manualError && (
        <div
          ref={manualErrorRef}
          role="alert"
          className="flex items-start justify-between gap-3 rounded-2xl border border-[#CE1126]/35 bg-red-50 px-4 py-3 text-sm font-medium text-[#CE1126] dark:border-red-500/35 dark:bg-red-950/35 dark:text-red-300"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{manualError}</span>
          </div>
          <button
            type="button"
            onClick={onDismissError}
            aria-label="Dismiss error"
            className="rounded-lg p-1 opacity-75 hover:opacity-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Top Manual Entry Controls: Student Picker + Live Score + Quick-Type String */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <section
          aria-label="Manual Entry Student and Quick Entry"
          className={`${CARD_SURFACE_CLASS} min-w-0 space-y-4 p-4 sm:p-5 lg:col-span-8`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-[#0F2B5B] dark:text-[#F4F4F5]">
                Manual Quiz &amp; Seatwork Entry (No Photo)
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-zinc-400">
                Enter student answers directly by letter string or 1-tap bubbles and sync straight to
                your Class Record.
              </p>
            </div>
            <span className="inline-flex items-center rounded-full border border-slate-200/70 bg-slate-50 px-2.5 py-1 text-xs font-semibold tabular-nums text-slate-700 dark:border-white/[0.08] dark:bg-[#111114] dark:text-zinc-200">
              {ungradedStudents.length} of {classStudents.length} ungraded
            </span>
          </div>

          {/* Student Picker + Next Ungraded */}
          <div>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <label
                htmlFor="manual-student-select"
                className="text-xs font-semibold tracking-wide text-slate-500 uppercase dark:text-zinc-400"
              >
                Student
              </label>
              <span className="text-[11px] text-slate-500 dark:text-zinc-400">
                {targetAssessmentId
                  ? 'Showing sync/queue status for selected assessment'
                  : 'Select a Target Assessment above to track graded status'}
              </span>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row">
              <select
                id="manual-student-select"
                value={manualStudentId}
                onChange={(e) => onSelectStudentId(e.target.value)}
                className={`${INPUT_CLASS} flex-1`}
              >
                <option value="">Select Student from Roster...</option>
                {classStudents.map((student) => {
                  const sub = submissionByStudentId.get(student.id);
                  const queued = queuedByStudentId.get(student.id);
                  const statusSuffix =
                    sub && sub.status === 'graded' && sub.score !== null
                      ? ` · Synced (${sub.score})`
                      : queued
                        ? ` · Queued (${queued.totalScore}/${queued.maxScore})`
                        : ' · Ungraded';
                  return (
                    <option key={student.id} value={student.id}>
                      {formatStudentLabel(student)}
                      {statusSuffix}
                    </option>
                  );
                })}
              </select>

              <button
                type="button"
                onClick={onSelectNextUngraded}
                disabled={classStudents.length === 0}
                className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-xl border border-[#0038A8]/30 bg-[#EFF6FF] px-3.5 text-xs font-semibold text-[#0038A8] transition-colors hover:bg-blue-100/80 disabled:opacity-50 dark:border-[#38BDF8]/30 dark:bg-[#38BDF8]/12 dark:text-[#38BDF8] dark:hover:bg-[#38BDF8]/20"
              >
                <span>Next Ungraded</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Quick-Type Letter String Box */}
          <div className={`${INNER_WELL_CLASS} p-3.5`}>
            <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="manual-quick-string-input"
                className="text-xs font-semibold text-slate-700 dark:text-zinc-200"
              >
                Quick-Type Letter String
              </label>
              <span className="text-[11px] font-medium text-slate-500 dark:text-zinc-400">
                <code className="rounded bg-slate-200/70 px-1 py-0.5 font-mono dark:bg-white/10">
                  -
                </code>{' '}
                = Blank ·{' '}
                <code className="rounded bg-slate-200/70 px-1 py-0.5 font-mono dark:bg-white/10">
                  X
                </code>{' '}
                = Invalid 0 pts
              </span>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                id="manual-quick-string-input"
                type="text"
                value={manualQuickText}
                onChange={(e) => onQuickTextChange(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    onApplyQuickString();
                  }
                }}
                placeholder="Type letters fast: ABCD-X... or 1. A 2. B 3. T"
                className={`${INPUT_CLASS} flex-1 font-mono text-sm`}
              />
              <button
                type="button"
                onClick={onApplyQuickString}
                className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#0038A8] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#0F2B5B] dark:bg-[#009BDE] dark:hover:bg-[#0284C7]"
              >
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                <span>Apply</span>
              </button>
            </div>
          </div>
        </section>

        {/* Right: Live Score Card & Action Buttons */}
        <section
          aria-label="Manual Entry Score and Save Actions"
          className={`${CARD_SURFACE_CLASS} flex min-w-0 flex-col justify-between space-y-4 p-4 sm:p-5 lg:col-span-4`}
        >
          <div className={`${INNER_WELL_CLASS} p-4`}>
            <div className="text-xs font-semibold tracking-wide text-slate-500 uppercase dark:text-zinc-400">
              Live Score
            </div>
            <div className="mt-1 flex items-baseline justify-between gap-2">
              <span className="text-3xl font-bold tabular-nums text-[#0F2B5B] dark:text-[#F4F4F5]">
                {manualGraded.totalScore}
                <span className="text-lg font-semibold text-slate-400 dark:text-zinc-500">
                  {' '}
                  / {manualGraded.maxScore}
                </span>
              </span>
              <span
                className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-bold tabular-nums ${
                  manualPercent >= 75
                    ? 'bg-emerald-100 text-[#15803D] dark:bg-emerald-500/15 dark:text-emerald-300'
                    : 'bg-slate-200/80 text-slate-700 dark:bg-white/[0.08] dark:text-zinc-200'
                }`}
              >
                {manualPercent}%
              </span>
            </div>
            <p className="mt-1.5 truncate text-xs text-slate-500 dark:text-zinc-400">
              Key: {selectedAnswerKey.title} ({selectedAnswerKey.items.length} items)
            </p>
          </div>

          <div className="space-y-2">
            <button
              type="button"
              disabled={manualSaving !== null}
              onClick={() => onSaveManualEntry('sync')}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#0038A8] px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-[#0F2B5B] disabled:opacity-60 dark:bg-[#009BDE] dark:hover:bg-[#0284C7]"
            >
              {manualSaving === 'sync' ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              )}
              <span>Save &amp; Sync to Assessment</span>
            </button>

            <button
              type="button"
              disabled={manualSaving !== null}
              onClick={() => onSaveManualEntry('next')}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#15803D] px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-emerald-800 disabled:opacity-60 dark:bg-emerald-600 dark:hover:bg-emerald-500"
            >
              {manualSaving === 'next' ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              )}
              <span>Save &amp; Next Student</span>
            </button>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={manualSaving !== null}
                onClick={() => onSaveManualEntry('queue')}
                className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-slate-200/80 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-60 dark:border-white/[0.08] dark:bg-[#111114] dark:text-zinc-200 dark:hover:bg-white/[0.06]"
              >
                {manualSaving === 'queue' ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <ClipboardCheck className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>Save to Queue (Sync Later)</span>
              </button>

              <button
                type="button"
                disabled={manualSaving !== null}
                onClick={onClearManualAnswers}
                className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-slate-200/80 bg-white px-3 py-2 text-xs font-semibold text-slate-600 transition-colors hover:bg-slate-50 disabled:opacity-60 dark:border-white/[0.08] dark:bg-[#111114] dark:text-zinc-300 dark:hover:bg-white/[0.06]"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Clear</span>
              </button>
            </div>
          </div>
        </section>
      </div>

      {/* Interactive Item-by-Item Bubble Entry */}
      <section
        aria-label="Manual Item-by-Item Entry"
        className={`${CARD_SURFACE_CLASS} p-4 sm:p-5`}
      >
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/60 pb-3 dark:border-white/[0.06]">
          <div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-[#F4F4F5]">
              Item-by-Item Bubble Entry
            </h3>
            <p className="text-xs text-slate-500 dark:text-zinc-400">
              Tap any bubble to record the student&apos;s answer and update the score live.
            </p>
          </div>
          <span className="text-xs font-semibold tabular-nums text-slate-500 dark:text-zinc-400">
            {manualGraded.answers.filter((a) => a.selectedAnswer !== null).length} /{' '}
            {manualGraded.answers.length} entered
          </span>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {manualGraded.answers.map((ans) => {
            const keyItem = manualKeyItemMap.get(ans.itemNumber);
            const itemType = keyItem?.type ?? 'mcq4';
            const options = getQuestionOptions(itemType);

            return (
              <div
                key={ans.itemNumber}
                className="min-w-0 rounded-xl border border-slate-200/60 bg-slate-50/60 p-3 dark:border-white/[0.06] dark:bg-[#111114]/90"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-white text-xs font-bold tabular-nums text-[#0F2B5B] shadow-2xs ring-1 ring-slate-200/80 dark:bg-[#18181B] dark:text-[#F4F4F5] dark:ring-white/[0.08]">
                      {ans.itemNumber}
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5 text-xs">
                      <span className="font-semibold text-slate-800 dark:text-zinc-200">
                        Key: {keyItem?.correctAnswer || '—'}
                      </span>
                      <span className="text-slate-400 dark:text-zinc-600">·</span>
                      <span className="text-slate-500 dark:text-zinc-400">
                        {formatQuestionTypeLabel(itemType)}
                      </span>
                    </div>
                  </div>

                  <span
                    className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-bold tabular-nums ${
                      ans.isCorrect
                        ? 'bg-emerald-100 text-[#15803D] dark:bg-emerald-500/15 dark:text-emerald-300'
                        : 'bg-red-100 text-[#CE1126] dark:bg-red-500/15 dark:text-red-300'
                    }`}
                  >
                    {ans.pointsEarned}/{ans.maxPoints} pt
                  </span>
                </div>

                <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                  {itemType === 'short' ? (
                    <div className="flex w-full flex-wrap items-center gap-2">
                      <input
                        type="text"
                        value={ans.selectedAnswer ?? ''}
                        placeholder="Type student answer..."
                        onChange={(e) =>
                          onManualItemAnswer(
                            ans.itemNumber,
                            e.target.value.length > 0 ? e.target.value : null,
                          )
                        }
                        className="min-h-[44px] min-w-[140px] flex-1 rounded-xl border border-slate-300/80 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-[#0038A8] focus:outline-none focus:ring-2 focus:ring-[#0038A8]/20 dark:border-white/[0.09] dark:bg-[#18181B] dark:text-[#F4F4F5] dark:focus:border-[#38BDF8]/60"
                      />
                      {keyItem?.correctAnswer && (
                        <button
                          type="button"
                          onClick={() => onManualItemAnswer(ans.itemNumber, keyItem.correctAnswer)}
                          className={`min-h-[44px] rounded-xl border px-3 text-xs font-semibold transition-colors ${
                            ans.isCorrect
                              ? 'border-[#15803D] bg-[#15803D] text-white'
                              : 'border-emerald-200 bg-white text-[#15803D] hover:bg-emerald-50 dark:border-emerald-500/30 dark:bg-[#18181B] dark:text-emerald-300 dark:hover:bg-emerald-500/15'
                          }`}
                        >
                          Mark Correct
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onManualItemAnswer(ans.itemNumber, null)}
                        className={`min-h-[44px] rounded-xl border px-3 text-xs font-semibold transition-colors ${
                          ans.selectedAnswer === null
                            ? 'border-slate-700 bg-slate-700 text-white dark:border-zinc-500 dark:bg-zinc-600'
                            : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100 dark:border-white/[0.08] dark:bg-[#18181B] dark:text-zinc-300 dark:hover:bg-white/[0.06]'
                        }`}
                      >
                        Blank
                      </button>
                    </div>
                  ) : (
                    <>
                      {options.map((opt) => {
                        const isSelectedOpt = ans.selectedAnswer?.toUpperCase() === opt;
                        const isKeyOpt = keyItem?.correctAnswer.toUpperCase() === opt;

                        return (
                          <button
                            key={opt}
                            type="button"
                            onClick={() => onManualItemAnswer(ans.itemNumber, opt)}
                            className={`min-h-[44px] min-w-[44px] rounded-xl border px-3 text-sm font-bold transition-all ${
                              isSelectedOpt
                                ? isKeyOpt
                                  ? 'border-[#15803D] bg-[#15803D] text-white shadow-xs dark:border-emerald-500 dark:bg-emerald-600'
                                  : 'border-[#0038A8] bg-[#0038A8] text-white shadow-xs dark:border-[#38BDF8] dark:bg-[#009BDE]'
                                : isKeyOpt
                                  ? 'border-emerald-300/80 bg-white text-[#15803D] hover:bg-emerald-50 dark:border-emerald-500/35 dark:bg-[#18181B] dark:text-emerald-300 dark:hover:bg-emerald-500/15'
                                  : 'border-slate-200/80 bg-white text-slate-700 hover:bg-slate-100 dark:border-white/[0.08] dark:bg-[#18181B] dark:text-zinc-200 dark:hover:bg-white/[0.06]'
                            }`}
                          >
                            {opt}
                          </button>
                        );
                      })}
                      <button
                        type="button"
                        onClick={() => onManualItemAnswer(ans.itemNumber, null)}
                        className={`min-h-[44px] rounded-xl border px-3 text-xs font-semibold transition-colors ${
                          ans.selectedAnswer === null
                            ? 'border-slate-700 bg-slate-700 text-white dark:border-zinc-500 dark:bg-zinc-600'
                            : 'border-slate-200/80 bg-white text-slate-600 hover:bg-slate-100 dark:border-white/[0.08] dark:bg-[#18181B] dark:text-zinc-300 dark:hover:bg-white/[0.06]'
                        }`}
                      >
                        Blank
                      </button>
                      <button
                        type="button"
                        onClick={() => onManualItemAnswer(ans.itemNumber, INVALID_OMR_ANSWER)}
                        className={`min-h-[44px] rounded-xl border px-3 text-xs font-semibold transition-colors ${
                          ans.selectedAnswer === INVALID_OMR_ANSWER
                            ? 'border-[#CE1126] bg-[#CE1126] text-white dark:border-red-500 dark:bg-red-600'
                            : 'border-red-200/80 bg-white text-[#CE1126] hover:bg-red-50 dark:border-red-500/25 dark:bg-[#18181B] dark:text-red-300 dark:hover:bg-red-500/15'
                        }`}
                      >
                        Invalid (0 pts)
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
