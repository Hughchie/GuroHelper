import React from 'react';
import { X } from 'lucide-react';
import type { Quarter } from '../../types/models';
import type { MelcPresetItem } from '../../lib/curriculum';
import { CARD_CLASS, TEXTAREA_CLASS } from './curriculumHelpers';

export interface BulkPasteMelcsModalProps {
  activeQuarter: Quarter;
  bulkRawText: string;
  bulkSkipDuplicates: boolean;
  importingBulk: boolean;
  bulkPreviewItems: MelcPresetItem[];
  bulkModalScrollRef: React.RefObject<HTMLDivElement | null>;
  onRawTextChange: (value: string) => void;
  onSkipDuplicatesChange: (checked: boolean) => void;
  onImport: () => void;
  onClose: () => void;
}

export function BulkPasteMelcsModal({
  activeQuarter,
  bulkRawText,
  bulkSkipDuplicates,
  importingBulk,
  bulkPreviewItems,
  bulkModalScrollRef,
  onRawTextChange,
  onSkipDuplicatesChange,
  onImport,
  onClose,
}: BulkPasteMelcsModalProps) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-3 backdrop-blur-xs sm:p-4 dark:bg-black/70"
      role="dialog"
      aria-modal="true"
      aria-labelledby="bulk-melcs-modal-title"
    >
      <div
        ref={bulkModalScrollRef}
        className={`${CARD_CLASS} max-h-[92dvh] w-full max-w-2xl overflow-y-auto overscroll-y-contain p-4 sm:p-6`}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2
              id="bulk-melcs-modal-title"
              className="text-lg font-bold text-[#0F2B5B] dark:text-[#F4F4F5]"
            >
              Bulk Paste MELCs (Term {activeQuarter})
            </h2>
            <p className="mt-0.5 text-xs text-slate-600 dark:text-[#A1A1AA]">
              Supports <code className="font-mono">CODE | Description | Week | Domain</code>,{' '}
              <code className="font-mono">CODE - Description</code>, tab-separated, or 1
              description per line.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:text-[#A1A1AA] dark:hover:bg-white/[0.06]"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-4 space-y-4">
          <div>
            <label
              htmlFor="bulk-melcs-textarea"
              className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-zinc-200"
            >
              Paste Competencies
            </label>
            <textarea
              id="bulk-melcs-textarea"
              rows={6}
              value={bulkRawText}
              onChange={(e) => onRawTextChange(e.target.value)}
              placeholder={`M7NS-Ia-1 | Illustrates well-defined sets | Week 1 | Number Sense\nM7NS-Ib-1 - Represents the absolute value of a number on a number line\nPerform fundamental operations on integers`}
              className={`${TEXTAREA_CLASS} font-mono text-xs`}
            />
          </div>

          <label className="flex cursor-pointer items-center gap-2.5 text-xs font-medium text-slate-700 dark:text-zinc-200">
            <input
              type="checkbox"
              checked={bulkSkipDuplicates}
              onChange={(e) => onSkipDuplicatesChange(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-[#0038A8] focus:ring-[#0038A8]"
            />
            Skip MELCs whose code already exists in Term {activeQuarter}
          </label>

          {/* Live Preview */}
          <div className="rounded-xl border border-slate-200/75 bg-slate-50/75 p-3.5 dark:border-white/[0.07] dark:bg-[#111114]">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wide text-slate-600 dark:text-[#A1A1AA]">
                Live Preview
              </span>
              <span className="text-xs font-semibold tabular-nums text-[#0038A8] dark:text-[#38BDF8]">
                {bulkPreviewItems.length} parsed
              </span>
            </div>

            {bulkPreviewItems.length === 0 ? (
              <p className="mt-2 text-xs text-slate-500 dark:text-[#A1A1AA]">
                Paste one or more lines above to preview parsed MELC codes, descriptions,
                weeks, and domains.
              </p>
            ) : (
              <div className="mt-2.5 max-h-52 space-y-2 overflow-y-auto pr-1">
                {bulkPreviewItems.map((item, idx) => (
                  <div
                    key={`${item.code}-${idx}`}
                    className="rounded-lg border border-slate-200/70 bg-white p-2.5 text-xs dark:border-white/[0.06] dark:bg-[#18181B]"
                  >
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded bg-[#EFF6FF] px-2 py-0.5 font-bold text-[#0038A8] dark:bg-[#38BDF8]/15 dark:text-[#38BDF8]">
                        {item.code}
                      </span>
                      {item.weekLabel && (
                        <span className="rounded bg-amber-50 px-2 py-0.5 font-medium text-[#D97706] dark:bg-[#F59E0B]/15 dark:text-[#F59E0B]">
                          {item.weekLabel}
                        </span>
                      )}
                      {item.domain && (
                        <span className="rounded bg-slate-100 px-2 py-0.5 text-slate-600 dark:bg-white/[0.08] dark:text-zinc-300">
                          {item.domain}
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-slate-800 dark:text-[#F4F4F5]">{item.title}</p>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] rounded-xl border border-slate-200/80 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-white/[0.09] dark:bg-[#111114] dark:text-zinc-200 dark:hover:bg-white/[0.06]"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={importingBulk || bulkPreviewItems.length === 0}
              onClick={onImport}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#0038A8] px-4 text-sm font-semibold text-white hover:bg-[#0F2B5B] disabled:opacity-50 dark:bg-[#009BDE] dark:hover:bg-[#0284C7]"
            >
              {importingBulk
                ? 'Importing...'
                : `Import ${bulkPreviewItems.length} MELC${bulkPreviewItems.length === 1 ? '' : 's'}`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
