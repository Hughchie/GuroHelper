import React, { useEffect, useRef, useState } from 'react';
import { AlertCircle, Loader2, X } from 'lucide-react';
import { GMRC_DOMAIN_GROUPS } from '../../lib/grading';
import type { GmrcDomainGroupType, GradingCategory } from '../../types/models';
import { getTodayIsoDate, scrollToElement } from './answerKeysHelpers';

export interface QuickAssessmentModalProps {
  categories: GradingCategory[];
  isGmrc: boolean;
  initialTitle: string;
  initialTotalPoints: number;
  onSave: (data: {
    categoryId: string;
    title: string;
    date: string;
    totalPoints: number;
    gmrcGroupType?: GmrcDomainGroupType;
  }) => Promise<void>;
  onClose: () => void;
}

export function QuickAssessmentModal({
  categories,
  isGmrc,
  initialTitle,
  initialTotalPoints,
  onSave,
  onClose,
}: QuickAssessmentModalProps) {
  const [categoryId, setCategoryId] = useState(
    isGmrc ? 'group:ww' : (categories[0]?.id ?? ''),
  );
  const [title, setTitle] = useState(initialTitle);
  const [date, setDate] = useState(getTodayIsoDate());
  const [totalPoints, setTotalPoints] = useState(
    String(initialTotalPoints > 0 ? initialTotalPoints : 20),
  );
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
    const trimmedTitle = title.trim();
    const hps = Number(totalPoints);

    if (!categoryId) {
      setValidationError('Please select a grading category.');
      return;
    }
    if (!trimmedTitle) {
      setValidationError('Please enter an assessment title.');
      return;
    }
    if (!Number.isFinite(hps) || hps <= 0) {
      setValidationError('Highest Possible Score (HPS) must be greater than 0.');
      return;
    }

    const gmrcGroupType: GmrcDomainGroupType | undefined =
      categoryId === 'group:ww'
        ? 'ww'
        : categoryId === 'group:pt'
          ? 'pt'
          : undefined;

    setSaving(true);
    try {
      await onSave({
        categoryId: gmrcGroupType ? GMRC_DOMAIN_GROUPS[gmrcGroupType][0].id : categoryId,
        title: trimmedTitle,
        date: date || getTodayIsoDate(),
        totalPoints: hps,
        gmrcGroupType,
      });
    } catch (err) {
      setValidationError(err instanceof Error ? err.message : 'Unable to create assessment.');
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4 backdrop-blur-xs dark:bg-black/70"
      role="dialog"
      aria-modal="true"
      aria-labelledby="quick-assessment-modal-title"
    >
      <div className="w-full max-w-md rounded-2xl border border-slate-200/65 bg-white p-6 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_6px_20px_-6px_rgba(15,23,42,0.05)] dark:border-white/[0.07] dark:bg-[#18181B]/95 dark:shadow-[0_1px_2px_rgba(0,0,0,0.45),0_10px_28px_-10px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.04)]">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2
              id="quick-assessment-modal-title"
              className="text-lg font-bold text-[#0F2B5B] dark:text-[#F4F4F5]"
            >
              Create Assessment &amp; Link
            </h2>
            <p className="mt-1 text-xs text-slate-600 dark:text-[#A1A1AA]">
              Adds a new column to your Class Record and links it to this Answer Key.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 hover:text-slate-700 dark:text-[#A1A1AA] dark:hover:bg-white/[0.06] dark:hover:text-[#F4F4F5]"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          {error && (
            <div
              ref={modalErrorRef}
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-[#CE1126] dark:border-red-500/30 dark:bg-red-950/35 dark:text-[#F87171]"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          <div>
            <label
              htmlFor="qa-category"
              className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-zinc-200"
            >
              Grading Category
            </label>
            <select
              id="qa-category"
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              className="min-h-[44px] w-full rounded-xl border border-slate-200/80 bg-white px-3 text-sm text-slate-900 focus:border-[#0038A8] focus:outline-none focus:ring-2 focus:ring-[#0038A8]/20 dark:border-white/[0.09] dark:bg-[#111114] dark:text-[#F4F4F5] dark:focus:border-[#38BDF8]/60 dark:focus:ring-[#38BDF8]/20"
            >
              {isGmrc ? (
                <>
                  <option value="group:ww">
                    WW — Written Work (Cognitive &amp; Affective, 20%)
                  </option>
                  <option value="group:pt">
                    PT — Performance Task (Cog, Aff &amp; Beh, 50%)
                  </option>
                  {categories
                    .filter((c) => c.id === 'ex')
                    .map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.code} — {cat.name} ({cat.weight}%)
                      </option>
                    ))}
                </>
              ) : (
                categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.code} — {cat.name} ({cat.weight}%)
                  </option>
                ))
              )}
            </select>
          </div>

          <div>
            <label
              htmlFor="qa-title"
              className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-zinc-200"
            >
              Assessment Title
            </label>
            <input
              id="qa-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., WW #1: Algebraic Expressions"
              className="min-h-[44px] w-full rounded-xl border border-slate-200/80 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0038A8] focus:outline-none focus:ring-2 focus:ring-[#0038A8]/20 dark:border-white/[0.09] dark:bg-[#111114] dark:text-[#F4F4F5] dark:placeholder:text-zinc-500 dark:focus:border-[#38BDF8]/60 dark:focus:ring-[#38BDF8]/20"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="qa-hps"
                className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-zinc-200"
              >
                Total Points (HPS)
              </label>
              <input
                id="qa-hps"
                type="number"
                min={1}
                step="any"
                value={totalPoints}
                onChange={(e) => setTotalPoints(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-slate-200/80 bg-white px-3 text-sm tabular-nums text-slate-900 focus:border-[#0038A8] focus:outline-none focus:ring-2 focus:ring-[#0038A8]/20 dark:border-white/[0.09] dark:bg-[#111114] dark:text-[#F4F4F5] dark:focus:border-[#38BDF8]/60 dark:focus:ring-[#38BDF8]/20"
              />
            </div>
            <div>
              <label
                htmlFor="qa-date"
                className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-zinc-200"
              >
                Date
              </label>
              <input
                id="qa-date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-slate-200/80 bg-white px-3 text-sm tabular-nums text-slate-900 focus:border-[#0038A8] focus:outline-none focus:ring-2 focus:ring-[#0038A8]/20 dark:border-white/[0.09] dark:bg-[#111114] dark:text-[#F4F4F5] dark:focus:border-[#38BDF8]/60 dark:focus:ring-[#38BDF8]/20"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2.5 border-t border-slate-200/60 pt-4 dark:border-white/[0.06]">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] rounded-xl border border-slate-200/80 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-white/[0.09] dark:bg-[#111114] dark:text-zinc-200 dark:hover:bg-white/[0.06]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#0038A8] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0F2B5B] disabled:opacity-60 dark:bg-[#009BDE] dark:hover:bg-[#0284C7]"
            >
              {saving ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  Creating...
                </>
              ) : (
                'Create & Link'
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
