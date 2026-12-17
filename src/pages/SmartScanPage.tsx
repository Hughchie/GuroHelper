import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  AlertCircle,
  AlertTriangle,
  Camera,
  CheckCircle2,
  ClipboardCheck,
  Layers,
  PenLine,
  Sparkles,
  X,
} from 'lucide-react';
import { db } from '../db/database';
import { createAssessment, updateScanItem, updateSettings } from '../db/repositories';
import { EmptyState } from '../components/EmptyState';
import { GuideToggleButton, PageGuide } from '../components/PageGuide';
import { FullPhotoZoomModal } from '../components/smart-scan/FullPhotoZoomModal';
import { ManualEntryTab } from '../components/smart-scan/ManualEntryTab';
import { OmrCaptureTab } from '../components/smart-scan/OmrCaptureTab';
import { QuickCreateAssessmentModal } from '../components/smart-scan/QuickCreateAssessmentModal';
import { ReviewSyncTab } from '../components/smart-scan/ReviewSyncTab';
import { SmartScanContextBar } from '../components/smart-scan/SmartScanContextBar';
import { VisionAiTab } from '../components/smart-scan/VisionAiTab';
import { useManualEntry } from '../components/smart-scan/hooks/useManualEntry';
import { useOmrCapture } from '../components/smart-scan/hooks/useOmrCapture';
import { useReviewQueue } from '../components/smart-scan/hooks/useReviewQueue';
import { useVisionAiScan } from '../components/smart-scan/hooks/useVisionAiScan';
import {
  QUARTERS,
  sortStudentsAlphabetically,
  type SmartScanTab,
  type ToastMessage,
} from '../components/smart-scan/smartScanHelpers';
import type {
  AnswerKey,
  Assessment,
  ClassSection,
  GradingProfile,
  Quarter,
  ScanQueueItem,
  Student,
  Submission,
} from '../types/models';

