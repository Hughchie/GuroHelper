import { useEffect, useRef, useState } from 'react';
import { Maximize2 } from 'lucide-react';
import {
  OMR_PAGE_HEIGHT_MM,
  OMR_PAGE_WIDTH_MM,
  computeItemRowCropRect,
  computeOmrLayout,
} from '../../lib/omr';
import type { AnswerKey, OmrDetectedQuad } from '../../types/models';

export interface FlaggedRowCropProps {
  imageDataUrl: string;
  answerKey: AnswerKey;
  itemNumber: number;
  detectedQuad?: OmrDetectedQuad;
  onZoom: () => void;
}

export function FlaggedRowCrop({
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
