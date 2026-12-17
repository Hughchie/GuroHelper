import React from 'react';
import {
  AlertCircle,
  Camera,
  CameraOff,
  ClipboardCheck,
  FileCheck2,
  Loader2,
  Shield,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import { AI_PROVIDER_PRESETS } from '../../lib/ai';
import { EmptyState } from '../EmptyState';
import type {
  AnswerKey,
  AppSettings,
  ClassSection,
  Quarter,
  Student,
} from '../../types/models';
import {
  CARD_SURFACE_CLASS,
  INNER_WELL_CLASS,
  INPUT_CLASS,
  formatStudentLabel,
  type VisionPhotoItem,
} from './smartScanHelpers';

export interface VisionAiTabProps {
  activeClass: ClassSection | null;
  activeQuarter: Quarter;
  selectedAnswerKey: AnswerKey | null;
  settings: AppSettings | undefined;
  classStudents: Student[];
  aiVisionReady: boolean;
  aiVisionDisabledReason: string | null;
  visionError: string | null;
  visionErrorRef: React.RefObject<HTMLDivElement | null>;
  visionPhotos: VisionPhotoItem[];
  safeVisionIndex: number;
  activeVisionPhoto: VisionPhotoItem | null;
  activeVisionMaskPercent: number;
  visionMaskPercent: number;
  visionMaskedPreviewUrl: string;
  visionStudentId: string;
  visionScanning: boolean;
  visionProgress: { done: number; total: number } | null;
  visionVideoRef: React.RefObject<HTMLVideoElement | null>;
  visionCameraOpen: boolean;
  visionCameraState: 'idle' | 'starting' | 'active' | 'error';
  visionCameraError: string | null;
  visionCameraPaneRef: React.RefObject<HTMLDivElement | null>;
  queueTotal: number;
  onCreateAnswerKey: () => void;
  onConfigureAi: () => void;
  onUseOfflineOmr: () => void;
  onOpenReview: () => void;
  onVisionFilesSelected: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onToggleVisionCamera: () => void;
  onCloseVisionCamera: () => void;
  onCaptureVisionFrame: () => void;
  onSetActiveVisionMask: (percent: number) => void;
  onApplyMaskToAllPhotos: () => void;
  onSelectVisionIndex: (updater: number | ((prev: number) => number)) => void;
  onRemoveVisionPhoto: (index: number) => void;
  onClearAllPhotos: () => void;
  onSelectVisionStudentId: (id: string) => void;
  onRunVisionScan: () => void;
}

export function VisionAiTab({
  activeClass,
  activeQuarter,
  selectedAnswerKey,
  settings,
  classStudents,
  aiVisionReady,
  aiVisionDisabledReason,
  visionError,
  visionErrorRef,
  visionPhotos,
  safeVisionIndex,
  activeVisionPhoto,
  activeVisionMaskPercent,
  visionMaskPercent,
  visionMaskedPreviewUrl,
  visionStudentId,
  visionScanning,
  visionProgress,
  visionVideoRef,
  visionCameraOpen,
  visionCameraState,
  visionCameraError,
  visionCameraPaneRef,
  queueTotal,
  onCreateAnswerKey,
  onConfigureAi,
  onUseOfflineOmr,
  onOpenReview,
  onVisionFilesSelected,
  onToggleVisionCamera,
  onCloseVisionCamera,
  onCaptureVisionFrame,
  onSetActiveVisionMask,
  onApplyMaskToAllPhotos,
  onSelectVisionIndex,
  onRemoveVisionPhoto,
  onClearAllPhotos,
  onSelectVisionStudentId,
  onRunVisionScan,
}: VisionAiTabProps) {
  if (!selectedAnswerKey) {
    return (
      <EmptyState
        icon={<FileCheck2 className="h-7 w-7" aria-hidden="true" />}
        title={`No Answer Key for ${activeClass?.name ?? 'Class'} · T${activeQuarter}`}
        description="Create a Master Answer Key first so Vision AI knows the item numbers and question types while grading stays 100% deterministic on your device."
        actionLabel="Create Answer Key"
        onAction={onCreateAnswerKey}
      />
    );
  }

  if (!aiVisionReady) {
    return (
      <section className={`${CARD_SURFACE_CLASS} p-6 sm:p-8`}>
        <div className="mx-auto max-w-2xl space-y-4 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#EFF6FF] text-[#0038A8] dark:bg-[#38BDF8]/15 dark:text-[#38BDF8]">
            <Sparkles className="h-6 w-6" aria-hidden="true" />
          </div>
          <h2 className="text-lg font-bold text-[#0F2B5B] dark:text-[#F4F4F5]">
            Optional Vision AI for Handwritten &amp; Regular Papers
          </h2>
          <p className="text-sm leading-relaxed text-slate-600 dark:text-[#A1A1AA]">
            {aiVisionDisabledReason ??
              'Connect your own Gemini, OpenAI, or OpenAI-compatible key to read handwritten quiz sheets, test papers, and short-answer papers.'}
          </p>
          <div
            className={`${INNER_WELL_CLASS} mx-auto max-w-xl space-y-1.5 p-4 text-left text-xs leading-relaxed text-slate-600 dark:text-zinc-300`}
          >
            <div className="flex items-center gap-2 font-semibold text-[#0F2B5B] dark:text-[#F4F4F5]">
              <Shield className="h-4 w-4 text-[#0038A8] dark:text-[#38BDF8]" aria-hidden="true" />
              <span>Privacy-First BYOK Design</span>
            </div>
            <p>
              • GuroHelper automatically covers the top Name/LRN header band with a Privacy Mask
              before any image leaves your browser.
            </p>
            <p>
              • Answer keys are never sent to AI — your scores are computed locally on your device
              for full DepEd verification.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
            <button
              type="button"
              onClick={onConfigureAi}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#0038A8] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#0F2B5B] dark:bg-[#009BDE] dark:hover:bg-[#0284C7]"
            >
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              <span>Configure Optional AI in Settings</span>
            </button>
            <button
              type="button"
              onClick={onUseOfflineOmr}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-200/80 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-white/[0.08] dark:bg-[#111114] dark:text-zinc-200 dark:hover:bg-white/[0.06]"
            >
              <span>Use Free Offline OMR Instead</span>
            </button>
          </div>
        </div>
      </section>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Left: Upload / Camera + Privacy Header Mask */}
      <section
        aria-label="Vision AI Paper Upload and Privacy Mask"
        className={`${CARD_SURFACE_CLASS} min-w-0 space-y-5 p-5 lg:col-span-7`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-[#0F2B5B] dark:text-[#F4F4F5]">
              Handwritten &amp; Regular Paper Scanner
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-[#A1A1AA]">
              Active provider:{' '}
              <strong className="text-slate-700 dark:text-zinc-200">
                {settings?.ai
                  ? `${AI_PROVIDER_PRESETS[settings.ai.provider].shortLabel} · ${settings.ai.model}`
                  : 'BYOK'}
              </strong>
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200/80 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-[#15803D] dark:border-emerald-500/25 dark:bg-emerald-500/15 dark:text-emerald-300">
            <Shield className="h-3.5 w-3.5" aria-hidden="true" />
            Header Privacy Mask Active
          </span>
        </div>

        {visionError && (
          <div
            ref={visionErrorRef}
            role="alert"
            className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-[#FEF2F2] p-3.5 text-xs font-medium text-[#CE1126] dark:border-red-500/30 dark:bg-red-500/10 dark:text-[#F87171]"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{visionError}</span>
          </div>
        )}

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="flex min-h-[48px] cursor-pointer items-center justify-center gap-2 rounded-xl border border-slate-200/80 bg-[#EFF6FF] px-4 py-3 text-sm font-semibold text-[#0038A8] transition-colors hover:bg-blue-100/80 dark:border-[#38BDF8]/25 dark:bg-[#38BDF8]/12 dark:text-[#38BDF8] dark:hover:bg-[#38BDF8]/20">
            <Upload className="h-4 w-4" aria-hidden="true" />
            <span>Upload Paper Photos</span>
            <input
              type="file"
              accept="image/*"
              multiple
              disabled={visionScanning}
              onChange={onVisionFilesSelected}
              className="sr-only"
            />
          </label>

          <button
            type="button"
            disabled={visionScanning}
            onClick={onToggleVisionCamera}
            className={`flex min-h-[48px] cursor-pointer items-center justify-center gap-2 rounded-xl border px-4 py-3 text-sm font-semibold transition-colors disabled:opacity-50 ${
              visionCameraOpen
                ? 'border-[#0038A8] bg-[#EFF6FF] text-[#0038A8] dark:border-[#38BDF8]/50 dark:bg-[#38BDF8]/15 dark:text-[#38BDF8]'
                : 'border-slate-200/80 bg-white text-slate-700 hover:bg-slate-50 dark:border-white/[0.08] dark:bg-[#111114] dark:text-zinc-200 dark:hover:bg-white/[0.06]'
            }`}
          >
            {visionCameraOpen ? (
              <>
                <CameraOff className="h-4 w-4" aria-hidden="true" />
                <span>Close Camera</span>
              </>
            ) : (
              <>
                <Camera className="h-4 w-4" aria-hidden="true" />
                <span>Take Photo (Camera)</span>
              </>
            )}
          </button>
        </div>

        {/* Inline Live Camera Viewfinder for Vision AI */}
        {visionCameraOpen && (
          <div
            ref={visionCameraPaneRef}
            className="scroll-mt-24 space-y-3 rounded-2xl border border-slate-200/75 bg-slate-900 p-3 dark:border-white/[0.09] dark:bg-[#111114]"
          >
            <div className="relative aspect-[4/3] w-full overflow-hidden rounded-xl bg-black">
              <video
                ref={visionVideoRef}
                autoPlay
                playsInline
                muted
                className={`h-full w-full object-cover ${
                  visionCameraState === 'active' ? 'opacity-100' : 'opacity-0'
                }`}
              />

              {/* Live Privacy Header Mask Guide */}
              {visionCameraState === 'active' && visionMaskPercent > 0 && (
                <div
                  style={{ height: `${visionMaskPercent}%` }}
                  className="pointer-events-none absolute inset-x-0 top-0 flex items-center justify-center border-b-2 border-dashed border-[#F59E0B] bg-slate-950/70 px-3 text-center text-[11px] font-bold tracking-wide text-amber-300"
                >
                  PRIVACY MASK ZONE (ALIGN NAME / LRN HERE)
                </div>
              )}

              {visionCameraState === 'starting' && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-xs text-slate-300">
                  <Loader2 className="h-5 w-5 animate-spin text-[#38BDF8]" aria-hidden="true" />
                  <span>Starting camera...</span>
                </div>
              )}

              {visionCameraState === 'error' && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-5 text-center text-xs text-red-300">
                  <AlertCircle className="h-6 w-6 text-red-400" aria-hidden="true" />
                  <span>{visionCameraError ?? 'Unable to open camera.'}</span>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={onCloseVisionCamera}
                className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-4 py-2 text-xs font-semibold text-white hover:bg-white/20"
              >
                <X className="h-4 w-4" aria-hidden="true" />
                <span>Cancel</span>
              </button>
              <button
                type="button"
                disabled={visionCameraState !== 'active'}
                onClick={onCaptureVisionFrame}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#0038A8] px-5 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#0F2B5B] disabled:cursor-not-allowed disabled:opacity-50 dark:bg-[#009BDE] dark:hover:bg-[#0284C7]"
              >
                <Camera className="h-4 w-4" aria-hidden="true" />
                <span>Snap Photo</span>
              </button>
            </div>
          </div>
        )}

        {/* Privacy Header Mask Slider (per photo) */}
        <div className={`${INNER_WELL_CLASS} space-y-2.5 p-4`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label
              htmlFor="vision-mask-slider"
              className="text-xs font-semibold text-slate-700 dark:text-zinc-200"
            >
              Privacy Header Mask Height
              {activeVisionPhoto && visionPhotos.length > 1
                ? ` — Photo #${safeVisionIndex + 1} of ${visionPhotos.length}`
                : ' (covers Name & LRN at top of page)'}
            </label>
            <div className="flex items-center gap-2">
              {visionPhotos.length > 1 && (
                <button
                  type="button"
                  onClick={onApplyMaskToAllPhotos}
                  className="rounded-lg border border-slate-200/80 bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[#0038A8] transition-colors hover:bg-blue-50 dark:border-white/[0.08] dark:bg-[#18181B] dark:text-[#38BDF8] dark:hover:bg-[#38BDF8]/10"
                >
                  Apply to all
                </button>
              )}
              <span className="rounded-lg bg-white px-2 py-0.5 text-xs font-bold tabular-nums text-[#0038A8] ring-1 ring-slate-200/70 dark:bg-[#18181B] dark:text-[#38BDF8] dark:ring-white/[0.08]">
                {activeVisionMaskPercent}%
              </span>
            </div>
          </div>
          <input
            id="vision-mask-slider"
            type="range"
            min={0}
            max={30}
            step={2}
            value={activeVisionMaskPercent}
            onChange={(e) => onSetActiveVisionMask(Number(e.target.value))}
            className="w-full accent-[#0038A8] dark:accent-[#38BDF8]"
          />
          <p className="text-[11px] text-slate-500 dark:text-zinc-400">
            Recommended 12%–18%.
            {visionPhotos.length > 1
              ? ' Select any photo below to customize its mask height individually.'
              : ' Preview below shows the exact header-masked image that will be sent to Vision AI.'}
          </p>
        </div>

        {/* Preview & Per-Photo Selector */}
        {visionPhotos.length > 0 && activeVisionPhoto && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-slate-700 dark:text-zinc-200">
                {visionPhotos.length} photo{visionPhotos.length === 1 ? '' : 's'} ready ·{' '}
                <span className="text-slate-500 dark:text-zinc-400">
                  #{safeVisionIndex + 1}: {activeVisionPhoto.name}
                </span>
              </span>
              <div className="flex items-center gap-3">
                {visionPhotos.length > 1 && (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={safeVisionIndex === 0}
                      onClick={() => onSelectVisionIndex((i) => Math.max(0, i - 1))}
                      className="rounded-lg border border-slate-200/80 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 dark:border-white/[0.08] dark:bg-[#18181B] dark:text-zinc-200"
                    >
                      ← Prev
                    </button>
                    <button
                      type="button"
                      disabled={safeVisionIndex >= visionPhotos.length - 1}
                      onClick={() =>
                        onSelectVisionIndex((i) => Math.min(visionPhotos.length - 1, i + 1))
                      }
                      className="rounded-lg border border-slate-200/80 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 dark:border-white/[0.08] dark:bg-[#18181B] dark:text-zinc-200"
                    >
                      Next →
                    </button>
                  </div>
                )}
                <button
                  type="button"
                  onClick={onClearAllPhotos}
                  className="font-semibold text-[#CE1126] hover:underline dark:text-[#F87171]"
                >
                  Clear All
                </button>
              </div>
            </div>

            <div className="overflow-hidden rounded-xl border border-slate-200/70 bg-slate-100 dark:border-white/[0.08] dark:bg-[#111114]">
              <img
                src={visionMaskedPreviewUrl || activeVisionPhoto.dataUrl}
                alt={`Header-masked preview of photo #${safeVisionIndex + 1} before Vision AI upload`}
                className="max-h-80 w-full object-contain"
              />
            </div>

            {visionPhotos.length > 1 && (
              <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
                {visionPhotos.map((photo, idx) => {
                  const isSelected = idx === safeVisionIndex;
                  return (
                    <div
                      key={`${photo.name}-${idx}`}
                      className={`relative shrink-0 overflow-hidden rounded-lg border-2 transition ${
                        isSelected
                          ? 'border-[#0038A8] ring-2 ring-[#0038A8]/25 dark:border-[#38BDF8] dark:ring-[#38BDF8]/30'
                          : 'border-slate-200/80 opacity-80 hover:opacity-100 dark:border-white/[0.1]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => onSelectVisionIndex(idx)}
                        className="block h-16 w-16 bg-slate-200 dark:bg-[#111114]"
                        aria-label={`Select photo ${idx + 1}: ${photo.name}`}
                      >
                        <img
                          src={photo.dataUrl}
                          alt={photo.name}
                          className="h-full w-full object-cover"
                        />
                      </button>
                      <span className="pointer-events-none absolute top-0.5 left-0.5 rounded bg-slate-950/75 px-1 text-[10px] font-bold text-white tabular-nums">
                        #{idx + 1}
                      </span>
                      <span className="pointer-events-none absolute bottom-0.5 left-0.5 rounded bg-amber-500/90 px-1 text-[10px] font-bold text-slate-950 tabular-nums">
                        {photo.maskPercent}%
                      </span>
                      <button
                        type="button"
                        onClick={() => onRemoveVisionPhoto(idx)}
                        aria-label={`Remove photo ${idx + 1}`}
                        className="absolute top-0.5 right-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-slate-950/80 text-[10px] font-bold text-white hover:bg-[#CE1126]"
                      >
                        ×
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </section>

      {/* Right: Scan Trigger & Options */}
      <div className="min-w-0 space-y-5 lg:col-span-5">
        <section className={`${CARD_SURFACE_CLASS} space-y-4 p-5`}>
          <div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-[#F4F4F5]">
              Run Vision AI Transcription
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-[#A1A1AA]">
              Selected key: <strong>{selectedAnswerKey.title}</strong> (
              {selectedAnswerKey.items.length} items). Correct answers stay local and are never sent
              to AI.
            </p>
          </div>

          {visionPhotos.length <= 1 && (
            <div>
              <label
                htmlFor="vision-student-select"
                className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-zinc-300"
              >
                Assign Student (Optional)
              </label>
              <select
                id="vision-student-select"
                value={visionStudentId}
                onChange={(e) => onSelectVisionStudentId(e.target.value)}
                className={INPUT_CLASS}
              >
                <option value="">Assign later in Review &amp; Sync...</option>
                {classStudents.map((student) => (
                  <option key={student.id} value={student.id}>
                    {formatStudentLabel(student)}
                  </option>
                ))}
              </select>
            </div>
          )}

          <button
            type="button"
            disabled={visionScanning || visionPhotos.length === 0}
            onClick={onRunVisionScan}
            className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#0038A8] px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#0F2B5B] disabled:cursor-not-allowed disabled:opacity-50 dark:bg-[#009BDE] dark:hover:bg-[#0284C7]"
          >
            {visionScanning ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                <span className="tabular-nums">
                  Scanning {visionProgress?.done ?? 0} of {visionProgress?.total ?? 0}...
                </span>
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                <span>
                  Scan {visionPhotos.length > 0 ? `${visionPhotos.length} ` : ''}Paper
                  {visionPhotos.length === 1 ? '' : 's'} with Vision AI
                </span>
              </>
            )}
          </button>

          {queueTotal > 0 && (
            <button
              type="button"
              onClick={onOpenReview}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-slate-200/80 bg-white px-4 py-2.5 text-sm font-semibold text-[#0038A8] hover:bg-[#EFF6FF] dark:border-white/[0.08] dark:bg-[#111114] dark:text-[#38BDF8] dark:hover:bg-white/[0.06]"
            >
              <ClipboardCheck className="h-4 w-4" aria-hidden="true" />
              <span>Review &amp; Sync ({queueTotal})</span>
            </button>
          )}
        </section>
      </div>
    </div>
  );
}
