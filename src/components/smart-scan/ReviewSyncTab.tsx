import React from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Camera,
  Check,
  CheckCircle2,
  Filter,
  Flag,
  Loader2,
  Maximize2,
  PenLine,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { softDeleteScanItem, updateScanItem } from '../../db/repositories';
import { INVALID_OMR_ANSWER, getQuestionOptions } from '../../lib/omr';
import { EmptyState } from '../EmptyState';
import { FlaggedRowCrop } from './FlaggedRowCrop';
import type {
  AnswerKey,
  AnswerKeyItem,
  Assessment,
  ClassSection,
  GradingProfile,
  ScanQueueItem,
  ScannedAnswerDetail,
  Student,
} from '../../types/models';
import {
  CARD_SURFACE_CLASS,
  INNER_WELL_CLASS,
  INPUT_CLASS,
  describeDetectedMark,
  formatQuestionTypeLabel,
  formatStudentLabel,
  getStatusBadgeMeta,
  hasUnresolvedMarkErrors,
  isUnresolvedMarkError,
  scrollToElement,
  type ToastMessage,
} from './smartScanHelpers';

export interface ReviewSyncTabProps {
  activeClass: ClassSection | null;
  activeGradingProfile: GradingProfile | null;
  classQueueItems: ScanQueueItem[];
  classStudents: Student[];
  quarterAssessments: Assessment[];
  answerKeyMap: Map<string, AnswerKey>;
  targetAssessmentId: string;
  selectedQueueItem: ScanQueueItem | null;
  flaggedOnly: boolean;
  syncingItemId: string | null;
  batchSyncing: boolean;
  confirmNeedsReviewSync: boolean;
  confirmSingleErrorSyncId: string | null;
  batchBanner: { tone: 'warning' | 'error'; message: string } | null;
  inspectorErrorBannerRef: React.RefObject<HTMLDivElement | null>;
  batchErrorBannerRef: React.RefObject<HTMLDivElement | null>;
  itemCardRefs: React.MutableRefObject<Record<number, HTMLDivElement | null>>;
  paperInspectorRef: React.RefObject<HTMLElement | null>;
  duplicateScanInfo: { ids: Set<string>; countByItemId: Map<string, number> };
  queueStats: { total: number; needsReview: number; ready: number; synced: number };
  readySyncCandidates: ScanQueueItem[];
  needsReviewSyncCandidates: ScanQueueItem[];
  inspectorAnswerKey: AnswerKey | null;
  inspectorKeyItemMap: Map<number, AnswerKeyItem>;
  inspectorAnswers: ScannedAnswerDetail[];
  onGoToCapture: () => void;
  onSelectQueueItemId: (id: string) => void;
  onToggleFlaggedOnly: () => void;
  onTriggerScrollToFirstFlagged: () => void;
  onDismissBatchBanner: () => void;
  onDismissNeedsReviewConfirm: () => void;
  onDismissSingleErrorConfirm: () => void;
  onSyncAllReadyClick: () => void;
  onRunBatchSync: (items: ScanQueueItem[]) => void;
  onSyncSingle: (item: ScanQueueItem, forceInvalidUnresolved?: boolean) => void;
  onOverrideItemAnswer: (
    queueItem: ScanQueueItem,
    itemNumber: number,
    nextSelectedAnswer: string | null,
    markReviewed?: boolean,
  ) => void;
  onClearAllFlags: (queueItem: ScanQueueItem) => void;
  onOpenCreateAssessment: () => void;
  onOpenZoomPhoto: () => void;
  showToast: (text: string, tone?: ToastMessage['tone']) => void;
}

