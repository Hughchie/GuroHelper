import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Camera,
  CameraOff,
  Check,
  CheckCircle2,
  ClipboardCheck,
  FileCheck2,
  Filter,
  Flag,
  Layers,
  Loader2,
  Maximize2,
  PenLine,
  Plus,
  RefreshCw,
  RotateCcw,
  ScanLine,
  Shield,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { db } from '../db/database';
import {
  AI_PROVIDER_PRESETS,
  getAiDisabledReason,
  isAiReady,
  maskImageHeaderDataUrl,
  scanHandwrittenPaperWithVisionAi,
} from '../lib/ai';
import {
  createAssessment,
  enqueueScanItem,
  softDeleteScanItem,
  syncGmrcDomainScanItemToClassRecord,
  syncScanItemToClassRecord,
  updateScanItem,
  updateSettings,
} from '../db/repositories';
import {
  INVALID_OMR_ANSWER,
  OMR_PAGE_HEIGHT_MM,
  OMR_PAGE_WIDTH_MM,
  buildEmptyManualAnswers,
  computeItemRowCropRect,
  computeOmrLayout,
  getQuestionOptions,
  gradeScannedAnswers,
  parseManualAnswerString,
  scanImageSourceToOmr,
} from '../lib/omr';
import { EmptyState } from '../components/EmptyState';
import { GuideToggleButton, PageGuide } from '../components/PageGuide';
import { useAutoScrollIntoView } from '../lib/hooks/useAutoScrollIntoView';
import type {
  AnswerKey,
  AnswerKeyItem,
  Assessment,
  ClassSection,
  GradingCategory,
  GradingProfile,
  OmrDetectedQuad,
  Quarter,
  ScanItemStatus,
  ScanQueueItem,
  ScannedAnswerDetail,
  Student,
  Submission,
} from '../types/models';

type SmartScanTab = 'capture' | 'vision' | 'manual' | 'review';

function scrollToElement(el: HTMLElement | null) {
  if (!el) return;
  requestAnimationFrame(() => {
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  });
}

interface ToastMessage {
  id: number;
  tone: 'success' | 'warning' | 'error';
  text: string;
}

const QUARTERS: Quarter[] = [1, 2, 3];

const CARD_SURFACE_CLASS =
  'rounded-2xl border border-slate-200/65 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04),0_6px_20px_-6px_rgba(15,23,42,0.05)] dark:border-white/[0.07] dark:bg-[#18181B]/95 dark:shadow-[0_1px_2px_rgba(0,0,0,0.45),0_10px_28px_-10px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.04)]';

const INNER_WELL_CLASS =
  'rounded-xl border border-slate-200/60 bg-slate-50/75 dark:border-white/[0.06] dark:bg-[#111114]/90';

const INPUT_CLASS =
  'min-h-[44px] w-full min-w-0 max-w-full rounded-xl border border-slate-300/80 bg-white px-3.5 py-2 text-sm text-slate-900 transition-colors focus:border-[#0038A8] focus:outline-none focus:ring-2 focus:ring-[#0038A8]/20 dark:border-white/[0.09] dark:bg-[#111114] dark:text-[#F4F4F5] dark:placeholder:text-zinc-500 dark:focus:border-[#38BDF8]/60 dark:focus:ring-[#38BDF8]/20';

function sortStudentsAlphabetically(list: Student[]): Student[] {
  return [...list].sort((a, b) => {
    const lastCmp = a.lastName.localeCompare(b.lastName, undefined, {
      sensitivity: 'base',
    });
    if (lastCmp !== 0) return lastCmp;
    return a.firstName.localeCompare(b.firstName, undefined, {
      sensitivity: 'base',
    });
  });
}

function formatStudentLabel(student: Student): string {
  const mi = student.middleInitial.trim()
    ? ` ${student.middleInitial.trim().replace(/\.$/, '')}.`
    : '';
  const num = String(student.studentNumber).padStart(2, '0');
  return `${student.lastName}, ${student.firstName}${mi} (#${num})`;
}

function getTodayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

function getStatusBadgeMeta(status: ScanItemStatus): {
  label: string;
  className: string;
} {
  switch (status) {
    case 'synced':
      return {
        label: 'Synced',
        className:
          'bg-[#EFF6FF] text-[#0038A8] border border-blue-200/70 dark:bg-[#38BDF8]/15 dark:text-[#38BDF8] dark:border-[#38BDF8]/25',
      };
    case 'graded':
      return {
        label: 'Ready',
        className:
          'bg-emerald-50 text-[#15803D] border border-emerald-200/70 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/25',
      };
    case 'needs_review':
      return {
        label: 'Needs Review',
        className:
          'bg-amber-50 text-[#D97706] border border-amber-200/80 dark:bg-amber-500/15 dark:text-[#F59E0B] dark:border-amber-500/25',
      };
    default:
      return {
        label: 'Pending',
        className:
          'bg-slate-100 text-slate-700 border border-slate-200/70 dark:bg-white/[0.06] dark:text-zinc-300 dark:border-white/[0.08]',
      };
  }
}

function formatQuestionTypeLabel(type: AnswerKeyItem['type']): string {
  switch (type) {
    case 'mcq4':
      return 'MCQ (A-D)';
    case 'mcq5':
      return 'MCQ (A-E)';
    case 'tf':
      return 'True / False';
    case 'short':
      return 'Short Answer';
  }
}

function isUnresolvedMarkError(detail: ScannedAnswerDetail): boolean {
  return (
    detail.flagged &&
    (detail.flagReason === 'multi_shaded' || detail.flagReason === 'crossed_out')
  );
}

function hasUnresolvedMarkErrors(item: ScanQueueItem): boolean {
  return item.answers.some(isUnresolvedMarkError);
}

function describeDetectedMark(detail: ScannedAnswerDetail, itemType: AnswerKeyItem['type']): string {
  if (itemType === 'short') {
    return detail.selectedAnswer ? `Entered: ${detail.selectedAnswer}` : 'Write-in review';
  }
  if (detail.flagReason === 'multi_shaded' || detail.detectedAnswer === 'MULTI') {
    const letters = detail.shadedAnswers ?? [];
    return letters.length > 0
      ? `${letters.length} shaded (${letters.join(', ')})`
      : 'Multiple bubbles shaded';
  }
  if (detail.flagReason === 'crossed_out' || detail.detectedAnswer === 'CROSSED_OUT') {
    const crossed = detail.crossedOutAnswers?.join(', ') || 'mark';
    return detail.suggestedAnswer
      ? `Crossed out ${crossed} → ${detail.suggestedAnswer}?`
      : `Crossed out ${crossed} (no clean mark)`;
  }
  if (detail.selectedAnswer === INVALID_OMR_ANSWER && !detail.flagged) {
    return 'Marked Invalid (0 pts)';
  }
  if (detail.detectedAnswer === null) {
    return 'Blank (no mark)';
  }
  const pct = Math.round(detail.confidence * 100);
  if (detail.flagged) {
    return `Faint (${detail.detectedAnswer} · ${pct}%)`;
  }
  return `${detail.detectedAnswer} · ${pct}%`;
}

interface FlaggedRowCropProps {
  imageDataUrl: string;
  answerKey: AnswerKey;
  itemNumber: number;
  detectedQuad?: OmrDetectedQuad;
  onZoom: () => void;
}

function FlaggedRowCrop({
  imageDataUrl,
  answerKey,
  itemNumber,
  detectedQuad,
  onZoom,
}: FlaggedRowCropProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoaded(false);

    const layout = computeOmrLayout(answerKey);
    const itemLayout = layout.items.find((i) => i.itemNumber === itemNumber);
    if (!itemLayout) return;

    const img = new Image();
    img.onload = () => {
      if (cancelled) return;
      const canvas = canvasRef.current;
      if (!canvas) return;

      const w = img.naturalWidth || img.width;
      const h = img.naturalHeight || img.height;
      const quad: OmrDetectedQuad = detectedQuad ?? {
        tl: { x: (15 / OMR_PAGE_WIDTH_MM) * w, y: (15 / OMR_PAGE_HEIGHT_MM) * h },
        tr: { x: (195 / OMR_PAGE_WIDTH_MM) * w, y: (15 / OMR_PAGE_HEIGHT_MM) * h },
        bl: { x: (15 / OMR_PAGE_WIDTH_MM) * w, y: (282 / OMR_PAGE_HEIGHT_MM) * h },
        br: { x: (195 / OMR_PAGE_WIDTH_MM) * w, y: (282 / OMR_PAGE_HEIGHT_MM) * h },
        width: w,
        height: h,
      };

      const rect = computeItemRowCropRect(itemLayout, quad, w, h);
      const targetW = Math.min(360, Math.max(200, Math.round(rect.sw * 1.8)));
      const targetH = Math.max(40, Math.round((targetW * rect.sh) / rect.sw));

      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.drawImage(img, rect.sx, rect.sy, rect.sw, rect.sh, 0, 0, targetW, targetH);
      setLoaded(true);
    };
    img.src = imageDataUrl;

    return () => {
      cancelled = true;
    };
  }, [imageDataUrl, answerKey, itemNumber, detectedQuad]);

  return (
    <button
      type="button"
      onClick={onZoom}
      title="Click to open full scanned sheet"
      className="group mt-2.5 flex w-full flex-col items-start gap-1.5 rounded-xl border border-slate-200/75 bg-white p-2 text-left transition-colors hover:border-[#0038A8]/40 dark:border-white/[0.08] dark:bg-[#18181B] dark:hover:border-[#38BDF8]/40"
    >
      <div className="flex w-full items-center justify-between text-[11px] font-medium text-slate-500 dark:text-zinc-400">
        <span>Scanned bubble row #{itemNumber}</span>
        <span className="inline-flex items-center gap-1 text-[#0038A8] group-hover:underline dark:text-[#38BDF8]">
          <Maximize2 className="h-3 w-3" aria-hidden="true" />
          Zoom sheet
        </span>
      </div>
      <div className="w-full overflow-hidden rounded-lg border border-slate-200/60 bg-white dark:border-white/[0.06]">
        <canvas
          ref={canvasRef}
          className={`block max-h-16 w-auto max-w-full object-contain ${
            loaded ? 'opacity-100' : 'opacity-40'
          }`}
        />
      </div>
    </button>
  );
}

interface QuickCreateAssessmentModalProps {
  categories: GradingCategory[];
  defaultTitle: string;
  defaultPoints: number;
  quarter: Quarter;
  onCreate: (payload: {
    categoryId: string;
    title: string;
    date: string;
    totalPoints: number;
  }) => Promise<void>;
  onClose: () => void;
}

