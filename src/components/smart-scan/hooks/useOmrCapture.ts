import React, { useCallback, useEffect, useRef, useState } from 'react';
import { enqueueScanItem } from '../../../db/repositories';
import { scanImageSourceToOmr } from '../../../lib/omr';
import type { AnswerKey, ClassSection, ScanQueueItem, Student } from '../../../types/models';
import type { SmartScanTab, ToastMessage } from '../smartScanHelpers';

export interface UseOmrCaptureParams {
  activeTab: SmartScanTab;
  activeClass: ClassSection | null;
  selectedAnswerKey: AnswerKey | null;
  classStudents: Student[];
  targetAssessmentId: string;
  showToast: (text: string, tone?: ToastMessage['tone']) => void;
}

export function useOmrCapture({
  activeTab,
  activeClass,
  selectedAnswerKey,
  classStudents,
  targetAssessmentId,
  showToast,
}: UseOmrCaptureParams) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [cameraEnabled, setCameraEnabled] = useState(false);
  const [cameraState, setCameraState] = useState<'idle' | 'starting' | 'active' | 'error'>('idle');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [snapping, setSnapping] = useState(false);
  const [batchProgress, setBatchProgress] = useState<{ done: number; total: number } | null>(null);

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
      showToast(
        parts.join(' · '),
        flaggedPapers > 0 || failedCount > 0 ? 'warning' : 'success',
      );
    }
  };

  return {
    videoRef,
    cameraEnabled,
    setCameraEnabled,
    cameraState,
    cameraError,
    snapping,
    batchProgress,
    startCamera,
    handleSnapPaper,
    handleUploadPhotos,
  };
}