export function ReviewSyncTab({
  activeClass,
  activeGradingProfile,
  classQueueItems,
  classStudents,
  quarterAssessments,
  answerKeyMap,
  targetAssessmentId,
  selectedQueueItem,
  flaggedOnly,
  syncingItemId,
  batchSyncing,
  confirmNeedsReviewSync,
  confirmSingleErrorSyncId,
  batchBanner,
  inspectorErrorBannerRef,
  batchErrorBannerRef,
  itemCardRefs,
  paperInspectorRef,
  duplicateScanInfo,
  queueStats,
  readySyncCandidates,
  needsReviewSyncCandidates,
  inspectorAnswerKey,
  inspectorKeyItemMap,
  inspectorAnswers,
  onGoToCapture,
  onSelectQueueItemId,
  onToggleFlaggedOnly,
  onTriggerScrollToFirstFlagged,
  onDismissBatchBanner,
  onDismissNeedsReviewConfirm,
  onDismissSingleErrorConfirm,
  onSyncAllReadyClick,
  onRunBatchSync,
  onSyncSingle,
  onOverrideItemAnswer,
  onClearAllFlags,
  onOpenCreateAssessment,
  onOpenZoomPhoto,
  showToast,
}: ReviewSyncTabProps) {
  if (classQueueItems.length === 0) {
    return (
      <EmptyState
        icon={<Camera className="h-7 w-7" aria-hidden="true" />}
        title="No Scanned Papers in Queue Yet"
        description="Snap papers with your camera, batch upload photos, or try a Sample OMR Sheet from the Capture tab."
        actionLabel="Go to Capture"
        onAction={onGoToCapture}
      />
    );
  }

  return (
    <div className="space-y-4">
      {/* Batch Sync Header Bar */}
      <div
        className={`${CARD_SURFACE_CLASS} flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between`}
      >
        <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
          <span className="rounded-full bg-slate-100 px-3 py-1 tabular-nums text-slate-700 dark:bg-white/[0.07] dark:text-zinc-200">
            {queueStats.total} Queued
          </span>
          <span className="rounded-full bg-amber-50 px-3 py-1 tabular-nums text-[#D97706] dark:bg-amber-500/15 dark:text-[#F59E0B]">
            {queueStats.needsReview} Needs Review
          </span>
          <span className="rounded-full bg-emerald-50 px-3 py-1 tabular-nums text-[#15803D] dark:bg-emerald-500/15 dark:text-emerald-300">
            {queueStats.ready} Ready
          </span>
          <span className="rounded-full bg-[#EFF6FF] px-3 py-1 tabular-nums text-[#0038A8] dark:bg-[#38BDF8]/15 dark:text-[#38BDF8]">
            {queueStats.synced} Synced
          </span>
        </div>

        <button
          type="button"
          onClick={onSyncAllReadyClick}
          disabled={
            batchSyncing ||
            (readySyncCandidates.length === 0 && needsReviewSyncCandidates.length === 0)
          }
          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#15803D] px-4 py-2 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-emerald-600 dark:hover:bg-emerald-500"
        >
          {batchSyncing ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          ) : (
            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
          )}
          <span className="tabular-nums">Sync All Ready ({readySyncCandidates.length})</span>
        </button>
      </div>

      {/* Batch Error / Warning / Confirmation Banner above Queue */}
      {(batchBanner || confirmNeedsReviewSync) && (
        <div ref={batchErrorBannerRef} className="space-y-3">
          {batchBanner && (
            <div
              role="alert"
              className={`flex items-start justify-between gap-3 rounded-2xl border px-4 py-3 text-sm ${
                batchBanner.tone === 'error'
                  ? 'border-[#CE1126]/35 bg-red-50 text-[#CE1126] dark:border-red-500/35 dark:bg-red-950/35 dark:text-red-300'
                  : 'border-amber-300/80 bg-amber-50/90 text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200'
              }`}
            >
              <div className="flex items-start gap-2.5">
                {batchBanner.tone === 'error' ? (
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                ) : (
                  <AlertTriangle
                    className="mt-0.5 h-4 w-4 shrink-0 text-[#D97706] dark:text-[#F59E0B]"
                    aria-hidden="true"
                  />
                )}
                <span className="font-medium">{batchBanner.message}</span>
              </div>
              <button
                type="button"
                onClick={onDismissBatchBanner}
                aria-label="Dismiss batch sync message"
                className="rounded-lg p-1 opacity-75 hover:opacity-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          {confirmNeedsReviewSync && (
            <div className="flex flex-col gap-3 rounded-2xl border border-amber-300/80 bg-amber-50/90 p-4 sm:flex-row sm:items-center sm:justify-between dark:border-amber-500/30 dark:bg-amber-500/10">
              <div className="flex items-start gap-2.5 text-sm text-amber-900 dark:text-amber-200">
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[#D97706] dark:text-[#F59E0B]" />
                <div>
                  <p className="font-semibold">
                    {needsReviewSyncCandidates.length} paper
                    {needsReviewSyncCandidates.length === 1 ? '' : 's'} still marked Needs Review
                  </p>
                  <p className="mt-0.5 text-xs opacity-90">
                    Sync only Ready papers, or confirm to sync all assigned papers including flagged
                    ones.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {readySyncCandidates.length > 0 && (
                  <button
                    type="button"
                    onClick={() => onRunBatchSync(readySyncCandidates)}
                    className="min-h-[44px] rounded-xl border border-emerald-600/30 bg-white px-3.5 py-2 text-xs font-semibold text-[#15803D] hover:bg-emerald-50 dark:border-emerald-500/30 dark:bg-[#18181B] dark:text-emerald-300"
                  >
                    Sync {readySyncCandidates.length} Ready Only
                  </button>
                )}
                <button
                  type="button"
                  onClick={() =>
                    onRunBatchSync([...readySyncCandidates, ...needsReviewSyncCandidates])
                  }
                  className="min-h-[44px] rounded-xl bg-[#D97706] px-3.5 py-2 text-xs font-semibold text-white hover:bg-amber-700 dark:bg-[#F59E0B] dark:text-zinc-950"
                >
                  Confirm &amp; Sync All (
                  {readySyncCandidates.length + needsReviewSyncCandidates.length})
                </button>
                <button
                  type="button"
                  onClick={onDismissNeedsReviewConfirm}
                  className="min-h-[44px] rounded-xl px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-black/5 dark:text-zinc-300 dark:hover:bg-white/[0.06]"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Split Layout: Queue List + Paper Inspector */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
        {/* Queue List */}
        <section
          aria-label="Scanned Papers Queue"
          className="min-w-0 space-y-3 lg:col-span-5"
        >
          {classQueueItems.map((item, idx) => {
            const isSelected = selectedQueueItem?.id === item.id;
            const statusMeta = getStatusBadgeMeta(item.status);
            const itemKey = answerKeyMap.get(item.answerKeyId);
            const dupCount = duplicateScanInfo.countByItemId.get(item.id) ?? 0;
            const isDuplicate = dupCount >= 2;

            return (
              <div
                key={item.id}
                onClick={() => {
                  onSelectQueueItemId(item.id);
                  if (typeof window !== 'undefined' && window.innerWidth < 1024) {
                    scrollToElement(paperInspectorRef.current);
                  }
                }}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectQueueItemId(item.id);
                    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
                      scrollToElement(paperInspectorRef.current);
                    }
                  }
                }}
                className={`cursor-pointer rounded-2xl border p-3.5 transition-all ${
                  isDuplicate
                    ? isSelected
                      ? 'border-[#CE1126] bg-white shadow-sm ring-2 ring-[#CE1126]/25 dark:border-red-500 dark:bg-[#18181B] dark:ring-red-500/30'
                      : 'border-[#CE1126]/65 bg-red-50/40 hover:border-[#CE1126] dark:border-red-500/55 dark:bg-red-500/[0.06] dark:hover:border-red-400'
                    : isSelected
                      ? 'border-[#0038A8] bg-white shadow-sm ring-2 ring-[#0038A8]/15 dark:border-[#38BDF8]/70 dark:bg-[#18181B] dark:ring-[#38BDF8]/20'
                      : 'border-slate-200/65 bg-white hover:border-slate-300 dark:border-white/[0.07] dark:bg-[#18181B]/95 dark:hover:border-white/[0.15]'
                }`}
              >
                <div className="flex items-start gap-3">
                  {/* Thumbnail */}
                  {item.imageDataUrl ? (
                    <img
                      src={item.imageDataUrl}
                      alt={`Scanned paper #${classQueueItems.length - idx}`}
                      className="h-18 w-14 shrink-0 rounded-xl border border-slate-200/70 bg-slate-100 object-cover dark:border-white/[0.08] dark:bg-[#111114]"
                    />
                  ) : (
                    <div className="flex h-18 w-14 shrink-0 flex-col items-center justify-center gap-1 rounded-xl border border-slate-200/70 bg-slate-50 px-1 text-center dark:border-white/[0.08] dark:bg-[#111114]">
                      <PenLine
                        className="h-4 w-4 text-[#0038A8] dark:text-[#38BDF8]"
                        aria-hidden="true"
                      />
                      <span className="text-[9px] leading-tight font-semibold text-slate-500 dark:text-zinc-400">
                        Manual / No Photo
                      </span>
                    </div>
                  )}

                  <div className="min-w-0 flex-1 space-y-2">
                    {/* Top row: Score & Status & Delete */}
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-base font-bold tabular-nums text-slate-900 dark:text-[#F4F4F5]">
                          {item.totalScore}/{item.maxScore}
                        </span>
                        <span
                          className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ${statusMeta.className}`}
                        >
                          {statusMeta.label}
                        </span>
                        {isDuplicate && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2 py-0.5 text-[11px] font-bold text-[#CE1126] dark:bg-red-500/20 dark:text-[#F87171]">
                            <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                            Duplicate
                          </span>
                        )}
                        {item.flaggedCount > 0 && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-100/80 px-2 py-0.5 text-[11px] font-semibold tabular-nums text-[#B45309] dark:bg-amber-500/15 dark:text-[#F59E0B]">
                            <Flag className="h-3 w-3" aria-hidden="true" />
                            {item.flaggedCount}
                          </span>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          void softDeleteScanItem(item.id);
                          showToast('Removed paper from scan queue.', 'success');
                        }}
                        className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-slate-400 transition-colors hover:bg-red-50 hover:text-[#CE1126] dark:text-zinc-500 dark:hover:bg-red-500/15 dark:hover:text-red-400"
                        aria-label="Delete scanned paper"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>

                    {/* Student Select directly in queue card */}
                    <div onClick={(e) => e.stopPropagation()}>
                      <select
                        aria-label="Assign student"
                        value={item.studentId ?? ''}
                        onChange={(e) => {
                          void updateScanItem(item.id, {
                            studentId: e.target.value || null,
                          });
                        }}
                        className="min-h-[44px] w-full rounded-xl border border-slate-200/80 bg-slate-50/70 px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:border-[#0038A8] focus:outline-none focus:ring-2 focus:ring-[#0038A8]/20 dark:border-white/[0.08] dark:bg-[#111114] dark:text-zinc-100 dark:focus:border-[#38BDF8]/60"
                      >
                        <option value="">
                          {item.detectedStudentNumber !== null
                            ? `Unmatched (Detected #${String(item.detectedStudentNumber).padStart(2, '0')})`
                            : 'Select Student...'}
                        </option>
                        {classStudents.map((student) => (
                          <option key={student.id} value={student.id}>
                            {formatStudentLabel(student)}
                          </option>
                        ))}
                      </select>
                      {isDuplicate && (
                        <p className="mt-1.5 text-[11px] font-semibold text-[#CE1126] dark:text-[#F87171]">
                          Duplicate: {dupCount} papers assigned to this student for this assessment.
                          Remove or reassign one before syncing.
                        </p>
                      )}
                    </div>

                    {/* Key subtitle */}
                    <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-zinc-400">
                      <span className="truncate">{itemKey?.title ?? 'Answer Key'}</span>
                      {item.entryMode === 'manual' ? (
                        <span className="shrink-0 font-medium text-[#0038A8] dark:text-[#38BDF8]">
                          Manual
                        </span>
                      ) : item.entryMode === 'vision_ai' ? (
                        <span className="shrink-0 rounded-full bg-violet-100 px-2 py-0.5 text-[10px] font-semibold text-violet-800 dark:bg-violet-500/20 dark:text-violet-300">
                          Vision AI
                        </span>
                      ) : (
                        item.detectedStudentNumber !== null && (
                          <span className="shrink-0 tabular-nums">
                            OMR #{String(item.detectedStudentNumber).padStart(2, '0')}
                          </span>
                        )
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </section>

        {/* Paper Inspector */}
        <section
          ref={paperInspectorRef}
          aria-label="Paper Inspector"
          className={`${CARD_SURFACE_CLASS} min-w-0 scroll-mt-24 p-4 sm:p-5 lg:sticky lg:top-6 lg:col-span-7`}
        >
          {!selectedQueueItem ? (
            <div className="py-12 text-center text-sm text-slate-500 dark:text-zinc-400">
              Select a scanned paper from the queue to inspect and override answers.
            </div>
          ) : (
            <div className="space-y-5">
              {/* Inspector Header */}
              <div className="flex flex-col gap-3 border-b border-slate-200/60 pb-4 sm:flex-row sm:items-center sm:justify-between dark:border-white/[0.06]">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-lg font-bold text-[#0F2B5B] dark:text-[#F4F4F5]">
                      Paper Inspector
                    </h2>
                    <span
                      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${getStatusBadgeMeta(selectedQueueItem.status).className}`}
                    >
                      {getStatusBadgeMeta(selectedQueueItem.status).label}
                    </span>
                    {selectedQueueItem.entryMode === 'vision_ai' && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-violet-200/80 bg-violet-50 px-2.5 py-0.5 text-xs font-semibold text-violet-700 dark:border-violet-500/30 dark:bg-violet-500/15 dark:text-violet-300">
                        <Sparkles className="h-3 w-3" aria-hidden="true" />
                        Vision AI
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-zinc-400">
                    {inspectorAnswerKey?.title ?? 'Answer Key'} ·{' '}
                    <span className="font-semibold tabular-nums text-slate-700 dark:text-zinc-200">
                      Score: {selectedQueueItem.totalScore} / {selectedQueueItem.maxScore}
                    </span>{' '}
                    · <span className="tabular-nums">{selectedQueueItem.flaggedCount} flagged</span>
                  </p>
                </div>

                {/* Per-Paper Sync to Class Record */}
                {(() => {
                  const effAssessmentId =
                    selectedQueueItem.assessmentId ?? (targetAssessmentId || null);
                  const canSync = Boolean(selectedQueueItem.studentId && effAssessmentId);
                  const isSyncing = syncingItemId === selectedQueueItem.id;

                  return (
                    <button
                      type="button"
                      onClick={() => onSyncSingle(selectedQueueItem)}
                      disabled={!canSync || isSyncing}
                      className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#0038A8] px-4 py-2 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-[#0F2B5B] disabled:cursor-not-allowed disabled:opacity-50 dark:bg-[#009BDE] dark:hover:bg-[#0284C7]"
                    >
                      {isSyncing ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <CheckCircle2 className="h-4 w-4" />
                      )}
                      <span>
                        {selectedQueueItem.status === 'synced'
                          ? 'Update Class Record'
                          : 'Sync to Class Record'}
                      </span>
                    </button>
                  );
                })()}
              </div>

              {/* Notification & Guardrail Banner for Unresolved 2-Shaded / Crossed-Out Errors */}
              {hasUnresolvedMarkErrors(selectedQueueItem) && (
                <div
                  ref={inspectorErrorBannerRef}
                  className="rounded-xl border border-amber-300/80 bg-amber-50/85 p-3.5 dark:border-amber-500/35 dark:bg-amber-500/10"
                >
                  <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex items-start gap-2.5 text-xs text-amber-900 dark:text-amber-200">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#D97706] dark:text-[#F59E0B]" />
                      <div>
                        <p className="font-semibold">
                          Action needed:{' '}
                          {selectedQueueItem.answers.filter(isUnresolvedMarkError).length} item(s)
                          flagged for 2-shaded or crossed-out marks
                        </p>
                        <p className="mt-0.5 opacity-90">
                          Defaulted to 0 pts until you confirm whether to accept a mark or mark it
                          Invalid.
                        </p>
                      </div>
                    </div>
                    {!flaggedOnly && (
                      <button
                        type="button"
                        onClick={onTriggerScrollToFirstFlagged}
                        className="inline-flex min-h-[36px] shrink-0 items-center justify-center rounded-lg border border-amber-400/60 bg-white px-3 py-1.5 text-xs font-semibold text-[#B45309] hover:bg-amber-100 dark:border-amber-500/40 dark:bg-[#18181B] dark:text-[#F59E0B]"
                      >
                        Filter Flagged
                      </button>
                    )}
                  </div>

                  {confirmSingleErrorSyncId === selectedQueueItem.id && (
                    <div className="mt-3 flex flex-col gap-2 border-t border-amber-300/60 pt-3 sm:flex-row sm:items-center sm:justify-between dark:border-amber-500/25">
                      <p className="text-xs font-semibold text-amber-950 dark:text-amber-100">
                        Unresolved errors remain — what should be done next?
                      </p>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            onDismissSingleErrorConfirm();
                            onTriggerScrollToFirstFlagged();
                          }}
                          className="min-h-[40px] rounded-xl border border-slate-300/80 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-white/[0.1] dark:bg-[#18181B] dark:text-zinc-200"
                        >
                          Review Flagged Items
                        </button>
                        <button
                          type="button"
                          onClick={() => onSyncSingle(selectedQueueItem, true)}
                          className="min-h-[40px] rounded-xl bg-[#CE1126] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-red-800 dark:bg-red-600 dark:hover:bg-red-500"
                        >
                          Mark Unresolved Invalid (0 pts) &amp; Sync
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {selectedQueueItem.entryMode === 'vision_ai' && selectedQueueItem.aiNotes && (
                <div className="rounded-xl border border-violet-200/80 bg-violet-50/70 px-3.5 py-2.5 text-xs text-violet-900 dark:border-violet-500/30 dark:bg-violet-500/10 dark:text-violet-200">
                  <span className="font-semibold">Vision AI Note:</span> {selectedQueueItem.aiNotes}
                </div>
              )}

              {/* Captured Photo Preview + Student/Assessment Selectors */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-12">
                <div className="min-w-0 sm:col-span-5">
                  {selectedQueueItem.imageDataUrl ? (
                    <div className="relative overflow-hidden rounded-xl border border-slate-200/70 bg-slate-100 dark:border-white/[0.07] dark:bg-[#111114]">
                      <img
                        src={selectedQueueItem.imageDataUrl}
                        alt="Captured OMR sheet preview"
                        className="max-h-64 w-full object-contain"
                      />
                      <button
                        type="button"
                        onClick={onOpenZoomPhoto}
                        className="absolute right-2 bottom-2 inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-slate-900/75 px-2.5 py-1 text-xs font-medium text-white backdrop-blur-xs transition-colors hover:bg-slate-900"
                      >
                        <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Zoom</span>
                      </button>
                    </div>
                  ) : (
                    <div className="flex min-h-[168px] flex-col items-center justify-center gap-2 rounded-xl border border-slate-200/70 bg-slate-50/80 p-5 text-center dark:border-white/[0.07] dark:bg-[#111114]">
                      <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#EFF6FF] text-[#0038A8] dark:bg-[#38BDF8]/15 dark:text-[#38BDF8]">
                        <PenLine className="h-5 w-5" aria-hidden="true" />
                      </div>
                      <p className="text-sm font-semibold text-slate-800 dark:text-[#F4F4F5]">
                        Manual Letter Entry (No Photo)
                      </p>
                      <p className="text-xs text-slate-500 dark:text-zinc-400">
                        Recorded manually without a camera photo. Tap any answer below to adjust.
                      </p>
                    </div>
                  )}
                </div>

                <div className="min-w-0 space-y-3 sm:col-span-7">
                  <div>
                    <label
                      htmlFor="inspector-student-select"
                      className="mb-1 block text-xs font-semibold text-slate-600 dark:text-zinc-300"
                    >
                      Student
                      {selectedQueueItem.detectedStudentNumber !== null && (
                        <span className="ml-2 font-normal tabular-nums text-slate-500 dark:text-zinc-400">
                          (OMR detected #
                          {String(selectedQueueItem.detectedStudentNumber).padStart(2, '0')})
                        </span>
                      )}
                    </label>
                    <select
                      id="inspector-student-select"
                      value={selectedQueueItem.studentId ?? ''}
                      onChange={(e) => {
                        void updateScanItem(selectedQueueItem.id, {
                          studentId: e.target.value || null,
                        });
                      }}
                      className={INPUT_CLASS}
                    >
                      <option value="">Select Student...</option>
                      {classStudents.map((student) => (
                        <option key={student.id} value={student.id}>
                          {formatStudentLabel(student)}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <div className="mb-1 flex items-center justify-between gap-2">
                      <label
                        htmlFor="inspector-assessment-select"
                        className="text-xs font-semibold text-slate-600 dark:text-zinc-300"
                      >
                        Class Record Assessment
                      </label>
                      {activeGradingProfile && activeClass && (
                        <button
                          type="button"
                          onClick={onOpenCreateAssessment}
                          className="text-xs font-semibold text-[#0038A8] hover:underline dark:text-[#38BDF8]"
                        >
                          + New
                        </button>
                      )}
                    </div>
                    <select
                      id="inspector-assessment-select"
                      value={selectedQueueItem.assessmentId ?? targetAssessmentId ?? ''}
                      onChange={(e) => {
                        void updateScanItem(selectedQueueItem.id, {
                          assessmentId: e.target.value || null,
                        });
                      }}
                      className={INPUT_CLASS}
                    >
                      <option value="">Select Assessment...</option>
                      {quarterAssessments.map((assess) => (
                        <option key={assess.id} value={assess.id}>
                          {assess.title} ({assess.totalPoints} pts)
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              {/* Item-by-Item Answer List Controls */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/60 pt-4 dark:border-white/[0.06]">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={onToggleFlaggedOnly}
                    aria-pressed={flaggedOnly}
                    className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors ${
                      flaggedOnly
                        ? 'border-amber-300 bg-amber-50 text-[#B45309] dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-[#F59E0B]'
                        : 'border-slate-200/80 bg-white text-slate-700 hover:bg-slate-50 dark:border-white/[0.08] dark:bg-[#111114] dark:text-zinc-200 dark:hover:bg-white/[0.06]'
                    }`}
                  >
                    <Filter className="h-3.5 w-3.5" aria-hidden="true" />
                    <span className="tabular-nums">
                      Flagged Only ({selectedQueueItem.flaggedCount})
                    </span>
                  </button>

                  {selectedQueueItem.flaggedCount > 0 && (
                    <button
                      type="button"
                      onClick={() => onClearAllFlags(selectedQueueItem)}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-emerald-200/80 bg-emerald-50/70 px-3.5 py-2 text-xs font-semibold text-[#15803D] transition-colors hover:bg-emerald-100 dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:text-emerald-300 dark:hover:bg-emerald-500/20"
                    >
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Mark All Reviewed</span>
                    </button>
                  )}
                </div>

                <span className="text-xs text-slate-500 dark:text-zinc-400">
                  Tap any option to override &amp; auto-grade
                </span>
              </div>

              {/* Item-by-Item Answer List */}
              {inspectorAnswers.length === 0 ? (
                <div
                  className={`${INNER_WELL_CLASS} p-6 text-center text-sm text-slate-500 dark:text-zinc-400`}
                >
                  No flagged items on this paper. Toggle &ldquo;Flagged Only&rdquo; off to view all
                  answers.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {inspectorAnswers.map((ans) => {
                    const keyItem = inspectorKeyItemMap.get(ans.itemNumber);
                    const itemType = keyItem?.type ?? 'mcq4';
                    const options = getQuestionOptions(itemType);
                    const detectedLabel = describeDetectedMark(ans, itemType);

                    return (
                      <div
                        key={ans.itemNumber}
                        ref={(el) => {
                          itemCardRefs.current[ans.itemNumber] = el;
                        }}
                        className={`rounded-xl border p-3 transition-colors ${
                          ans.flagged
                            ? 'border-amber-300/80 bg-amber-50/50 dark:border-amber-500/35 dark:bg-amber-500/10'
                            : 'border-slate-200/60 bg-slate-50/60 dark:border-white/[0.06] dark:bg-[#111114]/90'
                        }`}
                      >
                        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                          {/* Item Metadata */}
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-white text-xs font-bold tabular-nums text-[#0F2B5B] shadow-2xs ring-1 ring-slate-200/80 dark:bg-[#18181B] dark:text-[#F4F4F5] dark:ring-white/[0.08]">
                              {ans.itemNumber}
                            </span>

                            <div>
                              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                                <span className="font-semibold text-slate-800 dark:text-zinc-200">
                                  Key: {keyItem?.correctAnswer ?? '—'}
                                </span>
                                <span className="text-slate-400 dark:text-zinc-600">·</span>
                                <span className="text-slate-500 dark:text-zinc-400">
                                  {formatQuestionTypeLabel(itemType)}
                                </span>
                                <span className="text-slate-400 dark:text-zinc-600">·</span>
                                <span
                                  className={`font-medium tabular-nums ${
                                    ans.flagged
                                      ? 'text-[#D97706] dark:text-[#F59E0B]'
                                      : 'text-slate-500 dark:text-zinc-400'
                                  }`}
                                >
                                  {detectedLabel}
                                </span>
                              </div>
                            </div>
                          </div>

                          {/* Points Badge */}
                          <div className="flex items-center gap-2 self-start sm:self-center">
                            {ans.flagged && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-[#B45309] dark:bg-amber-500/20 dark:text-[#F59E0B]">
                                <Flag className="h-3 w-3" aria-hidden="true" />
                                {ans.flagReason === 'multi_shaded'
                                  ? `${ans.shadedAnswers?.length ?? 2} Shaded`
                                  : ans.flagReason === 'crossed_out'
                                    ? 'Crossed Out'
                                    : 'Flagged'}
                              </span>
                            )}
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
                        </div>

                        {/* Inline Cropped Bubble Row Preview for Flagged OMR Items (or Zoom button for Vision AI) */}
                        {ans.flagged &&
                          inspectorAnswerKey &&
                          selectedQueueItem.imageDataUrl &&
                          (selectedQueueItem.entryMode === 'vision_ai' ? (
                            <div className="mt-2.5 flex items-center justify-between gap-2 rounded-xl border border-slate-200/70 bg-white/80 px-3 py-2 text-xs text-slate-600 dark:border-white/[0.08] dark:bg-[#18181B]/80 dark:text-zinc-300">
                              <span>
                                Handwritten / regular paper photo — inspect full page to verify
                                mark.
                              </span>
                              <button
                                type="button"
                                onClick={onOpenZoomPhoto}
                                className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-[#0038A8] hover:bg-[#EFF6FF] dark:border-white/[0.08] dark:bg-[#111114] dark:text-[#38BDF8] dark:hover:bg-white/[0.06]"
                              >
                                <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Inspect Full Paper</span>
                              </button>
                            </div>
                          ) : (
                            <FlaggedRowCrop
                              imageDataUrl={selectedQueueItem.imageDataUrl}
                              answerKey={inspectorAnswerKey}
                              itemNumber={ans.itemNumber}
                              detectedQuad={selectedQueueItem.detectedQuad}
                              onZoom={onOpenZoomPhoto}
                            />
                          ))}

                        {/* Teacher Action Prompt for Multi-Shaded / Crossed-Out Errors */}
                        {isUnresolvedMarkError(ans) && (
                          <div className="mt-2.5 flex flex-col gap-2 rounded-xl border border-amber-300/70 bg-white/90 p-2.5 sm:flex-row sm:items-center sm:justify-between dark:border-amber-500/30 dark:bg-[#18181B]/90">
                            <p className="text-xs font-medium text-amber-900 dark:text-amber-200">
                              {ans.flagReason === 'multi_shaded'
                                ? `Error: ${ans.shadedAnswers?.length ?? 2} bubbles shaded (${ans.shadedAnswers?.join(', ') || 'multiple'}) — what should be done?`
                                : ans.suggestedAnswer
                                  ? `Possible cross-out on ${ans.crossedOutAnswers?.join(', ') || 'wrong mark'} with ${ans.suggestedAnswer} shaded — accept ${ans.suggestedAnswer} or mark invalid?`
                                  : `Crossed out ${ans.crossedOutAnswers?.join(', ') || 'mark'} with no replacement — choose an action:`}
                            </p>
                            <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                              {ans.flagReason === 'crossed_out' && ans.suggestedAnswer && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    onOverrideItemAnswer(
                                      selectedQueueItem,
                                      ans.itemNumber,
                                      ans.suggestedAnswer!,
                                      true,
                                    )
                                  }
                                  className="min-h-[36px] rounded-lg bg-[#15803D] px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500"
                                >
                                  Accept {ans.suggestedAnswer}
                                </button>
                              )}
                              {ans.flagReason === 'multi_shaded' &&
                                (ans.shadedAnswers ?? []).map((opt) => (
                                  <button
                                    key={opt}
                                    type="button"
                                    onClick={() =>
                                      onOverrideItemAnswer(selectedQueueItem, ans.itemNumber, opt, true)
                                    }
                                    className="min-h-[36px] rounded-lg border border-slate-300/80 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-white/[0.1] dark:bg-[#111114] dark:text-zinc-200 dark:hover:bg-white/[0.08]"
                                  >
                                    Accept {opt}
                                  </button>
                                ))}
                              <button
                                type="button"
                                onClick={() =>
                                  onOverrideItemAnswer(
                                    selectedQueueItem,
                                    ans.itemNumber,
                                    INVALID_OMR_ANSWER,
                                    true,
                                  )
                                }
                                className="min-h-[36px] rounded-lg bg-[#CE1126] px-2.5 py-1 text-xs font-semibold text-white hover:bg-red-800 dark:bg-red-600 dark:hover:bg-red-500"
                              >
                                Mark Invalid (0 pts)
                              </button>
                            </div>
                          </div>
                        )}

                        {/* 1-Tap Override Controls */}
                        <div className="mt-3 flex flex-wrap items-center gap-1.5">
                          {itemType === 'short' ? (
                            <div className="flex w-full flex-wrap items-center gap-2">
                              <input
                                type="text"
                                value={ans.selectedAnswer ?? ''}
                                placeholder="Type student answer..."
                                onChange={(e) => {
                                  onOverrideItemAnswer(
                                    selectedQueueItem,
                                    ans.itemNumber,
                                    e.target.value.length > 0 ? e.target.value : null,
                                    true,
                                  );
                                }}
                                className="min-h-[44px] min-w-[160px] flex-1 rounded-xl border border-slate-300/80 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-[#0038A8] focus:outline-none focus:ring-2 focus:ring-[#0038A8]/20 dark:border-white/[0.09] dark:bg-[#18181B] dark:text-[#F4F4F5] dark:focus:border-[#38BDF8]/60"
                              />
                              {keyItem?.correctAnswer && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    onOverrideItemAnswer(
                                      selectedQueueItem,
                                      ans.itemNumber,
                                      keyItem.correctAnswer,
                                      true,
                                    )
                                  }
                                  className={`min-h-[44px] rounded-xl border px-3 text-xs font-semibold transition-colors ${
                                    ans.isCorrect && !ans.flagged
                                      ? 'border-[#15803D] bg-[#15803D] text-white'
                                      : 'border-emerald-200 bg-white text-[#15803D] hover:bg-emerald-50 dark:border-emerald-500/30 dark:bg-[#18181B] dark:text-emerald-300 dark:hover:bg-emerald-500/15'
                                  }`}
                                >
                                  Mark Correct ({keyItem.correctAnswer})
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() =>
                                  onOverrideItemAnswer(selectedQueueItem, ans.itemNumber, null, true)
                                }
                                className={`min-h-[44px] rounded-xl border px-3 text-xs font-semibold transition-colors ${
                                  ans.selectedAnswer === null && !ans.flagged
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
                                    onClick={() =>
                                      onOverrideItemAnswer(selectedQueueItem, ans.itemNumber, opt, true)
                                    }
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
                                onClick={() =>
                                  onOverrideItemAnswer(selectedQueueItem, ans.itemNumber, null, true)
                                }
                                className={`min-h-[44px] rounded-xl border px-3 text-xs font-semibold transition-colors ${
                                  ans.selectedAnswer === null && !ans.flagged
                                    ? 'border-slate-700 bg-slate-700 text-white dark:border-zinc-500 dark:bg-zinc-600'
                                    : 'border-slate-200/80 bg-white text-slate-600 hover:bg-slate-100 dark:border-white/[0.08] dark:bg-[#18181B] dark:text-zinc-300 dark:hover:bg-white/[0.06]'
                                }`}
                              >
                                Blank
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  onOverrideItemAnswer(
                                    selectedQueueItem,
                                    ans.itemNumber,
                                    INVALID_OMR_ANSWER,
                                    true,
                                  )
                                }
                                className={`min-h-[44px] rounded-xl border px-3 text-xs font-semibold transition-colors ${
                                  ans.selectedAnswer === INVALID_OMR_ANSWER && !ans.flagged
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
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