export function SmartScanPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();

  const routeState =
    (location.state as {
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
      [...(classScanQueueRaw ?? [])].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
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
    return (
      gradingProfiles.find((g) => g.id === activeClass.gradingProfileId) ??
      gradingProfiles[0] ??
      null
    );
  }, [activeClass, gradingProfiles]);

  // Orchestrator UI state
  const [activeTab, setActiveTab] = useState<SmartScanTab>(resolvedRequestedTab ?? 'capture');
  const [selectedAnswerKeyId, setSelectedAnswerKeyId] = useState<string>('');
  const [targetAssessmentId, setTargetAssessmentId] = useState<string>('');
  const [showCreateAssessment, setShowCreateAssessment] = useState(false);
  const [showZoomPhoto, setShowZoomPhoto] = useState(false);
  const [toast, setToast] = useState<ToastMessage | null>(null);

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

  const resolveDomainGroupId = useCallback(
    (key: AnswerKey | undefined, assessmentId: string | null): string | null => {
      if (key?.domainGroupId) return key.domainGroupId;
      if (assessmentId) {
        return quarterAssessments.find((a) => a.id === assessmentId)?.domainGroupId ?? null;
      }
      return null;
    },
    [quarterAssessments],
  );

  // Feature hooks
  const reviewQueue = useReviewQueue({
    classQueueItems,
    answerKeyMap,
    selectedAnswerKey,
    targetAssessmentId,
    resolveDomainGroupId,
    showToast,
  });

  const omrCapture = useOmrCapture({
    activeTab,
    activeClass,
    selectedAnswerKey,
    classStudents,
    targetAssessmentId,
    showToast,
  });

  const visionAi = useVisionAiScan({
    activeTab,
    activeClass,
    selectedAnswerKey,
    settings,
    classStudents,
    targetAssessmentId,
    setSelectedQueueItemId: reviewQueue.setSelectedQueueItemId,
    showToast,
  });

  const manualEntry = useManualEntry({
    selectedAnswerKey,
    selectedAnswerKeyId,
    targetAssessmentId,
    classStudents,
    classQueueItems,
    targetAssessmentSubmissions: targetAssessmentSubmissionsRaw ?? [],
    resolveDomainGroupId,
    showToast,
  });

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
          <SmartScanContextBar
            activeClasses={activeClasses}
            activeClass={activeClass}
            activeQuarter={activeQuarter}
            classQuarterAnswerKeys={classQuarterAnswerKeys}
            selectedAnswerKeyId={selectedAnswerKeyId}
            onSelectAnswerKey={setSelectedAnswerKeyId}
            quarterAssessments={quarterAssessments}
            targetAssessmentId={targetAssessmentId}
            onSelectTargetAssessment={(id) => {
              setTargetAssessmentId(id);
              manualEntry.setManualError(null);
            }}
            activeGradingProfile={activeGradingProfile}
            onOpenCreateAssessment={() => setShowCreateAssessment(true)}
            onManageKeys={() => navigate('/answer-keys')}
          />

          {/* Workflow Tab Navigation */}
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
                  className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold tracking-wide uppercase ${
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
                  {reviewQueue.queueStats.total}
                </span>
                {reviewQueue.queueStats.needsReview > 0 && (
                  <span className="inline-flex items-center rounded-full bg-amber-100 px-1.5 py-0.5 text-[11px] font-bold tabular-nums text-[#D97706] dark:bg-amber-500/20 dark:text-[#F59E0B]">
                    {reviewQueue.queueStats.needsReview} flagged
                  </span>
                )}
              </button>
            </div>

            {activeTab !== 'review' && reviewQueue.queueStats.total > 0 && (
              <button
                type="button"
                onClick={() => setActiveTab('review')}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-200/75 bg-white px-4 py-2 text-sm font-semibold text-[#0038A8] transition-colors hover:bg-[#EFF6FF] dark:border-white/[0.08] dark:bg-[#18181B]/95 dark:text-[#38BDF8] dark:hover:bg-white/[0.06]"
              >
                <span>Open Review Queue ({reviewQueue.queueStats.total})</span>
              </button>
            )}
          </div>

          {activeTab === 'capture' && (
            <OmrCaptureTab
              activeClass={activeClass}
              activeQuarter={activeQuarter}
              selectedAnswerKey={selectedAnswerKey}
              otherQuarterKeyCount={otherQuarterKeyCount}
              studentCount={classStudents.length}
              videoRef={omrCapture.videoRef}
              cameraEnabled={omrCapture.cameraEnabled}
              onToggleCamera={() => omrCapture.setCameraEnabled((prev) => !prev)}
              onEnableCamera={() => omrCapture.setCameraEnabled(true)}
              cameraState={omrCapture.cameraState}
              cameraError={omrCapture.cameraError}
              snapping={omrCapture.snapping}
              batchProgress={omrCapture.batchProgress}
              onRetryCamera={() => void omrCapture.startCamera()}
              onSnapPaper={() => void omrCapture.handleSnapPaper()}
              onUploadPhotos={(e) => void omrCapture.handleUploadPhotos(e)}
              queueStats={reviewQueue.queueStats}
              onOpenReview={() => setActiveTab('review')}
              onCreateAnswerKey={() => navigate('/answer-keys')}
            />
          )}

          {activeTab === 'vision' && (
            <VisionAiTab
              activeClass={activeClass}
              activeQuarter={activeQuarter}
              selectedAnswerKey={selectedAnswerKey}
              settings={settings}
              classStudents={classStudents}
              aiVisionReady={visionAi.aiVisionReady}
              aiVisionDisabledReason={visionAi.aiVisionDisabledReason}
              visionError={visionAi.visionError}
              visionErrorRef={visionAi.visionErrorRef}
              visionPhotos={visionAi.visionPhotos}
              safeVisionIndex={visionAi.safeVisionIndex}
              activeVisionPhoto={visionAi.activeVisionPhoto}
              activeVisionMaskPercent={visionAi.activeVisionMaskPercent}
              visionMaskPercent={visionAi.visionMaskPercent}
              visionMaskedPreviewUrl={visionAi.visionMaskedPreviewUrl}
              visionStudentId={visionAi.visionStudentId}
              visionScanning={visionAi.visionScanning}
              visionProgress={visionAi.visionProgress}
              visionVideoRef={visionAi.visionVideoRef}
              visionCameraOpen={visionAi.visionCameraOpen}
              visionCameraState={visionAi.visionCameraState}
              visionCameraError={visionAi.visionCameraError}
              visionCameraPaneRef={visionAi.visionCameraPaneRef}
              queueTotal={reviewQueue.queueStats.total}
              onCreateAnswerKey={() => navigate('/answer-keys')}
              onConfigureAi={() => navigate('/settings?tab=ai')}
              onUseOfflineOmr={() => setActiveTab('capture')}
              onOpenReview={() => setActiveTab('review')}
              onVisionFilesSelected={(e) => void visionAi.handleVisionFilesSelected(e)}
              onToggleVisionCamera={() => {
                visionAi.setVisionError(null);
                visionAi.setVisionCameraError(null);
                visionAi.setVisionCameraOpen((prev) => !prev);
              }}
              onCloseVisionCamera={() => visionAi.setVisionCameraOpen(false)}
              onCaptureVisionFrame={visionAi.handleCaptureVisionFrame}
              onSetActiveVisionMask={visionAi.handleSetActiveVisionMask}
              onApplyMaskToAllPhotos={visionAi.handleApplyMaskToAllPhotos}
              onSelectVisionIndex={visionAi.setVisionActiveIndex}
              onRemoveVisionPhoto={visionAi.handleRemoveVisionPhoto}
              onClearAllPhotos={() => {
                visionAi.setVisionPhotos([]);
                visionAi.setVisionActiveIndex(0);
              }}
              onSelectVisionStudentId={visionAi.setVisionStudentId}
              onRunVisionScan={() => void visionAi.handleRunVisionScan()}
            />
          )}

          {activeTab === 'manual' && (
            <ManualEntryTab
              activeClass={activeClass}
              activeQuarter={activeQuarter}
              selectedAnswerKey={selectedAnswerKey}
              otherQuarterKeyCount={otherQuarterKeyCount}
              targetAssessmentId={targetAssessmentId}
              classStudents={classStudents}
              ungradedStudents={manualEntry.ungradedStudents}
              submissionByStudentId={manualEntry.submissionByStudentId}
              queuedByStudentId={manualEntry.queuedByStudentId}
              manualStudentId={manualEntry.manualStudentId}
              manualQuickText={manualEntry.manualQuickText}
              manualError={manualEntry.manualError}
              manualErrorRef={manualEntry.manualErrorRef}
              manualSaving={manualEntry.manualSaving}
              manualGraded={manualEntry.manualGraded}
              manualPercent={manualEntry.manualPercent}
              manualKeyItemMap={manualEntry.manualKeyItemMap}
              onCreateAnswerKey={() => navigate('/answer-keys')}
              onDismissError={() => manualEntry.setManualError(null)}
              onSelectStudentId={(id) => {
                manualEntry.setManualStudentId(id);
                manualEntry.setManualError(null);
              }}
              onSelectNextUngraded={manualEntry.handleSelectNextUngraded}
              onQuickTextChange={manualEntry.setManualQuickText}
              onApplyQuickString={manualEntry.handleApplyManualQuickString}
              onManualItemAnswer={manualEntry.handleManualItemAnswer}
              onSaveManualEntry={(mode) => void manualEntry.handleSaveManualEntry(mode)}
              onClearManualAnswers={manualEntry.handleClearManualAnswers}
            />
          )}

          {activeTab === 'review' && (
            <ReviewSyncTab
              activeClass={activeClass}
              activeGradingProfile={activeGradingProfile}
              classQueueItems={classQueueItems}
              classStudents={classStudents}
              quarterAssessments={quarterAssessments}
              answerKeyMap={answerKeyMap}
              targetAssessmentId={targetAssessmentId}
              selectedQueueItem={reviewQueue.selectedQueueItem}
              flaggedOnly={reviewQueue.flaggedOnly}
              syncingItemId={reviewQueue.syncingItemId}
              batchSyncing={reviewQueue.batchSyncing}
              confirmNeedsReviewSync={reviewQueue.confirmNeedsReviewSync}
              confirmSingleErrorSyncId={reviewQueue.confirmSingleErrorSyncId}
              batchBanner={reviewQueue.batchBanner}
              inspectorErrorBannerRef={reviewQueue.inspectorErrorBannerRef}
              batchErrorBannerRef={reviewQueue.batchErrorBannerRef}
              itemCardRefs={reviewQueue.itemCardRefs}
              paperInspectorRef={reviewQueue.paperInspectorRef}
              duplicateScanInfo={reviewQueue.duplicateScanInfo}
              queueStats={reviewQueue.queueStats}
              readySyncCandidates={reviewQueue.readySyncCandidates}
              needsReviewSyncCandidates={reviewQueue.needsReviewSyncCandidates}
              inspectorAnswerKey={reviewQueue.inspectorAnswerKey}
              inspectorKeyItemMap={reviewQueue.inspectorKeyItemMap}
              inspectorAnswers={reviewQueue.inspectorAnswers}
              onGoToCapture={() => setActiveTab('capture')}
              onSelectQueueItemId={reviewQueue.setSelectedQueueItemId}
              onToggleFlaggedOnly={() => reviewQueue.setFlaggedOnly((prev) => !prev)}
              onTriggerScrollToFirstFlagged={reviewQueue.triggerScrollToFirstFlagged}
              onDismissBatchBanner={() => reviewQueue.setBatchBanner(null)}
              onDismissNeedsReviewConfirm={() => reviewQueue.setConfirmNeedsReviewSync(false)}
              onDismissSingleErrorConfirm={() => reviewQueue.setConfirmSingleErrorSyncId(null)}
              onSyncAllReadyClick={reviewQueue.handleSyncAllReadyClick}
              onRunBatchSync={(items) => void reviewQueue.runBatchSync(items)}
              onSyncSingle={(item, force) => void reviewQueue.handleSyncSingle(item, force)}
              onOverrideItemAnswer={(item, num, ans, markReviewed) =>
                void reviewQueue.handleOverrideItemAnswer(item, num, ans, markReviewed)
              }
              onClearAllFlags={(item) => void reviewQueue.handleClearAllFlags(item)}
              onOpenCreateAssessment={() => setShowCreateAssessment(true)}
              onOpenZoomPhoto={() => setShowZoomPhoto(true)}
              showToast={showToast}
            />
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
            if (reviewQueue.selectedQueueItem && !reviewQueue.selectedQueueItem.assessmentId) {
              await updateScanItem(reviewQueue.selectedQueueItem.id, { assessmentId: created.id });
            }
            setShowCreateAssessment(false);
            showToast(`Created "${created.title}" in Class Record.`, 'success');
          }}
        />
      )}

      {/* Full Photo Zoom Modal */}
      {showZoomPhoto &&
        reviewQueue.selectedQueueItem &&
        reviewQueue.selectedQueueItem.imageDataUrl && (
          <FullPhotoZoomModal
            imageDataUrl={reviewQueue.selectedQueueItem.imageDataUrl}
            onClose={() => setShowZoomPhoto(false)}
          />
        )}
    </div>
  );
}

export default SmartScanPage;
