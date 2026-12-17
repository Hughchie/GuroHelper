import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  getAiDisabledReason,
  isAiReady,
  maskImageHeaderDataUrl,
  scanHandwrittenPaperWithVisionAi,
} from '../../../lib/ai';
import { enqueueScanItem } from '../../../db/repositories';
import { useAutoScrollIntoView } from '../../../lib/hooks/useAutoScrollIntoView';
import type { AnswerKey, AppSettings, ClassSection, Student } from '../../../types/models';
import {
  scrollToElement,
  type SmartScanTab,
  type ToastMessage,
  type VisionPhotoItem,
} from '../smartScanHelpers';

export interface UseVisionAiScanParams {
  activeTab: SmartScanTab;
  activeClass: ClassSection | null;
  selectedAnswerKey: AnswerKey | null;
  settings: AppSettings | undefined;
  classStudents: Student[];
  targetAssessmentId: string;
  setSelectedQueueItemId: (id: string | null) => void;
  showToast: (text: string, tone?: ToastMessage['tone']) => void;
}

export function useVisionAiScan({
  activeTab,
  activeClass,
  selectedAnswerKey,
  settings,
  classStudents,
  targetAssessmentId,
  setSelectedQueueItemId,
  showToast,
}: UseVisionAiScanParams) {
  const visionErrorRef = useRef<HTMLDivElement | null>(null);
  const [visionPhotos, setVisionPhotos] = useState<VisionPhotoItem[]>([]);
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
  const [visionCameraState, setVisionCameraState] = useState<
    'idle' | 'starting' | 'active' | 'error'
  >('idle');
  const [visionCameraError, setVisionCameraError] = useState<string | null>(null);
  const visionCameraPaneRef = useAutoScrollIntoView<HTMLDivElement>(visionCameraOpen, {
    autoFocus: false,
    block: 'nearest',
  });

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
  }, [
    activeTab,
    visionCameraOpen,
    activeClass,
    selectedAnswerKey,
    startVisionCamera,
    stopVisionCameraStream,
  ]);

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
      const next = [
        ...prev,
        { name: `camera-${stamp}.jpg`, dataUrl, maskPercent: visionMaskPercent },
      ];
      setVisionActiveIndex(next.length - 1);
      return next;
    });
    setVisionCameraOpen(false);
    showToast(
      'Photo captured! Review the masked preview, then click Scan with Vision AI.',
      'success',
    );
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
    setVisionPhotos((prev) =>
      prev.map((photo) => ({ ...photo, maskPercent: activeVisionMaskPercent })),
    );
    showToast(
      `Applied ${activeVisionMaskPercent}% privacy header mask to all ${visionPhotos.length} photos.`,
      'success',
    );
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

    const loaded: VisionPhotoItem[] = [];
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
      setVisionError(
        'Please upload or capture at least one handwritten/regular paper photo first.',
      );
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

  return {
    visionErrorRef,
    visionPhotos,
    setVisionPhotos,
    visionActiveIndex,
    setVisionActiveIndex,
    visionMaskPercent,
    safeVisionIndex,
    activeVisionPhoto,
    activeVisionMaskPercent,
    visionMaskedPreviewUrl,
    visionStudentId,
    setVisionStudentId,
    visionScanning,
    visionProgress,
    visionError,
    setVisionError,
    visionVideoRef,
    visionCameraOpen,
    setVisionCameraOpen,
    visionCameraState,
    visionCameraError,
    setVisionCameraError,
    visionCameraPaneRef,
    aiVisionReady,
    aiVisionDisabledReason,
    startVisionCamera,
    handleCaptureVisionFrame,
    handleSetActiveVisionMask,
    handleApplyMaskToAllPhotos,
    handleRemoveVisionPhoto,
    handleVisionFilesSelected,
    handleRunVisionScan,
  };
}
