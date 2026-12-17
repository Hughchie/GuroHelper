import React from 'react';
import {
  Camera,
  CameraOff,
  ClipboardCheck,
  FileCheck2,
  Loader2,
  RefreshCw,
  ScanLine,
  Upload,
} from 'lucide-react';
import { EmptyState } from '../EmptyState';
import type { AnswerKey, ClassSection, Quarter } from '../../types/models';
import { CARD_SURFACE_CLASS, INNER_WELL_CLASS } from './smartScanHelpers';

export interface OmrCaptureTabProps {
  activeClass: ClassSection | null;
  activeQuarter: Quarter;
  selectedAnswerKey: AnswerKey | null;
  otherQuarterKeyCount: number;
  studentCount: number;
  videoRef: React.RefObject<HTMLVideoElement | null>;
  cameraEnabled: boolean;
  onToggleCamera: () => void;
  onEnableCamera: () => void;
  cameraState: 'idle' | 'starting' | 'active' | 'error';
  cameraError: string | null;
  snapping: boolean;
  batchProgress: { done: number; total: number } | null;
  onRetryCamera: () => void;
  onSnapPaper: () => void;
  onUploadPhotos: (e: React.ChangeEvent<HTMLInputElement>) => void;
  queueStats: {
    total: number;
    needsReview: number;
    ready: number;
    synced: number;
  };
  onOpenReview: () => void;
  onCreateAnswerKey: () => void;
}

