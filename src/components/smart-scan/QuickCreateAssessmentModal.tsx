import React, { useEffect, useRef, useState } from 'react';
import { AlertCircle, Loader2, X } from 'lucide-react';
import type { GradingCategory, Quarter } from '../../types/models';
import { INPUT_CLASS, getTodayIsoDate, scrollToElement } from './smartScanHelpers';

export interface QuickCreateAssessmentModalProps {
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

export function QuickCreateAssessmentModal({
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
