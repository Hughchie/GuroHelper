import { X } from 'lucide-react';

export interface FullPhotoZoomModalProps {
  imageDataUrl: string;
  onClose: () => void;
}

export function FullPhotoZoomModal({ imageDataUrl, onClose }: FullPhotoZoomModalProps) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-3 backdrop-blur-xs sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Zoomed scanned sheet preview"
      onClick={onClose}
    >
      <div
        className="relative max-h-[90dvh] max-w-3xl overflow-hidden rounded-2xl border border-white/15 bg-[#18181B] p-2 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          className="absolute top-3 right-3 z-10 inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl bg-black/70 text-white hover:bg-black"
          aria-label="Close zoomed preview"
        >
          <X className="h-5 w-5" />
        </button>
        <img
          src={imageDataUrl}
          alt="Full scanned OMR sheet"
          className="max-h-[84dvh] w-auto rounded-xl object-contain"
        />
      </div>
    </div>
  );
}