export function OmrCaptureTab({
  activeClass,
  activeQuarter,
  selectedAnswerKey,
  otherQuarterKeyCount,
  studentCount,
  videoRef,
  cameraEnabled,
  onToggleCamera,
  onEnableCamera,
  cameraState,
  cameraError,
  snapping,
  batchProgress,
  onRetryCamera,
  onSnapPaper,
  onUploadPhotos,
  queueStats,
  onOpenReview,
  onCreateAnswerKey,
}: OmrCaptureTabProps) {
  if (!selectedAnswerKey) {
    return (
      <EmptyState
        icon={<FileCheck2 className="h-7 w-7" aria-hidden="true" />}
        title={`No Answer Key for ${activeClass?.name ?? 'Class'} · T${activeQuarter}`}
        description={
          otherQuarterKeyCount > 0
            ? `You have ${otherQuarterKeyCount} Answer Key${otherQuarterKeyCount === 1 ? '' : 's'} in another term. Switch terms above or create a new Answer Key for Term ${activeQuarter}.`
            : 'Create a Master Answer Key first so Smart Scan knows the item types, choices, and point values to grade offline.'
        }
        actionLabel="Create Answer Key"
        onAction={onCreateAnswerKey}
      />
    );
  }

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Left: Camera Viewfinder + Snap Paper */}
      <section
        aria-label="Live Camera OMR Viewfinder"
        className={`${CARD_SURFACE_CLASS} min-w-0 p-4 sm:p-5 lg:col-span-7`}
      >
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span
              className={`inline-flex h-2.5 w-2.5 rounded-full ${
                cameraState === 'active'
                  ? 'bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.7)]'
                  : cameraState === 'starting'
                    ? 'animate-pulse bg-amber-500'
                    : 'bg-slate-400 dark:bg-zinc-600'
              }`}
            />
            <h2 className="text-base font-semibold text-slate-900 dark:text-[#F4F4F5]">
              Rear Camera Viewfinder
            </h2>
          </div>

          <button
            type="button"
            onClick={onToggleCamera}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-200/80 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-white/[0.08] dark:bg-[#111114] dark:text-zinc-200 dark:hover:bg-white/[0.06]"
          >
            {cameraEnabled ? (
              <>
                <CameraOff className="h-4 w-4" aria-hidden="true" />
                <span>Pause Camera</span>
              </>
            ) : (
              <>
                <Camera className="h-4 w-4" aria-hidden="true" />
                <span>Start Camera</span>
              </>
            )}
          </button>
        </div>

        {/* Viewfinder Container */}
        <div className="relative aspect-[3/4] w-full overflow-hidden rounded-2xl border border-slate-200/70 bg-slate-900 sm:aspect-[4/3] dark:border-white/[0.08] dark:bg-[#111114]">
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            className={`h-full w-full object-cover ${
              cameraState === 'active' ? 'opacity-100' : 'opacity-0'
            }`}
          />

          {/* 4-Corner Fiducial Alignment Overlay */}
          {cameraState === 'active' && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 flex flex-col justify-between p-5 sm:p-7"
            >
              <div className="flex items-start justify-between">
                <div className="h-10 w-10 rounded-tl-xl border-t-4 border-l-4 border-[#F59E0B] shadow-xs" />
                <div className="rounded-full bg-slate-950/70 px-3 py-1 text-xs font-medium text-white backdrop-blur-xs">
                  Align 4 black corner squares inside frame
                </div>
                <div className="h-10 w-10 rounded-tr-xl border-t-4 border-r-4 border-[#F59E0B] shadow-xs" />
              </div>

              <div className="mx-auto flex items-center gap-1.5 rounded-full border border-white/20 bg-slate-950/45 px-3 py-1 text-[11px] font-medium text-white/90">
                <ScanLine className="h-3.5 w-3.5 text-[#F59E0B]" />
                <span className="tabular-nums">
                  {selectedAnswerKey.title} · {selectedAnswerKey.items.length} items
                </span>
              </div>

              <div className="flex items-end justify-between">
                <div className="h-10 w-10 rounded-bl-xl border-b-4 border-l-4 border-[#F59E0B] shadow-xs" />
                <div className="h-10 w-10 rounded-br-xl border-r-4 border-b-4 border-[#F59E0B] shadow-xs" />
              </div>
            </div>
          )}

          {/* Starting / Paused / Fallback Overlay */}
          {cameraState !== 'active' && (
            <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center">
              {cameraState === 'starting' ? (
                <>
                  <Loader2 className="mb-3 h-8 w-8 animate-spin text-[#38BDF8]" />
                  <p className="text-sm font-medium text-white">Starting rear camera...</p>
                </>
              ) : cameraState === 'error' ? (
                <div className="max-w-sm space-y-3">
                  <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-500/15 text-[#F59E0B]">
                    <CameraOff className="h-6 w-6" aria-hidden="true" />
                  </div>
                  <h3 className="text-base font-semibold text-white">Camera Unavailable</h3>
                  <p className="text-xs leading-relaxed text-zinc-300">{cameraError}</p>
                  <button
                    type="button"
                    onClick={onRetryCamera}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#009BDE] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#0284C7]"
                  >
                    <RefreshCw className="h-4 w-4" aria-hidden="true" />
                    Retry Camera
                  </button>
                </div>
              ) : (
                <div className="max-w-sm space-y-3">
                  <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-white/10 text-zinc-200">
                    <Camera className="h-6 w-6" aria-hidden="true" />
                  </div>
                  <p className="text-sm font-medium text-zinc-200">Camera preview is paused</p>
                  <button
                    type="button"
                    onClick={onEnableCamera}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#009BDE] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#0284C7]"
                  >
                    <Camera className="h-4 w-4" aria-hidden="true" />
                    Resume Camera
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Big 56px Snap Paper Button */}
        <div className="mt-4">
          <button
            type="button"
            onClick={onSnapPaper}
            disabled={cameraState !== 'active' || snapping}
            className="inline-flex h-14 min-h-[56px] w-full items-center justify-center gap-2.5 rounded-2xl bg-[#0038A8] px-6 text-base font-bold text-white shadow-sm transition-all hover:bg-[#0F2B5B] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50 dark:bg-[#009BDE] dark:hover:bg-[#0284C7]"
          >
            {snapping ? (
              <>
                <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
                <span>Scanning Sheet...</span>
              </>
            ) : (
              <>
                <Camera className="h-5 w-5" aria-hidden="true" />
                <span>Snap Paper</span>
              </>
            )}
          </button>
        </div>
      </section>

      {/* Right: Batch Upload, Sample Sheet & Queue Summary */}
      <div className="min-w-0 space-y-5 lg:col-span-5">
        {/* Batch Upload & Sample OMR */}
        <section
          aria-label="Offline Photo & Sample Scanning"
          className={`${CARD_SURFACE_CLASS} space-y-4 p-5`}
        >
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-[#F4F4F5]">
              Batch Upload &amp; Offline Demo
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-[#A1A1AA]">
              Already took photos of student sheets, or want to test OMR detection without a printed
              paper?
            </p>
          </div>

          {/* Upload Photos (Batch) */}
          <div>
            <label className="flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2.5 rounded-xl border border-slate-200/80 bg-[#EFF6FF] px-4 py-3 text-sm font-semibold text-[#0038A8] transition-colors hover:bg-blue-100/80 dark:border-[#38BDF8]/25 dark:bg-[#38BDF8]/12 dark:text-[#38BDF8] dark:hover:bg-[#38BDF8]/20">
              {batchProgress ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span className="tabular-nums">
                    Scanning {batchProgress.done} of {batchProgress.total}...
                  </span>
                </>
              ) : (
                <>
                  <Upload className="h-4 w-4" aria-hidden="true" />
                  <span>Upload Photos (Batch)</span>
                </>
              )}
              <input
                type="file"
                accept="image/*"
                multiple
                disabled={Boolean(batchProgress)}
                onChange={onUploadPhotos}
                className="sr-only"
              />
            </label>
          </div>

          <div className={`${INNER_WELL_CLASS} p-3.5 text-xs text-slate-600 dark:text-zinc-300`}>
            <p className="font-semibold text-slate-800 dark:text-[#F4F4F5]">
              Selected Key: {selectedAnswerKey.title}
            </p>
            <p className="mt-1 tabular-nums text-slate-500 dark:text-zinc-400">
              {selectedAnswerKey.items.length} items · {selectedAnswerKey.totalPoints} max points ·{' '}
              {studentCount} students in roster
            </p>
          </div>
        </section>

        {/* Live Queue Snapshot */}
        <section
          aria-label="Queue Summary"
          className={`${CARD_SURFACE_CLASS} space-y-4 p-5`}
        >
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900 dark:text-[#F4F4F5]">
              Snap Queue Summary
            </h2>
            <span className="text-xs font-semibold tabular-nums text-slate-500 dark:text-zinc-400">
              {queueStats.total} paper{queueStats.total === 1 ? '' : 's'}
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <div className={`${INNER_WELL_CLASS} p-3 text-center`}>
              <div className="text-lg font-bold tabular-nums text-[#D97706] dark:text-[#F59E0B]">
                {queueStats.needsReview}
              </div>
              <div className="text-[11px] font-medium text-slate-500 dark:text-zinc-400">
                Needs Review
              </div>
            </div>
            <div className={`${INNER_WELL_CLASS} p-3 text-center`}>
              <div className="text-lg font-bold tabular-nums text-[#15803D] dark:text-emerald-400">
                {queueStats.ready}
              </div>
              <div className="text-[11px] font-medium text-slate-500 dark:text-zinc-400">
                Ready
              </div>
            </div>
            <div className={`${INNER_WELL_CLASS} p-3 text-center`}>
              <div className="text-lg font-bold tabular-nums text-[#0038A8] dark:text-[#38BDF8]">
                {queueStats.synced}
              </div>
              <div className="text-[11px] font-medium text-slate-500 dark:text-zinc-400">
                Synced
              </div>
            </div>
          </div>

          {queueStats.total > 0 && (
            <button
              type="button"
              onClick={onOpenReview}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#0F2B5B] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#0038A8] dark:bg-white/[0.08] dark:text-[#F4F4F5] dark:hover:bg-white/[0.14]"
            >
              <ClipboardCheck className="h-4 w-4" aria-hidden="true" />
              <span>Review &amp; Sync ({queueStats.total})</span>
            </button>
          )}
        </section>
      </div>
    </div>
  );
}