function QuickCreateAssessmentModal({
  categories,
  defaultTitle,
  defaultPoints,
  quarter,
  onCreate,
  onClose,
}: QuickCreateAssessmentModalProps) {
  const [categoryId, setCategoryId] = useState(categories[0]?.id ?? '');
  const [title, setTitle] = useState(defaultTitle);
  const [date, setDate] = useState(getTodayIsoDate());
  const [totalPoints, setTotalPoints] = useState(String(defaultPoints > 0 ? defaultPoints : 20));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errorNonce, setErrorNonce] = useState(0);
  const modalErrorRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (error) {
      scrollToElement(modalErrorRef.current);
    }
  }, [error, errorNonce]);

  const setValidationError = (msg: string) => {
    setError(msg);
    setErrorNonce((n) => n + 1);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const trimmed = title.trim();
    const pts = Number(totalPoints);

    if (!categoryId) {
      setValidationError('Select a grading component first.');
      return;
    }
    if (!trimmed) {
      setValidationError('Enter an assessment title.');
      return;
    }
    if (!Number.isFinite(pts) || pts <= 0) {
      setValidationError('Total points must be greater than 0.');
      return;
    }

    setSaving(true);
    try {
      await onCreate({
        categoryId,
        title: trimmed,
        date: date || getTodayIsoDate(),
        totalPoints: pts,
      });
    } catch (err) {
      setValidationError(err instanceof Error ? err.message : 'Unable to create assessment.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[2px] dark:bg-black/75"
      role="dialog"
      aria-modal="true"
      aria-labelledby="quick-assessment-title"
    >
      <div className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-200/75 bg-white shadow-2xl dark:border-white/[0.08] dark:bg-[#18181B]">
        <div className="flex items-center justify-between border-b border-slate-200/60 bg-[#0F2B5B] px-5 py-4 text-white dark:border-white/[0.07]">
          <div>
            <h2 id="quick-assessment-title" className="text-base font-semibold">
              Create Term {quarter} Assessment
            </h2>
            <p className="text-xs text-blue-100">
              Adds directly to your Class Record for syncing scanned scores.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-blue-100 transition-colors hover:bg-white/10 hover:text-white"
            aria-label="Close create assessment dialog"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          {error && (
            <div
              ref={modalErrorRef}
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-[#CE1126]/30 bg-red-50 p-3 text-xs font-medium text-[#CE1126] dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div>
            <label
              htmlFor="quick-assess-category"
              className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-zinc-200"
            >
              Grading Component
            </label>
            <select
              id="quick-assess-category"
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              className={INPUT_CLASS}
            >
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.code} — {cat.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="quick-assess-title"
              className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-zinc-200"
            >
              Assessment Title
            </label>
            <input
              id="quick-assess-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., WW #1: Term Quiz"
              autoFocus
              className={INPUT_CLASS}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="quick-assess-date"
                className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-zinc-200"
              >
                Date
              </label>
              <input
                id="quick-assess-date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label
                htmlFor="quick-assess-points"
                className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-zinc-200"
              >
                Total Points (HPS)
              </label>
              <input
                id="quick-assess-points"
                type="number"
                min={1}
                step="any"
                value={totalPoints}
                onChange={(e) => setTotalPoints(e.target.value)}
                className={`${INPUT_CLASS} tabular-nums`}
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2.5 border-t border-slate-200/60 pt-4 dark:border-white/[0.06]">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] rounded-xl border border-slate-200/80 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-white/[0.08] dark:bg-white/[0.04] dark:text-zinc-200 dark:hover:bg-white/[0.08]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving || categories.length === 0}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#0038A8] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#0F2B5B] disabled:opacity-60 dark:bg-[#009BDE] dark:hover:bg-[#0284C7]"
            >
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              Create &amp; Select
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function SmartScanPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();

  const routeState = (location.state as {
    answerKeyId?: string;
    classId?: string;
    quarter?: Quarter;
    tab?: SmartScanTab;
  } | null) ?? null;
  const requestedKeyId = searchParams.get('keyId') ?? routeState?.answerKeyId ?? null;
  const requestedTabParam = searchParams.get('tab') ?? routeState?.tab ?? null;
  const resolvedRequestedTab: SmartScanTab | null =
    requestedTabParam === 'capture' ||
    requestedTabParam === 'vision' ||
    requestedTabParam === 'manual' ||
    requestedTabParam === 'review'
      ? requestedTabParam
      : null;
  const appliedRouteKeyRef = useRef<string | null>(null);
  const appliedRouteTabRef = useRef<string | null>(null);

  // Live DB queries
  const settings = useLiveQuery(() => db.appSettings.get('singleton'), []);
  const classes = useLiveQuery<ClassSection[]>(
    () => db.classes.filter((c) => c.deletedAt === null).toArray(),
    [],
  );
  const gradingProfiles = useLiveQuery<GradingProfile[]>(
    () => db.gradingProfiles.filter((g) => g.deletedAt === null).toArray(),
    [],
  );
  const allAnswerKeys = useLiveQuery<AnswerKey[]>(
    () => db.answerKeys.filter((k) => k.deletedAt === null).toArray(),
    [],
  );

  const activeClasses = classes ?? [];
  const activeClass: ClassSection | null = useMemo(() => {
    if (activeClasses.length === 0) return null;
    if (settings?.activeClassId) {
      const found = activeClasses.find((c) => c.id === settings.activeClassId);
      if (found) return found;
    }
    return activeClasses[0];
  }, [activeClasses, settings?.activeClassId]);

  const activeQuarter: Quarter = settings?.activeQuarter ?? 1;

  const classStudentsRaw = useLiveQuery<Student[]>(
    () =>
      activeClass
        ? db.students
            .where('classId')
            .equals(activeClass.id)
            .filter((s) => s.deletedAt === null)
            .toArray()
        : Promise.resolve([]),
    [activeClass?.id],
  );

  const quarterAssessmentsRaw = useLiveQuery<Assessment[]>(
    () =>
      activeClass
        ? db.assessments
            .where('[classId+quarter]')
            .equals([activeClass.id, activeQuarter])
            .filter((a) => a.deletedAt === null)
            .toArray()
        : Promise.resolve([]),
    [activeClass?.id, activeQuarter],
  );

  const classScanQueueRaw = useLiveQuery<ScanQueueItem[]>(
    () =>
      activeClass
        ? db.scanQueue
            .where('classId')
            .equals(activeClass.id)
            .filter((item) => item.deletedAt === null)
            .toArray()
        : Promise.resolve([]),
    [activeClass?.id],
  );

  const classStudents = useMemo(
    () => sortStudentsAlphabetically(classStudentsRaw ?? []),
    [classStudentsRaw],
  );

  const quarterAssessments = useMemo(
    () => [...(quarterAssessmentsRaw ?? [])].sort((a, b) => a.orderIndex - b.orderIndex),
    [quarterAssessmentsRaw],
  );

  const classQueueItems = useMemo(
    () =>
      [...(classScanQueueRaw ?? [])].sort((a, b) =>
        b.createdAt.localeCompare(a.createdAt),
      ),
    [classScanQueueRaw],
  );

  const answerKeyMap = useMemo(() => {
    const map = new Map<string, AnswerKey>();
    for (const key of allAnswerKeys ?? []) {
      map.set(key.id, key);
    }
    return map;
  }, [allAnswerKeys]);

  const classQuarterAnswerKeys = useMemo(() => {
    if (!activeClass) return [];
    return (allAnswerKeys ?? [])
      .filter((k) => k.classId === activeClass.id && k.quarter === activeQuarter)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }, [allAnswerKeys, activeClass, activeQuarter]);

  const otherQuarterKeyCount = useMemo(() => {
    if (!activeClass) return 0;
    return (allAnswerKeys ?? []).filter(
      (k) => k.classId === activeClass.id && k.quarter !== activeQuarter,
    ).length;
  }, [allAnswerKeys, activeClass, activeQuarter]);

  const activeGradingProfile = useMemo(() => {
    if (!activeClass || !gradingProfiles) return null;
    return gradingProfiles.find((g) => g.id === activeClass.gradingProfileId) ?? gradingProfiles[0] ?? null;
  }, [activeClass, gradingProfiles]);

  // Local UI state
  const [activeTab, setActiveTab] = useState<SmartScanTab>(resolvedRequestedTab ?? 'capture');
  const [selectedAnswerKeyId, setSelectedAnswerKeyId] = useState<string>('');
  const [targetAssessmentId, setTargetAssessmentId] = useState<string>('');
  const [selectedQueueItemId, setSelectedQueueItemId] = useState<string | null>(null);
  const [flaggedOnly, setFlaggedOnly] = useState(false);
  const [showCreateAssessment, setShowCreateAssessment] = useState(false);
  const [showZoomPhoto, setShowZoomPhoto] = useState(false);

  // Vision AI state
  const visionErrorRef = useRef<HTMLDivElement | null>(null);
  const [visionPhotos, setVisionPhotos] = useState<
    Array<{ name: string; dataUrl: string; maskPercent: number }>
  >([]);
  const [visionActiveIndex, setVisionActiveIndex] = useState<number>(0);
  const [visionMaskPercent, setVisionMaskPercent] = useState<number>(14);
  const [visionMaskedPreviewUrl, setVisionMaskedPreviewUrl] = useState<string>('');
  const [visionStudentId, setVisionStudentId] = useState<string>('');
  const [visionScanning, setVisionScanning] = useState(false);
  const [visionProgress, setVisionProgress] = useState<{ done: number; total: number } | null>(null);
  const [visionError, setVisionError] = useState<string | null>(null);
  const visionVideoRef = useRef<HTMLVideoElement | null>(null);
  const visionStreamRef = useRef<MediaStream | null>(null);
  const [visionCameraOpen, setVisionCameraOpen] = useState(false);
  const [visionCameraState, setVisionCameraState] = useState<'idle' | 'starting' | 'active' | 'error'>('idle');
  const [visionCameraError, setVisionCameraError] = useState<string | null>(null);
  const visionCameraPaneRef = useAutoScrollIntoView<HTMLDivElement>(visionCameraOpen, {
    autoFocus: false,
    block: 'nearest',
  });
  const paperInspectorRef = useRef<HTMLElement | null>(null);

  const stopVisionCameraStream = useCallback(() => {
    if (visionStreamRef.current) {
      visionStreamRef.current.getTracks().forEach((track) => track.stop());
      visionStreamRef.current = null;
    }
    if (visionVideoRef.current) {
      visionVideoRef.current.srcObject = null;
    }
  }, []);

  const startVisionCamera = useCallback(async () => {
    stopVisionCameraStream();
    if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
      setVisionCameraState('error');
      setVisionCameraError(
        'Live camera is unavailable in this browser context. Please use Upload Paper Photos instead.',
      );
      return;
    }

    setVisionCameraState('starting');
    setVisionCameraError(null);

    try {
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment' },
        });
      } catch (err) {
        if (err instanceof DOMException && err.name === 'OverconstrainedError') {
          stream = await navigator.mediaDevices.getUserMedia({ video: true });
        } else {
          throw err;
        }
      }

      visionStreamRef.current = stream;
      if (visionVideoRef.current) {
        visionVideoRef.current.srcObject = stream;
        await visionVideoRef.current.play().catch(() => undefined);
      }
      setVisionCameraState('active');
    } catch (err) {
      stopVisionCameraStream();
      setVisionCameraState('error');
      if (err instanceof DOMException && err.name === 'NotAllowedError') {
        setVisionCameraError(
          'Camera permission was denied. Allow camera access in your browser or use Upload Paper Photos.',
        );
      } else if (err instanceof DOMException && err.name === 'NotFoundError') {
        setVisionCameraError(
          'No camera was detected on this device. Please use Upload Paper Photos instead.',
        );
      } else {
        setVisionCameraError(
          err instanceof Error
            ? err.message
            : 'Unable to start camera. Please use Upload Paper Photos instead.',
        );
      }
    }
  }, [stopVisionCameraStream]);

  const handleCaptureVisionFrame = () => {
    const video = visionVideoRef.current;
    if (!video || visionCameraState !== 'active') return;
    const width = video.videoWidth || 1280;
    const height = video.videoHeight || 720;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, width, height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    setVisionError(null);
    setVisionPhotos((prev) => {
      const next = [...prev, { name: `camera-${stamp}.jpg`, dataUrl, maskPercent: visionMaskPercent }];
      setVisionActiveIndex(next.length - 1);
      return next;
    });
    setVisionCameraOpen(false);
    showToast('Photo captured! Review the masked preview, then click Scan with Vision AI.', 'success');
  };

  const aiVisionReady =
    isAiReady(settings?.ai) && Boolean(settings?.ai?.visionScanEnabled);
  const aiVisionDisabledReason = !isAiReady(settings?.ai)
    ? getAiDisabledReason(settings?.ai)
    : !settings?.ai?.visionScanEnabled
      ? 'Vision AI Paper Scanner is disabled in Grading & Settings > Optional AI.'
      : null;

  const safeVisionIndex =
    visionPhotos.length === 0 ? 0 : Math.min(visionActiveIndex, visionPhotos.length - 1);
  const activeVisionPhoto = visionPhotos[safeVisionIndex] ?? null;
  const activeVisionMaskPercent = activeVisionPhoto?.maskPercent ?? visionMaskPercent;

  useEffect(() => {
    let cancelled = false;
    if (!activeVisionPhoto) {
      setVisionMaskedPreviewUrl('');
      return;
    }
    void maskImageHeaderDataUrl(activeVisionPhoto.dataUrl, activeVisionPhoto.maskPercent)
      .then((masked) => {
        if (!cancelled) setVisionMaskedPreviewUrl(masked);
      })
      .catch(() => {
        if (!cancelled) setVisionMaskedPreviewUrl(activeVisionPhoto.dataUrl);
      });
    return () => {
      cancelled = true;
    };
  }, [activeVisionPhoto]);

  const handleSetActiveVisionMask = (nextPercent: number) => {
    setVisionMaskPercent(nextPercent);
    setVisionPhotos((prev) => {
      if (prev.length === 0) return prev;
      const idx = Math.min(visionActiveIndex, prev.length - 1);
      return prev.map((photo, i) => (i === idx ? { ...photo, maskPercent: nextPercent } : photo));
    });
  };

  const handleApplyMaskToAllPhotos = () => {
    setVisionPhotos((prev) => prev.map((photo) => ({ ...photo, maskPercent: activeVisionMaskPercent })));
    showToast(`Applied ${activeVisionMaskPercent}% privacy header mask to all ${visionPhotos.length} photos.`, 'success');
  };

  const handleRemoveVisionPhoto = (indexToRemove: number) => {
    setVisionPhotos((prev) => {
      const next = prev.filter((_, i) => i !== indexToRemove);
      setVisionActiveIndex((curr) => {
        if (next.length === 0) return 0;
        if (curr >= next.length) return next.length - 1;
        if (indexToRemove < curr) return curr - 1;
        return curr;
      });
      return next;
    });
  };

  const handleVisionFilesSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList);
    e.target.value = '';
    setVisionError(null);

    const loaded: Array<{ name: string; dataUrl: string; maskPercent: number }> = [];
    for (const file of files) {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
        reader.onerror = () => reject(new Error(`Unable to read "${file.name}".`));
        reader.readAsDataURL(file);
      }).catch(() => '');
      if (dataUrl) {
        loaded.push({ name: file.name, dataUrl, maskPercent: visionMaskPercent });
      }
    }

    if (loaded.length === 0) {
      setVisionError('Could not read the selected image file(s).');
      scrollToElement(visionErrorRef.current);
      return;
    }

    setVisionPhotos((prev) => [...prev, ...loaded]);
  };

  const handleRunVisionScan = async () => {
    setVisionError(null);
    if (!selectedAnswerKey) {
      setVisionError('Please select a Master Answer Key first.');
      scrollToElement(visionErrorRef.current);
      return;
    }
    if (!settings?.ai || !aiVisionReady) {
      setVisionError(
        aiVisionDisabledReason ?? 'Enable Optional BYOK AI in Settings before running Vision AI.',
      );
      scrollToElement(visionErrorRef.current);
      return;
    }
    if (visionPhotos.length === 0) {
      setVisionError('Please upload or capture at least one handwritten/regular paper photo first.');
      scrollToElement(visionErrorRef.current);
      return;
    }

    setVisionScanning(true);
    setVisionProgress({ done: 0, total: visionPhotos.length });

    let queued = 0;
    let flaggedPapers = 0;
    let lastError: string | null = null;
    let firstNewId: string | null = null;

    try {
      for (let i = 0; i < visionPhotos.length; i++) {
        try {
          const result = await scanHandwrittenPaperWithVisionAi({
            imageDataUrl: visionPhotos[i].dataUrl,
            answerKey: selectedAnswerKey,
            aiSettings: settings.ai,
            maskTopPercent: visionPhotos[i].maskPercent,
          });

          const autoMatchedStudent =
            result.detectedStudentNumber !== null
              ? classStudents.find((s) => s.studentNumber === result.detectedStudentNumber)
              : undefined;
          const resolvedStudentId =
            visionPhotos.length === 1 && visionStudentId
              ? visionStudentId
              : autoMatchedStudent?.id ?? null;

          const created = await enqueueScanItem({
            classId: selectedAnswerKey.classId,
            answerKeyId: selectedAnswerKey.id,
            assessmentId: targetAssessmentId || selectedAnswerKey.assessmentId || null,
            studentId: resolvedStudentId,
            detectedStudentNumber: result.detectedStudentNumber,
            entryMode: 'vision_ai',
            aiNotes: result.notes,
            imageDataUrl: result.maskedImageDataUrl,
            answers: result.answers,
            totalScore: result.totalScore,
            maxScore: result.maxScore,
            flaggedCount: result.flaggedCount,
          });

          if (!firstNewId) firstNewId = created.id;
          queued += 1;
          if (result.flaggedCount > 0) flaggedPapers += 1;
        } catch (err) {
          lastError =
            err instanceof Error ? err.message : `Failed scanning ${visionPhotos[i].name}.`;
        }
        setVisionProgress({ done: i + 1, total: visionPhotos.length });
      }

      if (firstNewId) {
        setSelectedQueueItemId(firstNewId);
      }

      if (queued > 0) {
        setVisionPhotos([]);
        setVisionActiveIndex(0);
        setVisionStudentId('');
        showToast(
          `Vision AI queued ${queued} paper(s)${
            flaggedPapers > 0 ? ` · ${flaggedPapers} flagged for review` : ' · Ready to sync'
          }`,
          flaggedPapers > 0 ? 'warning' : 'success',
        );
      }

      if (lastError) {
        setVisionError(
          queued > 0
            ? `Queued ${queued} paper(s), but 1 or more failed: ${lastError}`
            : lastError,
        );
        scrollToElement(visionErrorRef.current);
      }
    } finally {
      setVisionScanning(false);
      setVisionProgress(null);
    }
  };

  // Manual entry state
  const [manualStudentId, setManualStudentId] = useState<string>('');
  const [manualQuickText, setManualQuickText] = useState<string>('');
  const [manualAnswers, setManualAnswers] = useState<ScannedAnswerDetail[]>([]);
  const [manualError, setManualError] = useState<string | null>(null);
  const [manualErrorNonce, setManualErrorNonce] = useState(0);
  const [manualSaving, setManualSaving] = useState<'sync' | 'next' | 'queue' | null>(null);

  // Capture state
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [cameraEnabled, setCameraEnabled] = useState(false);
  const [cameraState, setCameraState] = useState<'idle' | 'starting' | 'active' | 'error'>('idle');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [snapping, setSnapping] = useState(false);
  const [batchProgress, setBatchProgress] = useState<{ done: number; total: number } | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  // Sync & Scroll-to-Error state/refs
  const [syncingItemId, setSyncingItemId] = useState<string | null>(null);
  const [batchSyncing, setBatchSyncing] = useState(false);
  const [confirmNeedsReviewSync, setConfirmNeedsReviewSync] = useState(false);
  const [confirmSingleErrorSyncId, setConfirmSingleErrorSyncId] = useState<string | null>(null);
  const [inspectorErrorNonce, setInspectorErrorNonce] = useState(0);
  const [pendingScrollToFirstFlagged, setPendingScrollToFirstFlagged] = useState(false);
  const [batchBanner, setBatchBanner] = useState<{
    tone: 'warning' | 'error';
    message: string;
  } | null>(null);
  const [batchBannerNonce, setBatchBannerNonce] = useState(0);

  const inspectorErrorBannerRef = useRef<HTMLDivElement | null>(null);
  const batchErrorBannerRef = useRef<HTMLDivElement | null>(null);
  const manualErrorRef = useRef<HTMLDivElement | null>(null);
  const itemCardRefs = useRef<Record<number, HTMLDivElement | null>>({});

  const targetAssessmentSubmissionsRaw = useLiveQuery<Submission[]>(
    () =>
      targetAssessmentId
        ? db.submissions
            .where('assessmentId')
            .equals(targetAssessmentId)
            .filter((s) => s.deletedAt === null)
            .toArray()
        : Promise.resolve([]),
    [targetAssessmentId],
  );

  const showToast = useCallback((text: string, tone: ToastMessage['tone'] = 'success') => {
    setToast({ id: Date.now(), tone, text });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => {
      setToast((prev) => (prev?.id === toast.id ? null : prev));
    }, 3600);
    return () => window.clearTimeout(timer);
  }, [toast]);

  // Honor ?keyId= / router state { answerKeyId, classId, quarter } once per navigation
  useEffect(() => {
    if (!allAnswerKeys || !classes) return;
    const navSignature = `${location.key}:${requestedKeyId ?? ''}:${routeState?.classId ?? ''}:${routeState?.quarter ?? ''}`;
    if (appliedRouteKeyRef.current === navSignature) return;

    const targetKey = requestedKeyId
      ? allAnswerKeys.find((k) => k.id === requestedKeyId)
      : undefined;

    if (targetKey) {
      appliedRouteKeyRef.current = navSignature;
      if (
        settings &&
        (settings.activeClassId !== targetKey.classId ||
          settings.activeQuarter !== targetKey.quarter)
      ) {
        void updateSettings({
          activeClassId: targetKey.classId,
          activeQuarter: targetKey.quarter,
        });
      }
      setSelectedAnswerKeyId(targetKey.id);
      return;
    }

    if (routeState?.classId || routeState?.quarter) {
      appliedRouteKeyRef.current = navSignature;
      const validClass = routeState.classId
        ? classes.some((c) => c.id === routeState.classId)
        : false;
      const patch: { activeClassId?: string; activeQuarter?: Quarter } = {};
      if (validClass && routeState.classId && settings?.activeClassId !== routeState.classId) {
        patch.activeClassId = routeState.classId;
      }
      if (
        routeState.quarter &&
        QUARTERS.includes(routeState.quarter) &&
        settings?.activeQuarter !== routeState.quarter
      ) {
        patch.activeQuarter = routeState.quarter;
      }
      if (Object.keys(patch).length > 0) {
        void updateSettings(patch);
      }
    }
  }, [
    allAnswerKeys,
    classes,
    location.key,
    requestedKeyId,
    routeState?.classId,
    routeState?.quarter,
    settings,
  ]);

  // Keep selectedAnswerKeyId valid when class/quarter changes
  useEffect(() => {
    if (classQuarterAnswerKeys.length === 0) {
      setSelectedAnswerKeyId('');
      return;
    }
    setSelectedAnswerKeyId((prev) => {
      if (prev && classQuarterAnswerKeys.some((k) => k.id === prev)) {
        return prev;
      }
      if (requestedKeyId && classQuarterAnswerKeys.some((k) => k.id === requestedKeyId)) {
        return requestedKeyId;
      }
      return classQuarterAnswerKeys[0].id;
    });
  }, [classQuarterAnswerKeys, requestedKeyId]);

  const selectedAnswerKey = useMemo(
    () => classQuarterAnswerKeys.find((k) => k.id === selectedAnswerKeyId) ?? null,
    [classQuarterAnswerKeys, selectedAnswerKeyId],
  );

  // Honor ?tab= / router state { tab } once per navigation
  useEffect(() => {
    if (!resolvedRequestedTab) return;
    const tabSig = `${location.key}:${resolvedRequestedTab}`;
    if (appliedRouteTabRef.current === tabSig) return;
    appliedRouteTabRef.current = tabSig;
    setActiveTab(resolvedRequestedTab);
  }, [location.key, resolvedRequestedTab]);

  // Reset manual answers when selected Answer Key changes
  useEffect(() => {
    if (!selectedAnswerKey) {
      setManualAnswers([]);
      return;
    }
    setManualAnswers(
      gradeScannedAnswers(buildEmptyManualAnswers(selectedAnswerKey), selectedAnswerKey).answers,
    );
    setManualQuickText('');
    setManualError(null);
  }, [selectedAnswerKey]);

  // Keep manualStudentId valid when roster changes
  useEffect(() => {
    setManualStudentId((prev) =>
      prev && classStudents.some((s) => s.id === prev) ? prev : '',
    );
  }, [classStudents]);

  // Smooth scroll-to-error effects
  useEffect(() => {
    if (manualError) {
      scrollToElement(manualErrorRef.current);
    }
  }, [manualError, manualErrorNonce]);

  useEffect(() => {
    if (confirmNeedsReviewSync || batchBanner) {
      scrollToElement(batchErrorBannerRef.current);
    }
  }, [confirmNeedsReviewSync, batchBanner, batchBannerNonce]);

  // Auto-select target Assessment when Answer Key has assessmentId
  useEffect(() => {
    if (selectedAnswerKey?.assessmentId) {
      const existsInQuarter = quarterAssessments.some(
        (a) => a.id === selectedAnswerKey.assessmentId,
      );
      if (existsInQuarter) {
        setTargetAssessmentId(selectedAnswerKey.assessmentId);
        return;
      }
    }
    setTargetAssessmentId((prev) =>
      quarterAssessments.some((a) => a.id === prev) ? prev : '',
    );
  }, [selectedAnswerKey, quarterAssessments]);

  // Keep selectedQueueItemId synced with active queue list
  useEffect(() => {
    if (classQueueItems.length === 0) {
      setSelectedQueueItemId(null);
      return;
    }
    setSelectedQueueItemId((prev) =>
      prev && classQueueItems.some((item) => item.id === prev)
        ? prev
        : classQueueItems[0].id,
    );
  }, [classQueueItems]);

  const selectedQueueItem = useMemo(
    () => classQueueItems.find((item) => item.id === selectedQueueItemId) ?? null,
    [classQueueItems, selectedQueueItemId],
  );

  useEffect(() => {
    if (confirmSingleErrorSyncId && selectedQueueItem?.id === confirmSingleErrorSyncId) {
      scrollToElement(inspectorErrorBannerRef.current);
    }
  }, [confirmSingleErrorSyncId, inspectorErrorNonce, selectedQueueItem?.id]);

  useEffect(() => {
    if (!pendingScrollToFirstFlagged) return;
    setPendingScrollToFirstFlagged(false);
    if (!selectedQueueItem) return;
    const firstFlagged = [...selectedQueueItem.answers]
      .sort((a, b) => a.itemNumber - b.itemNumber)
      .find((a) => a.flagged);
    if (firstFlagged) {
      scrollToElement(itemCardRefs.current[firstFlagged.itemNumber] ?? null);
    }
  }, [pendingScrollToFirstFlagged, flaggedOnly, selectedQueueItem]);

  // Stop camera helper
  const stopCameraStream = useCallback(() => {
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  // Camera lifecycle: active only on Capture tab when Answer Key & cameraEnabled are true
  const startCamera = useCallback(async () => {
    stopCameraStream();
    if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
      setCameraState('error');
      setCameraError(
        'Live camera preview is unavailable in this browser context. Use Upload Photos below.',
      );
      return;
    }

    setCameraState('starting');
    setCameraError(null);

    try {
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment' },
        });
      } catch (err) {
        // Fallback if environment constraint fails on a device with only a front webcam
        if (err instanceof DOMException && err.name === 'OverconstrainedError') {
          stream = await navigator.mediaDevices.getUserMedia({ video: true });
        } else {
          throw err;
        }
      }

      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => undefined);
      }
      setCameraState('active');
    } catch (err) {
      stopCameraStream();
      setCameraState('error');
      if (err instanceof DOMException && err.name === 'NotAllowedError') {
        setCameraError(
          'Camera permission was denied. Allow camera access in your browser or use Upload Photos (Batch).',
        );
      } else if (err instanceof DOMException && err.name === 'NotFoundError') {
        setCameraError(
          'No camera was detected on this device. You can upload sheet photos or test with a Sample OMR Sheet.',
        );
      } else {
        setCameraError(
          err instanceof Error
            ? err.message
            : 'Unable to start camera. You can still upload photos or test a sample sheet.',
        );
      }
    }
  }, [stopCameraStream]);

  useEffect(() => {
    const shouldRun =
      activeTab === 'capture' &&
      Boolean(activeClass) &&
      Boolean(selectedAnswerKey) &&
      cameraEnabled;

    if (!shouldRun) {
      stopCameraStream();
      setCameraState('idle');
      return;
    }

    void startCamera();

    return () => {
      stopCameraStream();
    };
  }, [activeTab, activeClass, selectedAnswerKey, cameraEnabled, startCamera, stopCameraStream]);

  useEffect(() => {
    const shouldRun =
      activeTab === 'vision' &&
      visionCameraOpen &&
      Boolean(activeClass) &&
      Boolean(selectedAnswerKey);

    if (!shouldRun) {
      stopVisionCameraStream();
      setVisionCameraState('idle');
      return;
    }

    void startVisionCamera();
    return () => {
      stopVisionCameraStream();
    };
  }, [activeTab, visionCameraOpen, activeClass, selectedAnswerKey, startVisionCamera, stopVisionCameraStream]);

  // Helper to match detected student number & enqueue scan result
  const enqueueAnalyzedScan = useCallback(
    async (
      source: Parameters<typeof scanImageSourceToOmr>[0],
      answerKey: AnswerKey,
    ): Promise<ScanQueueItem> => {
      const { analysis, imageDataUrl } = await scanImageSourceToOmr(source, answerKey);
      const matchedStudent =
        analysis.detectedStudentNumber !== null
          ? classStudents.find((s) => s.studentNumber === analysis.detectedStudentNumber)
          : undefined;

      return enqueueScanItem({
        classId: answerKey.classId,
        answerKeyId: answerKey.id,
        assessmentId: targetAssessmentId || answerKey.assessmentId || null,
        studentId: matchedStudent?.id ?? null,
        detectedStudentNumber: analysis.detectedStudentNumber,
        detectedQuad: analysis.detectedQuad,
        imageDataUrl,
        status: analysis.status,
        answers: analysis.answers,
        totalScore: analysis.totalScore,
        maxScore: analysis.maxScore,
        flaggedCount: analysis.flaggedCount,
      });
    },
    [classStudents, targetAssessmentId],
  );

  // Snap Paper from live video
  const handleSnapPaper = async () => {
    if (!selectedAnswerKey) return;
    const videoEl = videoRef.current;
    if (!videoEl || videoEl.readyState < 2 || videoEl.videoWidth === 0) {
      showToast('Camera frame is not ready yet. Please wait a moment.', 'warning');
      return;
    }

    setSnapping(true);
    try {
      const item = await enqueueAnalyzedScan(videoEl, selectedAnswerKey);
      const flagSuffix =
        item.flaggedCount > 0 ? `${item.flaggedCount} flagged` : 'Ready';
      showToast(
        `Paper queued · ${item.totalScore}/${item.maxScore} · ${flagSuffix}`,
        item.flaggedCount > 0 ? 'warning' : 'success',
      );
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Failed to capture and scan frame.',
        'error',
      );
    } finally {
      setSnapping(false);
    }
  };

  // Batch upload photos
  const handleUploadPhotos = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0 || !selectedAnswerKey) {
      return;
    }

    const files = Array.from(fileList);
    e.target.value = '';

    setBatchProgress({ done: 0, total: files.length });
    let queuedCount = 0;
    let flaggedPapers = 0;
    let failedCount = 0;

    for (let i = 0; i < files.length; i++) {
      try {
        const item = await enqueueAnalyzedScan(files[i], selectedAnswerKey);
        queuedCount += 1;
        if (item.flaggedCount > 0) flaggedPapers += 1;
      } catch {
        failedCount += 1;
      }
      setBatchProgress({ done: i + 1, total: files.length });
    }

    setBatchProgress(null);

    if (queuedCount === 0) {
      showToast('Could not read the selected image file(s).', 'error');
    } else if (queuedCount === 1) {
      const msg =
        flaggedPapers > 0
          ? '1 photo queued · Needs review'
          : '1 photo queued · Ready to sync';
      showToast(msg, flaggedPapers > 0 ? 'warning' : 'success');
    } else {
      const parts = [`${queuedCount} papers queued`];
      if (flaggedPapers > 0) parts.push(`${flaggedPapers} need review`);
      if (failedCount > 0) parts.push(`${failedCount} failed`);
      showToast(parts.join(' · '), flaggedPapers > 0 || failedCount > 0 ? 'warning' : 'success');
    }
  };

  // Override a single scanned item answer & persist recalculated grades
  const handleOverrideItemAnswer = async (
    queueItem: ScanQueueItem,
    itemNumber: number,
    nextSelectedAnswer: string | null,
    markReviewed = true,
  ) => {
    const key = answerKeyMap.get(queueItem.answerKeyId) ?? selectedAnswerKey;
    if (!key) {
      showToast('Original Answer Key for this scan was not found.', 'error');
      return;
    }

    const updatedInput: ScannedAnswerDetail[] = queueItem.answers.map((ans) =>
      ans.itemNumber === itemNumber
        ? {
            ...ans,
            selectedAnswer: nextSelectedAnswer,
            flagged: markReviewed ? false : ans.flagged,
          }
        : ans,
    );

    const graded = gradeScannedAnswers(updatedInput, key);
    const nextStatus: ScanItemStatus =
      queueItem.status === 'synced'
        ? 'synced'
        : graded.flaggedCount === 0
          ? 'graded'
          : 'needs_review';

    await updateScanItem(queueItem.id, {
      answers: graded.answers,
      totalScore: graded.totalScore,
      maxScore: graded.maxScore,
      flaggedCount: graded.flaggedCount,
      status: nextStatus,
    });
  };

  // Clear non-error flags (blank/faint) or notify if 2-shaded/cross-out errors remain
  const handleClearAllFlags = async (queueItem: ScanQueueItem) => {
    const key = answerKeyMap.get(queueItem.answerKeyId) ?? selectedAnswerKey;
    if (!key) return;

    const unresolvedErrors = queueItem.answers.filter(isUnresolvedMarkError);
    const clearedInput = queueItem.answers.map((ans) =>
      isUnresolvedMarkError(ans)
        ? ans
        : {
            ...ans,
            flagged: false,
          },
    );
    const graded = gradeScannedAnswers(clearedInput, key);
    const nextStatus: ScanItemStatus =
      queueItem.status === 'synced'
        ? 'synced'
        : graded.flaggedCount === 0
          ? 'graded'
          : 'needs_review';

    await updateScanItem(queueItem.id, {
      answers: graded.answers,
      totalScore: graded.totalScore,
      maxScore: graded.maxScore,
      flaggedCount: graded.flaggedCount,
      status: nextStatus,
    });

    if (unresolvedErrors.length > 0) {
      showToast(
        `Cleared non-error flags. Choose an action for the ${unresolvedErrors.length} remaining 2-shaded/crossed-out item(s).`,
        'warning',
      );
    } else {
      showToast('All flagged items marked as reviewed.', 'success');
    }
  };

  const resolveDomainGroupId = (
    key: AnswerKey | undefined,
    assessmentId: string | null,
  ): string | null => {
    if (key?.domainGroupId) return key.domainGroupId;
    if (assessmentId) {
      return quarterAssessments.find((a) => a.id === assessmentId)?.domainGroupId ?? null;
    }
    return null;
  };

  const duplicateScanInfo = useMemo(() => {
    const groups = new Map<string, string[]>();
    for (const item of classQueueItems) {
      const effectiveAssessmentId = item.assessmentId ?? (targetAssessmentId || null);
      const itemKey = answerKeyMap.get(item.answerKeyId);
      const domainGroupId = resolveDomainGroupId(itemKey, effectiveAssessmentId);
      const targetKey = domainGroupId ? `group:${domainGroupId}` : effectiveAssessmentId;
      if (!item.studentId || !targetKey) continue;
      const key = `${item.studentId}::${targetKey}`;
      const list = groups.get(key);
      if (list) list.push(item.id);
      else groups.set(key, [item.id]);
    }
    const ids = new Set<string>();
    const countByItemId = new Map<string, number>();
    for (const list of groups.values()) {
      if (list.length >= 2) {
        for (const id of list) {
          ids.add(id);
          countByItemId.set(id, list.length);
        }
      }
    }
    return { ids, countByItemId };
  }, [classQueueItems, targetAssessmentId, answerKeyMap, quarterAssessments]);

  // Sync single paper to Class Record (guarded when duplicate or unresolved mark errors exist)
  const handleSyncSingle = async (
    queueItem: ScanQueueItem,
    forceInvalidUnresolved = false,
  ) => {
    const studentId = queueItem.studentId;
    const assessmentId = queueItem.assessmentId ?? (targetAssessmentId || null);

    if (!studentId || !assessmentId) {
      showToast('Select both a student and target assessment before syncing.', 'warning');
      return;
    }

    const dupCount = duplicateScanInfo.countByItemId.get(queueItem.id) ?? 0;
    if (dupCount >= 2) {
      showToast(
        `Duplicate paper error: ${dupCount} papers are assigned to this student for this assessment. Remove or reassign one before syncing.`,
        'error',
      );
      return;
    }

    const unresolved = queueItem.answers.filter(isUnresolvedMarkError);
    if (unresolved.length > 0 && !forceInvalidUnresolved) {
      setConfirmSingleErrorSyncId(queueItem.id);
      setInspectorErrorNonce((n) => n + 1);
      showToast(
        `Action required: ${unresolved.length} unresolved 2-shaded or crossed-out item(s) on this paper.`,
        'warning',
      );
      return;
    }

    setSyncingItemId(queueItem.id);
    setConfirmSingleErrorSyncId(null);
    try {
      let scoreToSync = queueItem.totalScore;
      let maxToSync = queueItem.maxScore;

      if (unresolved.length > 0 && forceInvalidUnresolved) {
        const key = answerKeyMap.get(queueItem.answerKeyId) ?? selectedAnswerKey;
        if (!key) {
          throw new Error('Original Answer Key for this scan was not found.');
        }
        const resolvedAnswers = queueItem.answers.map((ans) =>
          isUnresolvedMarkError(ans)
            ? { ...ans, selectedAnswer: INVALID_OMR_ANSWER, flagged: false }
            : ans,
        );
        const graded = gradeScannedAnswers(resolvedAnswers, key);
        await updateScanItem(queueItem.id, {
          answers: graded.answers,
          totalScore: graded.totalScore,
          maxScore: graded.maxScore,
          flaggedCount: graded.flaggedCount,
          status: graded.flaggedCount === 0 ? 'graded' : 'needs_review',
        });
        scoreToSync = graded.totalScore;
        maxToSync = graded.maxScore;
      }

      const itemKey = answerKeyMap.get(queueItem.answerKeyId) ?? selectedAnswerKey ?? undefined;
      const domainGroupId = resolveDomainGroupId(itemKey, assessmentId);
      if (domainGroupId) {
        await syncGmrcDomainScanItemToClassRecord(queueItem.id, studentId, domainGroupId);
      } else {
        await syncScanItemToClassRecord(queueItem.id, studentId, assessmentId);
      }
      showToast(
        `Synced ${scoreToSync}/${maxToSync} to Class Record.`,
        'success',
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Sync failed.', 'error');
    } finally {
      setSyncingItemId(null);
    }
  };

  // Queue counts & batch sync candidates
  const queueStats = useMemo(() => {
    let needsReview = 0;
    let ready = 0;
    let synced = 0;

    for (const item of classQueueItems) {
      if (item.status === 'synced') synced += 1;
      else if (item.status === 'needs_review' || hasUnresolvedMarkErrors(item)) needsReview += 1;
      else if (item.status === 'graded') ready += 1;
    }

    return {
      total: classQueueItems.length,
      needsReview,
      ready,
      synced,
    };
  }, [classQueueItems]);

  const readySyncCandidates = useMemo(
    () =>
      classQueueItems.filter((item) => {
        if (item.status !== 'graded' || hasUnresolvedMarkErrors(item)) return false;
        if (duplicateScanInfo.ids.has(item.id)) return false;
        const effectiveAssessmentId = item.assessmentId ?? (targetAssessmentId || null);
        return Boolean(item.studentId && effectiveAssessmentId);
      }),
    [classQueueItems, targetAssessmentId, duplicateScanInfo],
  );

  const errorBlockedSyncCandidates = useMemo(
    () =>
      classQueueItems.filter((item) => {
        if (item.status === 'synced' || !hasUnresolvedMarkErrors(item)) return false;
        const effectiveAssessmentId = item.assessmentId ?? (targetAssessmentId || null);
        return Boolean(item.studentId && effectiveAssessmentId);
      }),
    [classQueueItems, targetAssessmentId],
  );

  const needsReviewSyncCandidates = useMemo(
    () =>
      classQueueItems.filter((item) => {
        if (item.status !== 'needs_review' || hasUnresolvedMarkErrors(item)) return false;
        if (duplicateScanInfo.ids.has(item.id)) return false;
        const effectiveAssessmentId = item.assessmentId ?? (targetAssessmentId || null);
        return Boolean(item.studentId && effectiveAssessmentId);
      }),
    [classQueueItems, targetAssessmentId, duplicateScanInfo],
  );

  const duplicateBlockedSyncCount = useMemo(
    () =>
      classQueueItems.filter(
        (item) => item.status !== 'synced' && duplicateScanInfo.ids.has(item.id),
      ).length,
    [classQueueItems, duplicateScanInfo],
  );

  const runBatchSync = async (itemsToSync: ScanQueueItem[]) => {
    if (itemsToSync.length === 0) return;
    setBatchSyncing(true);
    setConfirmNeedsReviewSync(false);
    setBatchBanner(null);
    let successCount = 0;

    try {
      for (const item of itemsToSync) {
        if (hasUnresolvedMarkErrors(item)) continue;
        if (duplicateScanInfo.ids.has(item.id)) continue;
        const effectiveAssessmentId = item.assessmentId ?? (targetAssessmentId || null);
        if (!item.studentId || !effectiveAssessmentId) continue;
        const itemKey = answerKeyMap.get(item.answerKeyId);
        const domainGroupId = resolveDomainGroupId(itemKey, effectiveAssessmentId);
        if (domainGroupId) {
          await syncGmrcDomainScanItemToClassRecord(item.id, item.studentId, domainGroupId);
        } else {
          await syncScanItemToClassRecord(item.id, item.studentId, effectiveAssessmentId);
        }
        successCount += 1;
      }

      if (duplicateBlockedSyncCount > 0 || errorBlockedSyncCandidates.length > 0) {
        const parts = [`Synced ${successCount} ready paper(s).`];
        if (duplicateBlockedSyncCount > 0) {
          parts.push(`Skipped ${duplicateBlockedSyncCount} duplicate paper(s).`);
        }
        if (errorBlockedSyncCandidates.length > 0) {
          parts.push(
            `Skipped ${errorBlockedSyncCandidates.length} paper(s) with unresolved 2-shaded/crossed-out errors.`,
          );
        }
        const msg = parts.join(' ');
        setBatchBanner({ tone: 'warning', message: msg });
        setBatchBannerNonce((n) => n + 1);
        showToast(msg, 'warning');
      } else {
        showToast(
          `Synced ${successCount} paper${successCount === 1 ? '' : 's'} to Class Record.`,
          'success',
        );
      }
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Batch sync encountered an error.';
      setBatchBanner({ tone: 'error', message: msg });
      setBatchBannerNonce((n) => n + 1);
      showToast(msg, 'error');
    } finally {
      setBatchSyncing(false);
    }
  };

  const handleSyncAllReadyClick = () => {
    setBatchBanner(null);
    if (
      readySyncCandidates.length === 0 &&
      needsReviewSyncCandidates.length === 0 &&
      errorBlockedSyncCandidates.length === 0 &&
      duplicateBlockedSyncCount === 0
    ) {
      const msg =
        'Assign a student and assessment to un-synced papers before batch syncing.';
      setBatchBanner({ tone: 'warning', message: msg });
      setBatchBannerNonce((n) => n + 1);
      showToast(msg, 'warning');
      return;
    }

    if (readySyncCandidates.length === 0 && needsReviewSyncCandidates.length === 0) {
      const msg =
        duplicateBlockedSyncCount > 0
          ? `Cannot batch sync: ${duplicateBlockedSyncCount} duplicate paper(s) assigned to the same student & assessment. Remove or reassign duplicates first.`
          : `Cannot batch sync: ${errorBlockedSyncCandidates.length} paper(s) have unresolved 2-shaded or crossed-out errors. Review each item to decide what to do.`;
      setBatchBanner({ tone: 'error', message: msg });
      setBatchBannerNonce((n) => n + 1);
      showToast(msg, 'warning');
      return;
    }

    if (needsReviewSyncCandidates.length > 0) {
      setConfirmNeedsReviewSync(true);
      setBatchBannerNonce((n) => n + 1);
      return;
    }

    void runBatchSync(readySyncCandidates);
  };

  // Manual Entry helpers & graded state
  const submissionByStudentId = useMemo(() => {
    const map = new Map<string, Submission>();
    for (const sub of targetAssessmentSubmissionsRaw ?? []) {
      map.set(sub.studentId, sub);
    }
    return map;
  }, [targetAssessmentSubmissionsRaw]);

  const queuedByStudentId = useMemo(() => {
    const map = new Map<string, ScanQueueItem>();
    for (const item of classQueueItems) {
      if (!item.studentId || item.status === 'synced') continue;
      const matchesTarget = targetAssessmentId
        ? item.assessmentId === targetAssessmentId
        : selectedAnswerKeyId
          ? item.answerKeyId === selectedAnswerKeyId && !item.assessmentId
          : false;
      if (matchesTarget && !map.has(item.studentId)) {
        map.set(item.studentId, item);
      }
    }
    return map;
  }, [classQueueItems, targetAssessmentId, selectedAnswerKeyId]);

  const isStudentGradedForTarget = useCallback(
    (studentId: string): boolean => {
      const sub = submissionByStudentId.get(studentId);
      if (sub && sub.status === 'graded' && sub.score !== null) return true;
      if (queuedByStudentId.has(studentId)) return true;
      return false;
    },
    [submissionByStudentId, queuedByStudentId],
  );

  const ungradedStudents = useMemo(
    () => classStudents.filter((s) => !isStudentGradedForTarget(s.id)),
    [classStudents, isStudentGradedForTarget],
  );

  const findNextUngradedStudent = useCallback(
    (excludeStudentId?: string): Student | null => {
      const candidates = classStudents.filter(
        (s) => s.id !== excludeStudentId && !isStudentGradedForTarget(s.id),
      );
      if (candidates.length === 0) return null;
      if (!excludeStudentId) return candidates[0];
      const currentIdx = classStudents.findIndex((s) => s.id === excludeStudentId);
      if (currentIdx < 0) return candidates[0];
      const after = candidates.find(
        (s) => classStudents.findIndex((cs) => cs.id === s.id) > currentIdx,
      );
      return after ?? candidates[0];
    },
    [classStudents, isStudentGradedForTarget],
  );

  const manualKeyItemMap = useMemo(() => {
    const map = new Map<number, AnswerKeyItem>();
    if (selectedAnswerKey) {
      for (const ki of selectedAnswerKey.items) {
        map.set(ki.number, ki);
      }
    }
    return map;
  }, [selectedAnswerKey]);

  const manualGraded = useMemo(() => {
    if (!selectedAnswerKey) {
      return { answers: [], totalScore: 0, maxScore: 0, flaggedCount: 0 };
    }
    const base =
      manualAnswers.length === selectedAnswerKey.items.length
        ? manualAnswers
        : buildEmptyManualAnswers(selectedAnswerKey);
    return gradeScannedAnswers(base, selectedAnswerKey);
  }, [manualAnswers, selectedAnswerKey]);

  const manualPercent =
    manualGraded.maxScore > 0
      ? Math.round((manualGraded.totalScore / manualGraded.maxScore) * 100)
      : 0;

  const reportManualError = (msg: string) => {
    setManualError(msg);
    setManualErrorNonce((n) => n + 1);
  };

  const handleApplyManualQuickString = () => {
    if (!selectedAnswerKey) return;
    const parsed = parseManualAnswerString(manualQuickText, selectedAnswerKey);
    setManualAnswers(parsed);
    setManualError(null);
    const graded = gradeScannedAnswers(parsed, selectedAnswerKey);
    showToast(
      `Applied quick answers · ${graded.totalScore}/${graded.maxScore}`,
      'success',
    );
  };

  const handleManualItemAnswer = (itemNumber: number, nextSelectedAnswer: string | null) => {
    if (!selectedAnswerKey) return;
    setManualAnswers((prev) => {
      const base =
        prev.length === selectedAnswerKey.items.length
          ? prev
          : buildEmptyManualAnswers(selectedAnswerKey);
      const updated = base.map((ans) =>
        ans.itemNumber === itemNumber
          ? {
              ...ans,
              detectedAnswer: nextSelectedAnswer,
              selectedAnswer: nextSelectedAnswer,
              flagged: false,
            }
          : ans,
      );
      return gradeScannedAnswers(updated, selectedAnswerKey).answers;
    });
  };

  const handleClearManualAnswers = () => {
    if (!selectedAnswerKey) return;
    setManualAnswers(
      gradeScannedAnswers(buildEmptyManualAnswers(selectedAnswerKey), selectedAnswerKey).answers,
    );
    setManualQuickText('');
    setManualError(null);
  };

  const handleSelectNextUngraded = () => {
    setManualError(null);
    const next = findNextUngradedStudent(manualStudentId || undefined);
    if (!next) {
      showToast('All students in this roster already have a score for the selected assessment.', 'warning');
      return;
    }
    setManualStudentId(next.id);
  };

  const handleSaveManualEntry = async (mode: 'sync' | 'next' | 'queue') => {
    if (!selectedAnswerKey) {
      reportManualError('Select or create an Answer Key first.');
      return;
    }
    if (!manualStudentId && !targetAssessmentId) {
      reportManualError(
        'Select both a Student and a Target Assessment before saving.',
      );
      return;
    }
    if (!manualStudentId) {
      reportManualError('Select a Student from the roster before saving.');
      return;
    }
    if (!targetAssessmentId) {
      reportManualError(
        'Select or create a Target Assessment before saving.',
      );
      return;
    }

    const student = classStudents.find((s) => s.id === manualStudentId) ?? null;
    setManualError(null);
    setManualSaving(mode);

    try {
      const created = await enqueueScanItem({
        classId: selectedAnswerKey.classId,
        answerKeyId: selectedAnswerKey.id,
        assessmentId: targetAssessmentId,
        studentId: manualStudentId,
        detectedStudentNumber: student?.studentNumber ?? null,
        entryMode: 'manual',
        imageDataUrl: '',
        status: 'graded',
        answers: manualGraded.answers,
        totalScore: manualGraded.totalScore,
        maxScore: manualGraded.maxScore,
        flaggedCount: 0,
      });

      if (mode === 'queue') {
        setManualAnswers(
          gradeScannedAnswers(buildEmptyManualAnswers(selectedAnswerKey), selectedAnswerKey)
            .answers,
        );
        setManualQuickText('');
        showToast(
          `Saved to Review Queue (${manualGraded.totalScore}/${manualGraded.maxScore}) for ${student ? formatStudentLabel(student) : 'student'}.`,
          'success',
        );
        return;
      }

      const manualDomainGroupId = resolveDomainGroupId(selectedAnswerKey, targetAssessmentId);
      if (manualDomainGroupId) {
        await syncGmrcDomainScanItemToClassRecord(created.id, manualStudentId, manualDomainGroupId);
      } else {
        await syncScanItemToClassRecord(created.id, manualStudentId, targetAssessmentId);
      }

      if (mode === 'next') {
        const nextStudent = findNextUngradedStudent(manualStudentId);
        setManualAnswers(
          gradeScannedAnswers(buildEmptyManualAnswers(selectedAnswerKey), selectedAnswerKey)
            .answers,
        );
        setManualQuickText('');
        if (nextStudent) {
          setManualStudentId(nextStudent.id);
          showToast(
            `Synced ${manualGraded.totalScore}/${manualGraded.maxScore} · Next: ${formatStudentLabel(nextStudent)}`,
            'success',
          );
        } else {
          setManualStudentId('');
          showToast(
            `Synced ${manualGraded.totalScore}/${manualGraded.maxScore} · All students in roster are graded!`,
            'success',
          );
        }
      } else {
        showToast(
          `Synced ${manualGraded.totalScore}/${manualGraded.maxScore} to Class Record.`,
          'success',
        );
      }
    } catch (err) {
      reportManualError(
        err instanceof Error ? err.message : 'Unable to save manual entry.',
      );
    } finally {
      setManualSaving(null);
    }
  };

  // Selected paper's Answer Key and filtered items
  const inspectorAnswerKey = useMemo(() => {
    if (!selectedQueueItem) return null;
    return answerKeyMap.get(selectedQueueItem.answerKeyId) ?? selectedAnswerKey;
  }, [selectedQueueItem, answerKeyMap, selectedAnswerKey]);

  const inspectorKeyItemMap = useMemo(() => {
    const map = new Map<number, AnswerKeyItem>();
    if (inspectorAnswerKey) {
      for (const ki of inspectorAnswerKey.items) {
        map.set(ki.number, ki);
      }
    }
    return map;
  }, [inspectorAnswerKey]);

  const inspectorAnswers = useMemo(() => {
    if (!selectedQueueItem) return [];
    const list = [...selectedQueueItem.answers].sort((a, b) => a.itemNumber - b.itemNumber);
    return flaggedOnly ? list.filter((a) => a.flagged) : list;
  }, [selectedQueueItem, flaggedOnly]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight text-[#0F2B5B] dark:text-[#F4F4F5]">
              Smart Scan
            </h1>
            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200/80 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-[#15803D] dark:border-emerald-500/25 dark:bg-emerald-500/15 dark:text-emerald-300">
              <Sparkles className="h-3 w-3" aria-hidden="true" />
              Offline OMR
            </span>
          </div>
          <p className="mt-1 text-sm text-slate-600 dark:text-[#A1A1AA]">
            Snap-All-First, Review-Later bubble sheet grading right on your device.
          </p>
        </div>
        <GuideToggleButton pageId="smart-scan" />
      </header>

      <PageGuide
        pageId="smart-scan"
        title="How Smart Scan works"
        steps={[
          'Pick your Class, Term, Answer Key, and target Class Record Assessment.',
          'Snap printed OMR sheets continuously, upload photos in batch, or try a Sample OMR Sheet offline.',
          'Review flagged marks with 1-tap overrides and sync verified scores directly into your Class Record.',
        ]}
      />

      {/* Non-blocking Floating Toast */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="pointer-events-none fixed right-4 bottom-4 z-50 flex max-w-sm items-center justify-end sm:right-6 sm:bottom-6"
        >
          <div
            className={`pointer-events-auto flex items-center gap-2.5 rounded-2xl border px-4 py-3 text-sm font-medium shadow-lg backdrop-blur-md ${
              toast.tone === 'success'
                ? 'border-emerald-200/80 bg-white/95 text-[#15803D] dark:border-emerald-500/30 dark:bg-[#18181B]/95 dark:text-emerald-300'
                : toast.tone === 'warning'
                  ? 'border-amber-200/80 bg-white/95 text-[#D97706] dark:border-amber-500/30 dark:bg-[#18181B]/95 dark:text-[#F59E0B]'
                  : 'border-red-200/80 bg-white/95 text-[#CE1126] dark:border-red-500/30 dark:bg-[#18181B]/95 dark:text-red-300'
            }`}
          >
            {toast.tone === 'success' ? (
              <CheckCircle2 className="h-4 w-4 shrink-0" />
            ) : toast.tone === 'warning' ? (
              <AlertTriangle className="h-4 w-4 shrink-0" />
            ) : (
              <AlertCircle className="h-4 w-4 shrink-0" />
            )}
            <span className="tabular-nums">{toast.text}</span>
            <button
              type="button"
              onClick={() => setToast(null)}
              className="ml-1 rounded-lg p-1 opacity-70 transition-opacity hover:opacity-100"
              aria-label="Dismiss notification"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* No Classes EmptyState */}
      {classes && activeClasses.length === 0 ? (
        <EmptyState
          icon={<Layers className="h-7 w-7" aria-hidden="true" />}
          title="Create a Class Section First"
          description="Set up a class section and student roster before scanning OMR sheets so scores can match your learners."
          actionLabel="Go to My Classes"
          onAction={() => navigate('/classes')}
        />
      ) : (
        <>
          {/* Context Bar: Class, Quarter, Answer Key, Target Assessment */}
          <section
            aria-label="Scan Context"
            className={`${CARD_SURFACE_CLASS} p-4 sm:p-5`}
          >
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
                    onClick={() => navigate('/answer-keys')}
                    className="text-xs font-semibold text-[#0038A8] hover:underline dark:text-[#38BDF8]"
                  >
                    Manage Keys
                  </button>
                </div>
                <select
                  id="scan-answer-key-select"
                  value={selectedAnswerKeyId}
                  onChange={(e) => setSelectedAnswerKeyId(e.target.value)}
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
                      onClick={() => setShowCreateAssessment(true)}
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
                  onChange={(e) => {
                    setTargetAssessmentId(e.target.value);
                    setManualError(null);
                  }}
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

          {/* 3-Tab Navigation */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div
              role="tablist"
              aria-label="Smart Scan Workflow"
              className="no-scrollbar flex w-full flex-nowrap gap-1 overflow-x-auto rounded-2xl border border-slate-200/70 bg-slate-100/80 p-1 sm:inline-flex sm:w-auto dark:border-white/[0.07] dark:bg-[#18181B]/95"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'capture'}
                onClick={() => setActiveTab('capture')}
                className={`inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-xl px-4 py-2 text-sm font-semibold transition-all ${
                  activeTab === 'capture'
                    ? 'bg-white text-[#0F2B5B] shadow-xs dark:bg-[#009BDE] dark:text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-zinc-100'
                }`}
              >
                <Camera className="h-4 w-4" aria-hidden="true" />
                <span>Snap Queue (Capture)</span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'vision'}
                onClick={() => setActiveTab('vision')}
                className={`inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-xl px-4 py-2 text-sm font-semibold transition-all ${
                  activeTab === 'vision'
                    ? 'bg-white text-[#0F2B5B] shadow-xs dark:bg-[#009BDE] dark:text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-zinc-100'
                }`}
              >
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                <span>Vision AI (Handwritten)</span>
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
                    activeTab === 'vision'
                      ? 'bg-[#EFF6FF] text-[#0038A8] dark:bg-white/20 dark:text-white'
                      : 'bg-slate-200/80 text-slate-600 dark:bg-white/[0.08] dark:text-zinc-300'
                  }`}
                >
                  BYOK
                </span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'manual'}
                onClick={() => setActiveTab('manual')}
                className={`inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-xl px-4 py-2 text-sm font-semibold transition-all ${
                  activeTab === 'manual'
                    ? 'bg-white text-[#0F2B5B] shadow-xs dark:bg-[#009BDE] dark:text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-zinc-100'
                }`}
              >
                <PenLine className="h-4 w-4" aria-hidden="true" />
                <span>Manual Entry (No Photo)</span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'review'}
                onClick={() => setActiveTab('review')}
                className={`inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-xl px-4 py-2 text-sm font-semibold transition-all ${
                  activeTab === 'review'
                    ? 'bg-white text-[#0F2B5B] shadow-xs dark:bg-[#009BDE] dark:text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-zinc-100'
                }`}
              >
                <ClipboardCheck className="h-4 w-4" aria-hidden="true" />
                <span>Review &amp; Sync</span>
                <span
                  className={`inline-flex min-w-[24px] items-center justify-center rounded-full px-2 py-0.5 text-xs font-bold tabular-nums ${
                    activeTab === 'review'
                      ? 'bg-[#EFF6FF] text-[#0038A8] dark:bg-white/20 dark:text-white'
                      : 'bg-slate-200/80 text-slate-700 dark:bg-white/[0.08] dark:text-zinc-200'
                  }`}
                >
                  {queueStats.total}
                </span>
                {queueStats.needsReview > 0 && (
                  <span className="inline-flex items-center rounded-full bg-amber-100 px-1.5 py-0.5 text-[11px] font-bold tabular-nums text-[#D97706] dark:bg-amber-500/20 dark:text-[#F59E0B]">
                    {queueStats.needsReview} flagged
                  </span>
                )}
              </button>
            </div>

            {activeTab !== 'review' && queueStats.total > 0 && (
              <button
                type="button"
                onClick={() => setActiveTab('review')}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-200/75 bg-white px-4 py-2 text-sm font-semibold text-[#0038A8] transition-colors hover:bg-[#EFF6FF] dark:border-white/[0.08] dark:bg-[#18181B]/95 dark:text-[#38BDF8] dark:hover:bg-white/[0.06]"
              >
                <span>Open Review Queue ({queueStats.total})</span>
              </button>
            )}
          </div>

          {/* TAB 1: CAPTURE */}
          {activeTab === 'capture' && (
            <>
              {!selectedAnswerKey ? (
                <EmptyState
                  icon={<FileCheck2 className="h-7 w-7" aria-hidden="true" />}
                  title={`No Answer Key for ${activeClass?.name ?? 'Class'} · T${activeQuarter}`}
                  description={
                    otherQuarterKeyCount > 0
                      ? `You have ${otherQuarterKeyCount} Answer Key${otherQuarterKeyCount === 1 ? '' : 's'} in another term. Switch terms above or create a new Answer Key for Term ${activeQuarter}.`
                      : 'Create a Master Answer Key first so Smart Scan knows the item types, choices, and point values to grade offline.'
                  }
                  actionLabel="Create Answer Key"
                  onAction={() => navigate('/answer-keys')}
                />
              ) : (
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
                        onClick={() => setCameraEnabled((prev) => !prev)}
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
                              <p className="text-sm font-medium text-white">
                                Starting rear camera...
                              </p>
                            </>
                          ) : cameraState === 'error' ? (
                            <div className="max-w-sm space-y-3">
                              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-500/15 text-[#F59E0B]">
                                <CameraOff className="h-6 w-6" aria-hidden="true" />
                              </div>
                              <h3 className="text-base font-semibold text-white">
                                Camera Unavailable
                              </h3>
                              <p className="text-xs leading-relaxed text-zinc-300">
                                {cameraError}
                              </p>
                              <button
                                type="button"
                                onClick={() => void startCamera()}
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
                              <p className="text-sm font-medium text-zinc-200">
                                Camera preview is paused
                              </p>
                              <button
                                type="button"
                                onClick={() => setCameraEnabled(true)}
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
                        onClick={() => void handleSnapPaper()}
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
                          Already took photos of student sheets, or want to test OMR detection
                          without a printed paper?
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
                            onChange={(e) => void handleUploadPhotos(e)}
                            className="sr-only"
                          />
                        </label>
                      </div>

                      <div className={`${INNER_WELL_CLASS} p-3.5 text-xs text-slate-600 dark:text-zinc-300`}>
                        <p className="font-semibold text-slate-800 dark:text-[#F4F4F5]">
                          Selected Key: {selectedAnswerKey.title}
                        </p>
                        <p className="mt-1 tabular-nums text-slate-500 dark:text-zinc-400">
                          {selectedAnswerKey.items.length} items · {selectedAnswerKey.totalPoints}{' '}
                          max points · {classStudents.length} students in roster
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
                          onClick={() => setActiveTab('review')}
                          className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#0F2B5B] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#0038A8] dark:bg-white/[0.08] dark:text-[#F4F4F5] dark:hover:bg-white/[0.14]"
                        >
                          <ClipboardCheck className="h-4 w-4" aria-hidden="true" />
                          <span>Review &amp; Sync ({queueStats.total})</span>
                        </button>
                      )}
                    </section>
                  </div>
                </div>
              )}
            </>
          )}

          {/* TAB 1B: VISION AI (HANDWRITTEN / REGULAR PAPERS) */}
          {activeTab === 'vision' && (
            <>
              {!selectedAnswerKey ? (
                <EmptyState
                  icon={<FileCheck2 className="h-7 w-7" aria-hidden="true" />}
                  title={`No Answer Key for ${activeClass?.name ?? 'Class'} · T${activeQuarter}`}
                  description="Create a Master Answer Key first so Vision AI knows the item numbers and question types while grading stays 100% deterministic on your device."
                  actionLabel="Create Answer Key"
                  onAction={() => navigate('/answer-keys')}
                />
              ) : !aiVisionReady ? (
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
                    <div className={`${INNER_WELL_CLASS} mx-auto max-w-xl p-4 text-left text-xs leading-relaxed text-slate-600 dark:text-zinc-300 space-y-1.5`}>
                      <div className="flex items-center gap-2 font-semibold text-[#0F2B5B] dark:text-[#F4F4F5]">
                        <Shield className="h-4 w-4 text-[#0038A8] dark:text-[#38BDF8]" aria-hidden="true" />
                        <span>Privacy-First BYOK Design</span>
                      </div>
                      <p>
                        • GuroHelper automatically covers the top Name/LRN header band with a Privacy Mask before any image leaves your browser.
                      </p>
                      <p>
                        • Answer keys are never sent to AI — your scores are computed locally on your device for full DepEd verification.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                      <button
                        type="button"
                        onClick={() => navigate('/settings?tab=ai')}
                        className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#0038A8] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#0F2B5B] dark:bg-[#009BDE] dark:hover:bg-[#0284C7]"
                      >
                        <Sparkles className="h-4 w-4" aria-hidden="true" />
                        <span>Configure Optional AI in Settings</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveTab('capture')}
                        className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-200/80 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-white/[0.08] dark:bg-[#111114] dark:text-zinc-200 dark:hover:bg-white/[0.06]"
                      >
                        <span>Use Free Offline OMR Instead</span>
                      </button>
                    </div>
                  </div>
                </section>
              ) : (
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
                          onChange={(e) => void handleVisionFilesSelected(e)}
                          className="sr-only"
                        />
                      </label>

                      <button
                        type="button"
                        disabled={visionScanning}
                        onClick={() => {
                          setVisionError(null);
                          setVisionCameraError(null);
                          setVisionCameraOpen((prev) => !prev);
                        }}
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
                            onClick={() => setVisionCameraOpen(false)}
                            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-4 py-2 text-xs font-semibold text-white hover:bg-white/20"
                          >
                            <X className="h-4 w-4" aria-hidden="true" />
                            <span>Cancel</span>
                          </button>
                          <button
                            type="button"
                            disabled={visionCameraState !== 'active'}
                            onClick={handleCaptureVisionFrame}
                            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#0038A8] px-5 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#0F2B5B] disabled:cursor-not-allowed disabled:opacity-50 dark:bg-[#009BDE] dark:hover:bg-[#0284C7]"
                          >
                            <Camera className="h-4 w-4" aria-hidden="true" />
                            <span>Snap Photo</span>
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Privacy Header Mask Slider (per photo) */}
                    <div className={`${INNER_WELL_CLASS} p-4 space-y-2.5`}>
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
                              onClick={handleApplyMaskToAllPhotos}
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
                        onChange={(e) => handleSetActiveVisionMask(Number(e.target.value))}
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
                                  onClick={() => setVisionActiveIndex((i) => Math.max(0, i - 1))}
                                  className="rounded-lg border border-slate-200/80 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 dark:border-white/[0.08] dark:bg-[#18181B] dark:text-zinc-200"
                                >
                                  ← Prev
                                </button>
                                <button
                                  type="button"
                                  disabled={safeVisionIndex >= visionPhotos.length - 1}
                                  onClick={() =>
                                    setVisionActiveIndex((i) =>
                                      Math.min(visionPhotos.length - 1, i + 1),
                                    )
                                  }
                                  className="rounded-lg border border-slate-200/80 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 dark:border-white/[0.08] dark:bg-[#18181B] dark:text-zinc-200"
                                >
                                  Next →
                                </button>
                              </div>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                setVisionPhotos([]);
                                setVisionActiveIndex(0);
                              }}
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
                                    onClick={() => setVisionActiveIndex(idx)}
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
                                    onClick={() => handleRemoveVisionPhoto(idx)}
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
                          Selected key: <strong>{selectedAnswerKey.title}</strong> ({selectedAnswerKey.items.length} items). Correct answers stay local and are never sent to AI.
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
                            onChange={(e) => setVisionStudentId(e.target.value)}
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
                        onClick={() => void handleRunVisionScan()}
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

                      {queueStats.total > 0 && (
                        <button
                          type="button"
                          onClick={() => setActiveTab('review')}
                          className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-slate-200/80 bg-white px-4 py-2.5 text-sm font-semibold text-[#0038A8] hover:bg-[#EFF6FF] dark:border-white/[0.08] dark:bg-[#111114] dark:text-[#38BDF8] dark:hover:bg-white/[0.06]"
                        >
                          <ClipboardCheck className="h-4 w-4" aria-hidden="true" />
                          <span>Review &amp; Sync ({queueStats.total})</span>
                        </button>
                      )}
                    </section>
                  </div>
                </div>
              )}
            </>
          )}

          {/* TAB 2: MANUAL ENTRY (NO PHOTO) */}
          {activeTab === 'manual' && (
            <>
              {!selectedAnswerKey ? (
                <EmptyState
                  icon={<PenLine className="h-7 w-7" aria-hidden="true" />}
                  title={`No Answer Key for ${activeClass?.name ?? 'Class'} · T${activeQuarter}`}
                  description={
                    otherQuarterKeyCount > 0
                      ? `You have ${otherQuarterKeyCount} Answer Key${otherQuarterKeyCount === 1 ? '' : 's'} in another term. Switch terms above or create a new Answer Key for Term ${activeQuarter}.`
                      : 'Create a Master Answer Key first so Manual Entry knows the items, choices, and point values to auto-grade.'
                  }
                  actionLabel="Create Answer Key"
                  onAction={() => navigate('/answer-keys')}
                />
              ) : (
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
                        onClick={() => setManualError(null)}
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
                            Enter student answers directly by letter string or 1-tap bubbles and sync straight to your Class Record.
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
                            onChange={(e) => {
                              setManualStudentId(e.target.value);
                              setManualError(null);
                            }}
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
                            onClick={handleSelectNextUngraded}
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
                            onChange={(e) => setManualQuickText(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                handleApplyManualQuickString();
                              }
                            }}
                            placeholder="Type letters fast: ABCD-X... or 1. A 2. B 3. T"
                            className={`${INPUT_CLASS} flex-1 font-mono text-sm`}
                          />
                          <button
                            type="button"
                            onClick={handleApplyManualQuickString}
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
                          onClick={() => void handleSaveManualEntry('sync')}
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
                          onClick={() => void handleSaveManualEntry('next')}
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
                            onClick={() => void handleSaveManualEntry('queue')}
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
                            onClick={handleClearManualAnswers}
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
                                      handleManualItemAnswer(
                                        ans.itemNumber,
                                        e.target.value.length > 0 ? e.target.value : null,
                                      )
                                    }
                                    className="min-h-[44px] min-w-[140px] flex-1 rounded-xl border border-slate-300/80 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-[#0038A8] focus:outline-none focus:ring-2 focus:ring-[#0038A8]/20 dark:border-white/[0.09] dark:bg-[#18181B] dark:text-[#F4F4F5] dark:focus:border-[#38BDF8]/60"
                                  />
                                  {keyItem?.correctAnswer && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleManualItemAnswer(ans.itemNumber, keyItem.correctAnswer)
                                      }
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
                                    onClick={() => handleManualItemAnswer(ans.itemNumber, null)}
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
                                    const isSelectedOpt =
                                      ans.selectedAnswer?.toUpperCase() === opt;
                                    const isKeyOpt =
                                      keyItem?.correctAnswer.toUpperCase() === opt;

                                    return (
                                      <button
                                        key={opt}
                                        type="button"
                                        onClick={() => handleManualItemAnswer(ans.itemNumber, opt)}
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
                                    onClick={() => handleManualItemAnswer(ans.itemNumber, null)}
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
                                    onClick={() =>
                                      handleManualItemAnswer(ans.itemNumber, INVALID_OMR_ANSWER)
                                    }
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
              )}
            </>
          )}

          {/* TAB 3: REVIEW & SYNC */}
          {activeTab === 'review' && (
            <>
              {classQueueItems.length === 0 ? (
                <EmptyState
                  icon={<Camera className="h-7 w-7" aria-hidden="true" />}
                  title="No Scanned Papers in Queue Yet"
                  description="Snap papers with your camera, batch upload photos, or try a Sample OMR Sheet from the Capture tab."
                  actionLabel="Go to Capture"
                  onAction={() => setActiveTab('capture')}
                />
              ) : (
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
                      onClick={handleSyncAllReadyClick}
                      disabled={
                        batchSyncing ||
                        (readySyncCandidates.length === 0 &&
                          needsReviewSyncCandidates.length === 0)
                      }
                      className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#15803D] px-4 py-2 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-emerald-600 dark:hover:bg-emerald-500"
                    >
                      {batchSyncing ? (
                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      ) : (
                        <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                      )}
                      <span className="tabular-nums">
                        Sync All Ready ({readySyncCandidates.length})
                      </span>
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
                              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#D97706] dark:text-[#F59E0B]" aria-hidden="true" />
                            )}
                            <span className="font-medium">{batchBanner.message}</span>
                          </div>
                          <button
                            type="button"
                            onClick={() => setBatchBanner(null)}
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
                                Sync only Ready papers, or confirm to sync all assigned papers including flagged ones.
                              </p>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            {readySyncCandidates.length > 0 && (
                              <button
                                type="button"
                                onClick={() => void runBatchSync(readySyncCandidates)}
                                className="min-h-[44px] rounded-xl border border-emerald-600/30 bg-white px-3.5 py-2 text-xs font-semibold text-[#15803D] hover:bg-emerald-50 dark:border-emerald-500/30 dark:bg-[#18181B] dark:text-emerald-300"
                              >
                                Sync {readySyncCandidates.length} Ready Only
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() =>
                                void runBatchSync([
                                  ...readySyncCandidates,
                                  ...needsReviewSyncCandidates,
                                ])
                              }
                              className="min-h-[44px] rounded-xl bg-[#D97706] px-3.5 py-2 text-xs font-semibold text-white hover:bg-amber-700 dark:bg-[#F59E0B] dark:text-zinc-950"
                            >
                              Confirm &amp; Sync All (
                              {readySyncCandidates.length + needsReviewSyncCandidates.length})
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmNeedsReviewSync(false)}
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
                              setSelectedQueueItemId(item.id);
                              if (typeof window !== 'undefined' && window.innerWidth < 1024) {
                                scrollToElement(paperInspectorRef.current);
                              }
                            }}
                            role="button"
                            tabIndex={0}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                setSelectedQueueItemId(item.id);
                                if (typeof window !== 'undefined' && window.innerWidth < 1024) {
                                  scrollToElement(paperInspectorRef.current);
                                }
                              }
                            }}
                            className={`cursor-pointer rounded-2xl border p-3.5 transition-all ${
                              isDuplicate
                                ? isSelected
                                  ? 'border-[#CE1126] bg-white ring-2 ring-[#CE1126]/25 shadow-sm dark:border-red-500 dark:bg-[#18181B] dark:ring-red-500/30'
                                  : 'border-[#CE1126]/65 bg-red-50/40 hover:border-[#CE1126] dark:border-red-500/55 dark:bg-red-500/[0.06] dark:hover:border-red-400'
                                : isSelected
                                  ? 'border-[#0038A8] bg-white ring-2 ring-[#0038A8]/15 shadow-sm dark:border-[#38BDF8]/70 dark:bg-[#18181B] dark:ring-[#38BDF8]/20'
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
                                  <PenLine className="h-4 w-4 text-[#0038A8] dark:text-[#38BDF8]" aria-hidden="true" />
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
                                      Duplicate: {dupCount} papers assigned to this student for this
                                      assessment. Remove or reassign one before syncing.
                                    </p>
                                  )}
                                </div>

                                {/* Key subtitle */}
                                <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-zinc-400">
                                  <span className="truncate">
                                    {itemKey?.title ?? 'Answer Key'}
                                  </span>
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
                                  Score: {selectedQueueItem.totalScore} /{' '}
                                  {selectedQueueItem.maxScore}
                                </span>{' '}
                                ·{' '}
                                <span className="tabular-nums">
                                  {selectedQueueItem.flaggedCount} flagged
                                </span>
                              </p>
                            </div>

                            {/* Per-Paper Sync to Class Record */}
                            {(() => {
                              const effAssessmentId =
                                selectedQueueItem.assessmentId ?? (targetAssessmentId || null);
                              const canSync = Boolean(
                                selectedQueueItem.studentId && effAssessmentId,
                              );
                              const isSyncing = syncingItemId === selectedQueueItem.id;

                              return (
                                <button
                                  type="button"
                                  onClick={() => void handleSyncSingle(selectedQueueItem)}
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
                                      Action needed: {selectedQueueItem.answers.filter(isUnresolvedMarkError).length}{' '}
                                      item(s) flagged for 2-shaded or crossed-out marks
                                    </p>
                                    <p className="mt-0.5 opacity-90">
                                      Defaulted to 0 pts until you confirm whether to accept a mark or mark it Invalid.
                                    </p>
                                  </div>
                                </div>
                                {!flaggedOnly && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setFlaggedOnly(true);
                                      setPendingScrollToFirstFlagged(true);
                                    }}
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
                                        setConfirmSingleErrorSyncId(null);
                                        setFlaggedOnly(true);
                                        setPendingScrollToFirstFlagged(true);
                                      }}
                                      className="min-h-[40px] rounded-xl border border-slate-300/80 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-white/[0.1] dark:bg-[#18181B] dark:text-zinc-200"
                                    >
                                      Review Flagged Items
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => void handleSyncSingle(selectedQueueItem, true)}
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
                              <span className="font-semibold">Vision AI Note:</span>{' '}
                              {selectedQueueItem.aiNotes}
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
                                    onClick={() => setShowZoomPhoto(true)}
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
                                      {String(selectedQueueItem.detectedStudentNumber).padStart(
                                        2,
                                        '0',
                                      )}
                                      )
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
                                      onClick={() => setShowCreateAssessment(true)}
                                      className="text-xs font-semibold text-[#0038A8] hover:underline dark:text-[#38BDF8]"
                                    >
                                      + New
                                    </button>
                                  )}
                                </div>
                                <select
                                  id="inspector-assessment-select"
                                  value={
                                    selectedQueueItem.assessmentId ?? targetAssessmentId ?? ''
                                  }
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
                                onClick={() => setFlaggedOnly((prev) => !prev)}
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
                                  onClick={() => void handleClearAllFlags(selectedQueueItem)}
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
                            <div className={`${INNER_WELL_CLASS} p-6 text-center text-sm text-slate-500 dark:text-zinc-400`}>
                              No flagged items on this paper. Toggle &ldquo;Flagged Only&rdquo; off to view all answers.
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
                                              className={`tabular-nums font-medium ${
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
                                    {ans.flagged && inspectorAnswerKey && selectedQueueItem.imageDataUrl && (
                                      selectedQueueItem.entryMode === 'vision_ai' ? (
                                        <div className="mt-2.5 flex items-center justify-between gap-2 rounded-xl border border-slate-200/70 bg-white/80 px-3 py-2 text-xs text-slate-600 dark:border-white/[0.08] dark:bg-[#18181B]/80 dark:text-zinc-300">
                                          <span>Handwritten / regular paper photo — inspect full page to verify mark.</span>
                                          <button
                                            type="button"
                                            onClick={() => setShowZoomPhoto(true)}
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
                                          onZoom={() => setShowZoomPhoto(true)}
                                        />
                                      )
                                    )}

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
                                        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                                          {ans.flagReason === 'crossed_out' && ans.suggestedAnswer && (
                                            <button
                                              type="button"
                                              onClick={() =>
                                                void handleOverrideItemAnswer(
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
                                                  void handleOverrideItemAnswer(
                                                    selectedQueueItem,
                                                    ans.itemNumber,
                                                    opt,
                                                    true,
                                                  )
                                                }
                                                className="min-h-[36px] rounded-lg border border-slate-300/80 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-white/[0.1] dark:bg-[#111114] dark:text-zinc-200 dark:hover:bg-white/[0.08]"
                                              >
                                                Accept {opt}
                                              </button>
                                            ))}
                                          <button
                                            type="button"
                                            onClick={() =>
                                              void handleOverrideItemAnswer(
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
                                              void handleOverrideItemAnswer(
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
                                                void handleOverrideItemAnswer(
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
                                              void handleOverrideItemAnswer(
                                                selectedQueueItem,
                                                ans.itemNumber,
                                                null,
                                                true,
                                              )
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
                                            const isSelectedOpt =
                                              ans.selectedAnswer?.toUpperCase() === opt;
                                            const isKeyOpt =
                                              keyItem?.correctAnswer.toUpperCase() === opt;

                                            return (
                                              <button
                                                key={opt}
                                                type="button"
                                                onClick={() =>
                                                  void handleOverrideItemAnswer(
                                                    selectedQueueItem,
                                                    ans.itemNumber,
                                                    opt,
                                                    true,
                                                  )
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
                                              void handleOverrideItemAnswer(
                                                selectedQueueItem,
                                                ans.itemNumber,
                                                null,
                                                true,
                                              )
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
                                              void handleOverrideItemAnswer(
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
              )}
            </>
          )}
        </>
      )}

      {/* Quick Create Assessment Modal */}
      {showCreateAssessment && activeClass && activeGradingProfile && (
        <QuickCreateAssessmentModal
          categories={activeGradingProfile.categories}
          defaultTitle={selectedAnswerKey?.title ?? ''}
          defaultPoints={selectedAnswerKey?.totalPoints ?? 20}
          quarter={activeQuarter}
          onClose={() => setShowCreateAssessment(false)}
          onCreate={async (payload) => {
            const created = await createAssessment({
              classId: activeClass.id,
              quarter: activeQuarter,
              categoryId: payload.categoryId,
              title: payload.title,
              date: payload.date,
              totalPoints: payload.totalPoints,
            });
            setTargetAssessmentId(created.id);
            if (selectedQueueItem && !selectedQueueItem.assessmentId) {
              await updateScanItem(selectedQueueItem.id, { assessmentId: created.id });
            }
            setShowCreateAssessment(false);
            showToast(`Created "${created.title}" in Class Record.`, 'success');
          }}
        />
      )}

      {/* Full Photo Zoom Modal */}
      {showZoomPhoto && selectedQueueItem && selectedQueueItem.imageDataUrl && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-3 backdrop-blur-xs sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Zoomed scanned sheet preview"
          onClick={() => setShowZoomPhoto(false)}
        >
          <div
            className="relative max-h-[90dvh] max-w-3xl overflow-hidden rounded-2xl border border-white/15 bg-[#18181B] p-2 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setShowZoomPhoto(false)}
              className="absolute top-3 right-3 z-10 inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl bg-black/70 text-white hover:bg-black"
              aria-label="Close zoomed preview"
            >
              <X className="h-5 w-5" />
            </button>
            <img
              src={selectedQueueItem.imageDataUrl}
              alt="Full scanned OMR sheet"
              className="max-h-[84dvh] w-auto rounded-xl object-contain"
            />
          </div>
        </div>
      )}
    </div>
  );
}

export default SmartScanPage;
