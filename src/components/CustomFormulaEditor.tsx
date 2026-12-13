import React, { useMemo, useState } from 'react';
import { useResetModalScroll } from '../lib/hooks/useAutoScrollIntoView';
import {
  AlertTriangle,
  Calculator,
  CheckCircle2,
  Plus,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  applyTransmutation,
  evaluateFormulaExpression,
  validateFormulaExpression,
} from '../lib/grading';
import type {
  GradeBracket,
  GradingCategory,
  GradingProfile,
} from '../types/models';

export interface CustomFormulaEditorValue {
  name: string;
  mode: 'weighted' | 'points' | 'expression';
  categories: GradingCategory[];
  formulaExpression?: string;
  transmutationMode: 'deped' | 'zero_based' | 'none' | 'custom';
  customBrackets?: GradeBracket[];
  passingGrade: number;
}

export interface CustomFormulaEditorProps {
  initialProfile?: Partial<GradingProfile> | null;
  isEditingExisting?: boolean;
  onSave: (data: CustomFormulaEditorValue) => Promise<void> | void;
  onCancel: () => void;
}

const COLOR_PRESETS = [
  { label: 'Royal Blue', hex: '#0038A8' },
  { label: 'Emerald', hex: '#15803D' },
  { label: 'Sun Gold', hex: '#D97706' },
  { label: 'Purple', hex: '#7C3AED' },
  { label: 'Teal', hex: '#0D9488' },
  { label: 'Crimson', hex: '#CE1126' },
];

const DEFAULT_CATEGORIES: GradingCategory[] = [
  { id: 'cat-ww', code: 'WW', name: 'Written Works', weight: 20, color: '#0038A8' },
  { id: 'cat-pt', code: 'PT', name: 'Performance Tasks', weight: 50, color: '#15803D' },
  { id: 'cat-te', code: 'TE', name: 'Term Exam', weight: 30, color: '#D97706' },
];

const DEFAULT_CUSTOM_BRACKETS: GradeBracket[] = [
  { minScore: 95, transmutedGrade: 98 },
  { minScore: 90, transmutedGrade: 94 },
  { minScore: 85, transmutedGrade: 90 },
  { minScore: 80, transmutedGrade: 85 },
  { minScore: 75, transmutedGrade: 80 },
  { minScore: 60, transmutedGrade: 75 },
  { minScore: 0, transmutedGrade: 65 },
];

function cloneCategories(cats?: GradingCategory[]): GradingCategory[] {
  if (!cats || cats.length === 0) {
    return DEFAULT_CATEGORIES.map((c) => ({
      ...c,
      id: crypto.randomUUID(),
    }));
  }
  return cats.map((c) => ({
    ...c,
    id: c.id || crypto.randomUUID(),
  }));
}

export const CustomFormulaEditor: React.FC<CustomFormulaEditorProps> = ({
  initialProfile,
  isEditingExisting = false,
  onSave,
  onCancel,
}) => {
  const [name, setName] = useState<string>(
    initialProfile?.name
      ? isEditingExisting
        ? initialProfile.name
        : `${initialProfile.name} (Custom)`
      : 'My Custom Grading Formula'
  );
  const [mode, setMode] = useState<'weighted' | 'points' | 'expression'>(
    initialProfile?.mode ?? 'weighted'
  );
  const [categories, setCategories] = useState<GradingCategory[]>(() =>
    cloneCategories(initialProfile?.categories)
  );
  const [formulaExpression, setFormulaExpression] = useState<string>(() => {
    if (initialProfile?.formulaExpression) return initialProfile.formulaExpression;
    const cats = initialProfile?.categories ?? DEFAULT_CATEGORIES;
    return cats
      .map((c) => `(${c.code} * ${(c.weight / 100).toFixed(2)})`)
      .join(' + ');
  });
  const [transmutationMode, setTransmutationMode] = useState<
    'deped' | 'zero_based' | 'none' | 'custom'
  >(initialProfile?.transmutationMode ?? 'deped');
  const [customBrackets, setCustomBrackets] = useState<GradeBracket[]>(() => {
    if (initialProfile?.customBrackets && initialProfile.customBrackets.length > 0) {
      return [...initialProfile.customBrackets].sort((a, b) => b.minScore - a.minScore);
    }
    return DEFAULT_CUSTOM_BRACKETS.map((b) => ({ ...b }));
  });
  const [passingGrade, setPassingGrade] = useState<number>(
    initialProfile?.passingGrade ?? 75
  );

  const [sampleScores, setSampleScores] = useState<Record<string, number>>(() => {
    const initial: Record<string, number> = {};
    for (const c of initialProfile?.categories ?? DEFAULT_CATEGORIES) {
      initial[c.code.toUpperCase()] = 85;
    }
    return initial;
  });

  const [saving, setSaving] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const modalBodyRef = useResetModalScroll<HTMLFormElement>(
    true,
    initialProfile?.id ?? (isEditingExisting ? 'edit' : 'new'),
  );

  const totalWeight = useMemo(
    () => categories.reduce((sum, cat) => sum + (Number.isFinite(cat.weight) ? cat.weight : 0), 0),
    [categories]
  );

  const weightIsValid = Math.abs(totalWeight - 100) <= 0.01;

  const categoryCodes = useMemo(
    () => categories.map((c) => c.code.trim()).filter(Boolean),
    [categories]
  );

  const categoryValidation = useMemo(() => {
    if (categories.length === 0) {
      return 'Add at least one grading category.';
    }
    const seen = new Set<string>();
    for (const cat of categories) {
      const code = cat.code.trim();
      if (!code) return 'Every category must have a short code (e.g., WW, PT).';
      if (!/^[A-Za-z][A-Za-z0-9_]*$/.test(code)) {
        return `Category code "${code}" must start with a letter and contain only letters, numbers, or underscores.`;
      }
      const upper = code.toUpperCase();
      if (seen.has(upper)) {
        return `Duplicate category code "${upper}". Each code must be unique.`;
      }
      seen.add(upper);
      if (!cat.name.trim()) {
        return `Category "${upper}" must have a name.`;
      }
      if (mode === 'weighted' && (cat.weight < 0 || cat.weight > 100)) {
        return `Weight for "${upper}" must be between 0 and 100.`;
      }
    }
    return null;
  }, [categories, mode]);

  const expressionValidation = useMemo(() => {
    if (mode !== 'expression') return { valid: true as const };
    return validateFormulaExpression(formulaExpression, categoryCodes);
  }, [mode, formulaExpression, categoryCodes]);

  const samplePreview = useMemo(() => {
    const vars: Record<string, number> = {};
    for (const cat of categories) {
      const key = cat.code.trim().toUpperCase();
      if (key) {
        vars[key] = sampleScores[key] ?? 85;
      }
    }

    let initialGrade: number | null = null;
    let evalError: string | null = null;

    if (mode === 'weighted') {
      initialGrade = categories.reduce((acc, cat) => {
        const key = cat.code.trim().toUpperCase();
        const ps = vars[key] ?? 85;
        return acc + (ps * (cat.weight || 0)) / 100;
      }, 0);
    } else if (mode === 'points') {
      const vals = categories.map((cat) => vars[cat.code.trim().toUpperCase()] ?? 85);
      initialGrade =
        vals.length > 0 ? vals.reduce((a, b) => a + b, 0) / vals.length : 0;
    } else {
      if (!expressionValidation.valid) {
        evalError = expressionValidation.error ?? 'Invalid formula expression';
      } else {
        try {
          initialGrade = evaluateFormulaExpression(formulaExpression, vars);
        } catch (err) {
          evalError = err instanceof Error ? err.message : 'Unable to evaluate formula';
        }
      }
    }

    if (initialGrade === null || !Number.isFinite(initialGrade)) {
      return { initialGrade: null, transmutedGrade: null, error: evalError };
    }

    const clampedInitial = Math.max(0, Math.min(100, initialGrade));
    const mockProfile: GradingProfile = {
      id: 'preview',
      createdAt: '',
      updatedAt: '',
      deletedAt: null,
      syncStatus: 'local',
      name,
      isPreset: false,
      mode,
      categories,
      formulaExpression,
      transmutationMode,
      customBrackets,
      passingGrade,
    };
    const transmutedGrade = applyTransmutation(clampedInitial, mockProfile);
    return {
      initialGrade: clampedInitial,
      transmutedGrade,
      error: null,
    };
  }, [
    categories,
    sampleScores,
    mode,
    expressionValidation,
    formulaExpression,
    name,
    transmutationMode,
    customBrackets,
    passingGrade,
  ]);

  const handleAddCategory = () => {
    const idx = categories.length + 1;
    const color = COLOR_PRESETS[(idx - 1) % COLOR_PRESETS.length].hex;
    let candidate = `C${idx}`;
    const existing = new Set(categories.map((c) => c.code.toUpperCase()));
    let suffix = idx;
    while (existing.has(candidate)) {
      suffix += 1;
      candidate = `C${suffix}`;
    }
    setCategories((prev) => [
      ...prev,
      {
        id: crypto.randomUUID(),
        code: candidate,
        name: `Category ${idx}`,
        weight: 0,
        color,
      },
    ]);
    setSampleScores((prev) => ({ ...prev, [candidate]: 85 }));
  };

  const handleUpdateCategory = (
    id: string,
    patch: Partial<GradingCategory>
  ) => {
    setCategories((prev) =>
      prev.map((cat) => {
        if (cat.id !== id) return cat;
        const next = { ...cat, ...patch };
        if (patch.code !== undefined) {
          const oldKey = cat.code.trim().toUpperCase();
          const newKey = patch.code.trim().toUpperCase();
          if (newKey && oldKey !== newKey) {
            setSampleScores((scores) => {
              const copy = { ...scores };
              copy[newKey] = copy[oldKey] ?? 85;
              return copy;
            });
          }
        }
        return next;
      })
    );
  };

  const handleRemoveCategory = (id: string) => {
    if (categories.length <= 1) return;
    setCategories((prev) => prev.filter((c) => c.id !== id));
  };

  const handleAutoBalanceWeights = () => {
    if (categories.length === 0) return;
    const even = Math.floor((100 / categories.length) * 100) / 100;
    const remainder = Number((100 - even * (categories.length - 1)).toFixed(2));
    setCategories((prev) =>
      prev.map((cat, index) => ({
        ...cat,
        weight: index === 0 ? remainder : even,
      }))
    );
  };

  const handleInsertToken = (token: string) => {
    setFormulaExpression((prev) => {
      const trimmed = prev.trimEnd();
      if (!trimmed) return token;
      return `${trimmed} ${token}`;
    });
  };

  const handleAddBracket = () => {
    const lowest =
      customBrackets.length > 0
        ? Math.max(0, Math.min(...customBrackets.map((b) => b.minScore)) - 5)
        : 0;
    setCustomBrackets((prev) => [
      ...prev,
      { minScore: lowest, transmutedGrade: Math.max(60, lowest) },
    ]);
  };

  const handleUpdateBracket = (
    index: number,
    patch: Partial<GradeBracket>
  ) => {
    setCustomBrackets((prev) =>
      prev.map((b, i) => (i === index ? { ...b, ...patch } : b))
    );
  };

  const handleRemoveBracket = (index: number) => {
    if (customBrackets.length <= 1) return;
    setCustomBrackets((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    const trimmedName = name.trim();
    if (!trimmedName) {
      setSubmitError('Please enter a name for this grading formula.');
      return;
    }
    if (categoryValidation) {
      setSubmitError(categoryValidation);
      return;
    }
    if (mode === 'weighted' && !weightIsValid) {
      setSubmitError(
        `Category weights currently sum to ${totalWeight.toFixed(1)}%. They must equal 100% in Weighted Categories mode.`
      );
      return;
    }
    if (mode === 'expression' && !expressionValidation.valid) {
      setSubmitError(
        expressionValidation.error ?? 'Please fix the custom formula expression.'
      );
      return;
    }
    if (transmutationMode === 'custom' && customBrackets.length === 0) {
      setSubmitError('Add at least one custom grade bracket.');
      return;
    }
    if (!Number.isFinite(passingGrade) || passingGrade < 1 || passingGrade > 100) {
      setSubmitError('Passing grade must be between 1 and 100.');
      return;
    }

    const sanitizedCategories = categories.map((c) => ({
      ...c,
      code: c.code.trim().toUpperCase(),
      name: c.name.trim(),
      weight: Number(c.weight) || 0,
    }));

    const sortedBrackets =
      transmutationMode === 'custom'
        ? [...customBrackets]
            .map((b) => ({
              minScore: Number(b.minScore) || 0,
              transmutedGrade: Number(b.transmutedGrade) || 0,
            }))
            .sort((a, b) => b.minScore - a.minScore)
        : undefined;

    setSaving(true);
    try {
      await onSave({
        name: trimmedName,
        mode,
        categories: sanitizedCategories,
        formulaExpression:
          mode === 'expression' ? formulaExpression.trim() : undefined,
        transmutationMode,
        customBrackets: sortedBrackets,
        passingGrade: Number(passingGrade),
      });
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : 'Failed to save grading formula.'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-3 backdrop-blur-[2px] sm:p-6 dark:bg-black/75">
      <div className="flex max-h-[92dvh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-200/65 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04),0_6px_20px_-6px_rgba(15,23,42,0.05)] dark:border-white/[0.07] dark:bg-[#18181B]/95 dark:shadow-[0_1px_2px_rgba(0,0,0,0.45),0_10px_28px_-10px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.04)]">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200/60 bg-[#0F2B5B] px-5 py-4 text-white dark:border-white/[0.06] dark:bg-[#111114]/90">
          <div>
            <h2 className="text-lg font-semibold">
              {isEditingExisting ? 'Edit Grading Formula' : 'Create Custom Grading Formula'}
            </h2>
            <p className="text-xs text-blue-100 dark:text-[#A1A1AA]">
              Configure components, calculation mode, and score transmutation rules.
            </p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="flex h-10 w-10 items-center justify-center rounded-lg text-blue-100 transition hover:bg-white/10 hover:text-white"
            aria-label="Close formula editor"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form ref={modalBodyRef} onSubmit={handleSubmit} className="flex-1 space-y-6 overflow-y-auto overscroll-y-contain p-4 sm:p-5">
          {submitError && (
            <div className="flex items-start gap-2.5 rounded-xl border border-[#CE1126]/30 bg-[#FEF2F2] p-3.5 text-sm text-[#CE1126] dark:border-red-500/25 dark:bg-red-500/10 dark:text-[#F87171]">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{submitError}</span>
            </div>
          )}

          {/* Name + Passing Grade */}
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-zinc-200">
                Formula Name
              </label>
              <input
                type="text"
                autoFocus
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Grade 7 Science Custom"
                className="min-h-[44px] w-full rounded-lg border border-slate-300/75 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0038A8] focus:outline-none focus:ring-2 focus:ring-[#0038A8]/20 dark:border-white/[0.09] dark:bg-[#111114] dark:text-[#F4F4F5] dark:placeholder:text-zinc-500 dark:focus:border-[#38BDF8]/60 dark:focus:ring-[#38BDF8]/20"
                required
              />
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-zinc-200">
                Passing Grade
              </label>
              <input
                type="number"
                min={1}
                max={100}
                step="1"
                value={passingGrade}
                onChange={(e) => setPassingGrade(Number(e.target.value))}
                className="min-h-[44px] w-full rounded-lg border border-slate-300/75 bg-white px-3 py-2 text-sm tabular-nums text-slate-900 focus:border-[#0038A8] focus:outline-none focus:ring-2 focus:ring-[#0038A8]/20 dark:border-white/[0.09] dark:bg-[#111114] dark:text-[#F4F4F5] dark:focus:border-[#38BDF8]/60 dark:focus:ring-[#38BDF8]/20"
              />
            </div>
          </div>

          {/* Computation Mode */}
          <div>
            <label className="mb-2 block text-sm font-medium text-slate-700 dark:text-zinc-200">
              Grade Calculation Mode
            </label>
            <div className="grid gap-2.5 sm:grid-cols-3">
              {[
                {
                  id: 'weighted' as const,
                  title: 'Weighted Categories',
                  desc: 'Standard DepEd style (WW + PT + QA = 100%)',
                },
                {
                  id: 'points' as const,
                  title: 'Total Points',
                  desc: 'Sum of all earned scores divided by total HPS',
                },
                {
                  id: 'expression' as const,
                  title: 'Custom Expression',
                  desc: 'Write a math formula using category codes',
                },
              ].map((opt) => {
                const active = mode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setMode(opt.id)}
                    className={`min-h-[44px] rounded-xl border p-3 text-left transition ${
                      active
                        ? 'border-[#0038A8] bg-[#EFF6FF] ring-2 ring-[#0038A8]/20 dark:border-[#F59E0B] dark:bg-amber-500/10 dark:ring-[#F59E0B]/25'
                        : 'border-slate-200/60 bg-white hover:border-slate-300 hover:bg-slate-50 dark:border-white/[0.06] dark:bg-white/[0.03] dark:hover:border-white/[0.12] dark:hover:bg-white/[0.06]'
                    }`}
                  >
                    <div className="text-sm font-semibold text-slate-900 dark:text-[#F4F4F5]">
                      {opt.title}
                    </div>
                    <div className="mt-0.5 text-xs text-slate-600 dark:text-[#A1A1AA]">
                      {opt.desc}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Categories Builder */}
          <div className="rounded-xl border border-slate-200/60 bg-slate-50/70 p-4 dark:border-white/[0.06] dark:bg-[#111114]/90">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-[#F4F4F5]">
                  Grading Categories (Components)
                </h3>
                <p className="text-xs text-slate-600 dark:text-[#A1A1AA]">
                  Short codes like{' '}
                  <code className="rounded bg-slate-200 px-1 dark:bg-white/[0.06] dark:text-zinc-200">
                    WW
                  </code>
                  ,{' '}
                  <code className="rounded bg-slate-200 px-1 dark:bg-white/[0.06] dark:text-zinc-200">
                    PT
                  </code>
                  ,{' '}
                  <code className="rounded bg-slate-200 px-1 dark:bg-white/[0.06] dark:text-zinc-200">
                    QA
                  </code>{' '}
                  appear in your Class Record and formula expressions.
                </p>
              </div>
              <button
                type="button"
                onClick={handleAddCategory}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-[#0038A8] bg-white px-3 py-1.5 text-xs font-semibold text-[#0038A8] transition hover:bg-[#EFF6FF] dark:border-[#38BDF8]/40 dark:bg-[#38BDF8]/10 dark:text-[#38BDF8] dark:hover:bg-[#38BDF8]/20"
              >
                <Plus className="h-4 w-4" />
                Add Category
              </button>
            </div>

            <div className="space-y-2.5">
              {categories.map((cat) => (
                <div
                  key={cat.id}
                  className="grid grid-cols-1 gap-2 rounded-lg border border-slate-200/60 bg-white p-3 dark:border-white/[0.06] dark:bg-white/[0.03] sm:grid-cols-12 sm:items-center"
                >
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-[11px] font-medium text-slate-500 dark:text-[#A1A1AA] sm:hidden">
                      Code
                    </label>
                    <input
                      type="text"
                      value={cat.code}
                      onChange={(e) =>
                        handleUpdateCategory(cat.id, {
                          code: e.target.value.toUpperCase(),
                        })
                      }
                      maxLength={10}
                      placeholder="WW"
                      className="min-h-[44px] w-full rounded-lg border border-slate-300/75 bg-white px-2.5 py-1.5 text-sm font-semibold uppercase text-slate-900 focus:border-[#0038A8] focus:outline-none focus:ring-2 focus:ring-[#0038A8]/20 dark:border-white/[0.09] dark:bg-[#111114] dark:text-[#F4F4F5] dark:focus:border-[#38BDF8]/60 dark:focus:ring-[#38BDF8]/20"
                    />
                  </div>
                  <div className="sm:col-span-5">
                    <label className="mb-1 block text-[11px] font-medium text-slate-500 dark:text-[#A1A1AA] sm:hidden">
                      Category Name
                    </label>
                    <input
                      type="text"
                      value={cat.name}
                      onChange={(e) =>
                        handleUpdateCategory(cat.id, { name: e.target.value })
                      }
                      placeholder="Written Works"
                      className="min-h-[44px] w-full rounded-lg border border-slate-300/75 bg-white px-2.5 py-1.5 text-sm text-slate-900 focus:border-[#0038A8] focus:outline-none focus:ring-2 focus:ring-[#0038A8]/20 dark:border-white/[0.09] dark:bg-[#111114] dark:text-[#F4F4F5] dark:focus:border-[#38BDF8]/60 dark:focus:ring-[#38BDF8]/20"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-[11px] font-medium text-slate-500 dark:text-[#A1A1AA] sm:hidden">
                      Weight %
                    </label>
                    <div className="relative">
                      <input
                        type="number"
                        min={0}
                        max={100}
                        step="0.5"
                        disabled={mode !== 'weighted'}
                        value={cat.weight}
                        onChange={(e) =>
                          handleUpdateCategory(cat.id, {
                            weight: Number(e.target.value),
                          })
                        }
                        className="min-h-[44px] w-full rounded-lg border border-slate-300/75 bg-white px-2.5 py-1.5 pr-7 text-sm tabular-nums text-slate-900 disabled:bg-slate-100 disabled:text-slate-400 focus:border-[#0038A8] focus:outline-none focus:ring-2 focus:ring-[#0038A8]/20 dark:border-white/[0.09] dark:bg-[#111114] dark:text-[#F4F4F5] dark:focus:border-[#38BDF8]/60 dark:focus:ring-[#38BDF8]/20 dark:disabled:bg-white/[0.02] dark:disabled:text-zinc-600"
                      />
                      <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-slate-400">
                        %
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-2 sm:col-span-3 sm:justify-end">
                    <div className="flex items-center gap-1">
                      {COLOR_PRESETS.map((preset) => (
                        <button
                          key={preset.hex}
                          type="button"
                          onClick={() =>
                            handleUpdateCategory(cat.id, { color: preset.hex })
                          }
                          title={preset.label}
                          aria-label={`Set color ${preset.label}`}
                          className={`h-6 w-6 rounded-full border-2 transition ${
                            cat.color === preset.hex
                              ? 'scale-110 border-slate-900 dark:border-white'
                              : 'border-transparent opacity-75 hover:opacity-100'
                          }`}
                          style={{ backgroundColor: preset.hex }}
                        />
                      ))}
                    </div>
                    <button
                      type="button"
                      disabled={categories.length <= 1}
                      onClick={() => handleRemoveCategory(cat.id)}
                      className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-400 transition hover:bg-red-50 hover:text-[#CE1126] disabled:cursor-not-allowed disabled:opacity-40 dark:hover:bg-red-500/15 dark:hover:text-[#F87171]"
                      title="Remove category"
                      aria-label={`Remove ${cat.name}`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {mode === 'weighted' && (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200/60 bg-white px-3 py-2 text-xs dark:border-white/[0.06] dark:bg-white/[0.03]">
                <div className="flex items-center gap-2">
                  {weightIsValid ? (
                    <CheckCircle2 className="h-4 w-4 text-[#15803D] dark:text-[#10B981]" />
                  ) : (
                    <AlertTriangle className="h-4 w-4 text-[#D97706] dark:text-[#F59E0B]" />
                  )}
                  <span
                    className={`font-semibold tabular-nums ${
                      weightIsValid
                        ? 'text-[#15803D] dark:text-[#10B981]'
                        : 'text-[#D97706] dark:text-[#F59E0B]'
                    }`}
                  >
                    Total Weight: {totalWeight.toFixed(1)}%{' '}
                    {weightIsValid ? '(Valid: 100%)' : '(Must equal 100%)'}
                  </span>
                </div>
                {!weightIsValid && (
                  <button
                    type="button"
                    onClick={handleAutoBalanceWeights}
                    className="rounded-md bg-amber-50 px-2.5 py-1 font-medium text-amber-800 hover:bg-amber-100 dark:bg-amber-500/15 dark:text-[#F59E0B] dark:hover:bg-amber-500/25"
                  >
                    Auto-balance to 100%
                  </button>
                )}
              </div>
            )}

            {mode === 'points' && (
              <p className="mt-3 rounded-lg border border-blue-100 bg-[#EFF6FF] px-3 py-2 text-xs text-slate-700 dark:border-[#38BDF8]/20 dark:bg-[#38BDF8]/10 dark:text-zinc-300">
                In <strong>Total Points</strong> mode, category weights are ignored. Initial Grade = (Total Earned Points ÷ Total Highest Possible Score) × 100.
              </p>
            )}

            {categoryValidation && (
              <p className="mt-2 text-xs font-medium text-[#CE1126] dark:text-[#F87171]">
                {categoryValidation}
              </p>
            )}
          </div>

          {/* Custom Formula Expression + Live Preview */}
          {mode === 'expression' && (
            <div className="space-y-4 rounded-xl border border-blue-200/80 bg-[#EFF6FF]/60 p-4 dark:border-[#38BDF8]/20 dark:bg-[#38BDF8]/[0.06]">
              <div>
                <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                  <label className="text-sm font-semibold text-slate-900 dark:text-[#F4F4F5]">
                    Formula Expression
                  </label>
                  <span className="text-xs text-slate-600 dark:text-[#A1A1AA]">
                    Variables represent each category&apos;s Percentage Score (0–100)
                  </span>
                </div>
                <input
                  type="text"
                  value={formulaExpression}
                  onChange={(e) => setFormulaExpression(e.target.value)}
                  placeholder="e.g., (WW * 0.30) + (PT * 0.50) + (QA * 0.20)"
                  className="min-h-[44px] w-full rounded-lg border border-slate-300/75 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-[#0038A8] focus:outline-none focus:ring-2 focus:ring-[#0038A8]/20 dark:border-white/[0.09] dark:bg-[#111114] dark:text-[#F4F4F5] dark:focus:border-[#38BDF8]/60 dark:focus:ring-[#38BDF8]/20"
                />

                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  <span className="text-xs font-medium text-slate-600 dark:text-[#A1A1AA]">
                    Insert:
                  </span>
                  {categoryCodes.map((code) => (
                    <button
                      key={code}
                      type="button"
                      onClick={() => handleInsertToken(code.toUpperCase())}
                      className="rounded-md border border-blue-200 bg-white px-2.5 py-1 text-xs font-semibold text-[#0038A8] hover:bg-blue-50 dark:border-[#38BDF8]/30 dark:bg-[#111114] dark:text-[#38BDF8] dark:hover:bg-[#38BDF8]/15"
                    >
                      {code.toUpperCase()}
                    </button>
                  ))}
                  {['+', '-', '*', '/', '(', ')'].map((op) => (
                    <button
                      key={op}
                      type="button"
                      onClick={() => handleInsertToken(op)}
                      className="rounded-md border border-slate-200/75 bg-white px-2.5 py-1 font-mono text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-white/[0.08] dark:bg-[#111114] dark:text-zinc-200 dark:hover:bg-white/[0.08]"
                    >
                      {op}
                    </button>
                  ))}
                </div>

                <div className="mt-2 flex items-center gap-2 text-xs">
                  {expressionValidation.valid ? (
                    <span className="inline-flex items-center gap-1 font-medium text-[#15803D] dark:text-[#10B981]">
                      <CheckCircle2 className="h-4 w-4" />
                      Formula syntax and variables are valid.
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 font-medium text-[#CE1126] dark:text-[#F87171]">
                      <AlertTriangle className="h-4 w-4" />
                      {expressionValidation.error}
                    </span>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Transmutation Mode */}
          <div className="space-y-3 rounded-xl border border-slate-200/60 bg-white p-4 dark:border-white/[0.06] dark:bg-[#111114]/90">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-[#F4F4F5]">
                Grade Transmutation
              </h3>
              <p className="text-xs text-slate-600 dark:text-[#A1A1AA]">
                Choose how the Initial Grade (0–100) converts into the final Transmuted Grade on the report card.
              </p>
            </div>
            <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
              {[
                {
                  id: 'deped' as const,
                  title: 'DepEd Adjusted Table',
                  desc: 'DO 015, s. 2026 (SY 2026–2027 default, 70 → 75)',
                },
                {
                  id: 'zero_based' as const,
                  title: 'Zero-Based Grading',
                  desc: 'DO 015, s. 2026 (SY 2027–2028+, rounded IG, min 60)',
                },
                {
                  id: 'none' as const,
                  title: 'Direct Percentage',
                  desc: 'No transmutation (exact 2-decimal initial grade)',
                },
                {
                  id: 'custom' as const,
                  title: 'Custom Brackets',
                  desc: 'Define your own minimum score cutoffs',
                },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setTransmutationMode(opt.id)}
                  className={`min-h-[44px] rounded-xl border p-3 text-left transition ${
                    transmutationMode === opt.id
                      ? 'border-[#0038A8] bg-[#EFF6FF] ring-2 ring-[#0038A8]/20 dark:border-[#F59E0B] dark:bg-amber-500/10 dark:ring-[#F59E0B]/25'
                      : 'border-slate-200/60 bg-white hover:bg-slate-50 dark:border-white/[0.06] dark:bg-white/[0.03] dark:hover:bg-white/[0.06]'
                  }`}
                >
                  <div className="text-sm font-semibold text-slate-900 dark:text-[#F4F4F5]">
                    {opt.title}
                  </div>
                  <div className="mt-0.5 text-xs text-slate-600 dark:text-[#A1A1AA]">
                    {opt.desc}
                  </div>
                </button>
              ))}
            </div>

            {transmutationMode === 'custom' && (
              <div className="mt-3 space-y-2 rounded-lg border border-slate-200/60 bg-slate-50 p-3 dark:border-white/[0.06] dark:bg-white/[0.03]">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-700 dark:text-zinc-300">
                    Custom Grade Brackets (Initial Score ≥ Min → Transmuted)
                  </span>
                  <button
                    type="button"
                    onClick={handleAddBracket}
                    className="inline-flex items-center gap-1 rounded-md border border-[#0038A8] bg-white px-2.5 py-1 text-xs font-semibold text-[#0038A8] hover:bg-[#EFF6FF] dark:border-[#38BDF8]/40 dark:bg-[#111114] dark:text-[#38BDF8] dark:hover:bg-[#38BDF8]/15"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add Bracket
                  </button>
                </div>

                <div className="space-y-2">
                  {customBrackets.map((bracket, idx) => (
                    <div
                      key={idx}
                      className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-200/60 bg-white px-3 py-2 dark:border-white/[0.06] dark:bg-[#18181B]/95"
                    >
                      <span className="text-xs text-slate-600 dark:text-[#A1A1AA]">
                        If Initial ≥
                      </span>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        step="0.01"
                        value={bracket.minScore}
                        onChange={(e) =>
                          handleUpdateBracket(idx, {
                            minScore: Number(e.target.value),
                          })
                        }
                        className="min-h-[40px] w-24 rounded-md border border-slate-300/75 bg-white px-2 py-1 text-sm tabular-nums text-slate-900 focus:border-[#0038A8] focus:outline-none focus:ring-2 focus:ring-[#0038A8]/20 dark:border-white/[0.09] dark:bg-[#111114] dark:text-[#F4F4F5] dark:focus:border-[#38BDF8]/60 dark:focus:ring-[#38BDF8]/20"
                      />
                      <span className="text-xs text-slate-600 dark:text-[#A1A1AA]">
                        → Transmuted Grade:
                      </span>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        step="1"
                        value={bracket.transmutedGrade}
                        onChange={(e) =>
                          handleUpdateBracket(idx, {
                            transmutedGrade: Number(e.target.value),
                          })
                        }
                        className="min-h-[40px] w-24 rounded-md border border-slate-300/75 bg-white px-2 py-1 text-sm tabular-nums text-slate-900 focus:border-[#0038A8] focus:outline-none focus:ring-2 focus:ring-[#0038A8]/20 dark:border-white/[0.09] dark:bg-[#111114] dark:text-[#F4F4F5] dark:focus:border-[#38BDF8]/60 dark:focus:ring-[#38BDF8]/20"
                      />
                      <button
                        type="button"
                        disabled={customBrackets.length <= 1}
                        onClick={() => handleRemoveBracket(idx)}
                        className="ml-auto flex h-9 w-9 items-center justify-center rounded-md text-slate-400 hover:bg-red-50 hover:text-[#CE1126] disabled:opacity-40 dark:hover:bg-red-500/15 dark:hover:text-[#F87171]"
                        aria-label="Remove bracket"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Interactive Sample Score Preview Calculator */}
          <div className="rounded-xl border border-amber-200/80 bg-amber-50/60 p-4 dark:border-amber-500/20 dark:bg-amber-500/[0.06]">
            <div className="mb-3 flex items-center gap-2">
              <Calculator className="h-4 w-4 text-[#D97706] dark:text-[#F59E0B]" />
              <h3 className="text-sm font-semibold text-slate-900 dark:text-[#F4F4F5]">
                Sample Score Preview Calculator
              </h3>
              <span className="ml-auto inline-flex items-center gap-1 rounded-full border border-amber-200 bg-white px-2.5 py-0.5 text-[11px] font-medium text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-[#F59E0B]">
                <Sparkles className="h-3 w-3" />
                Live Test
              </span>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              {categories.map((cat) => {
                const key = cat.code.trim().toUpperCase();
                return (
                  <div
                    key={cat.id}
                    className="rounded-lg border border-amber-200/80 bg-white p-2.5 dark:border-white/[0.06] dark:bg-[#111114]/90"
                  >
                    <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-zinc-300">
                      {key || 'CAT'} Percentage Score (%)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      step="0.5"
                      value={sampleScores[key] ?? 85}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        if (key) {
                          setSampleScores((prev) => ({
                            ...prev,
                            [key]: Number.isFinite(val) ? val : 0,
                          }));
                        }
                      }}
                      className="min-h-[40px] w-full rounded-md border border-slate-300/75 bg-white px-2.5 py-1 text-sm tabular-nums text-slate-900 focus:border-[#0038A8] focus:outline-none focus:ring-2 focus:ring-[#0038A8]/20 dark:border-white/[0.09] dark:bg-[#18181B] dark:text-[#F4F4F5] dark:focus:border-[#38BDF8]/60 dark:focus:ring-[#38BDF8]/20"
                    />
                  </div>
                );
              })}
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-4 rounded-lg border border-amber-200/80 bg-white px-4 py-3 dark:border-white/[0.06] dark:bg-[#111114]/90">
              {samplePreview.error ? (
                <span className="text-xs font-medium text-[#CE1126] dark:text-[#F87171]">
                  Preview error: {samplePreview.error}
                </span>
              ) : (
                <>
                  <div>
                    <div className="text-[11px] uppercase tracking-wide text-slate-500 dark:text-[#A1A1AA]">
                      Initial Grade
                    </div>
                    <div className="text-lg font-bold tabular-nums text-slate-900 dark:text-[#F4F4F5]">
                      {samplePreview.initialGrade !== null
                        ? samplePreview.initialGrade.toFixed(2)
                        : '—'}
                    </div>
                  </div>
                  <div className="h-8 w-px bg-slate-200 dark:bg-white/[0.08]" />
                  <div>
                    <div className="text-[11px] uppercase tracking-wide text-slate-500 dark:text-[#A1A1AA]">
                      Transmuted Grade
                    </div>
                    <div
                      className={`text-lg font-bold tabular-nums ${
                        samplePreview.transmutedGrade !== null &&
                        samplePreview.transmutedGrade < passingGrade
                          ? 'text-[#CE1126] dark:text-[#F87171]'
                          : 'text-[#15803D] dark:text-[#10B981]'
                      }`}
                    >
                      {samplePreview.transmutedGrade ?? '—'}
                    </div>
                  </div>
                  {samplePreview.transmutedGrade !== null && (
                    <span
                      className={`ml-auto rounded-full px-3 py-1 text-xs font-semibold ${
                        samplePreview.transmutedGrade < passingGrade
                          ? 'bg-[#FEF2F2] text-[#CE1126] dark:bg-red-500/15 dark:text-[#F87171]'
                          : 'bg-emerald-50 text-[#15803D] dark:bg-emerald-500/15 dark:text-[#10B981]'
                      }`}
                    >
                      {samplePreview.transmutedGrade < passingGrade
                        ? `BELOW PASSING (< ${passingGrade})`
                        : `PASSING (≥ ${passingGrade})`}
                    </span>
                  )}
                </>
              )}
            </div>
          </div>

          {/* Footer Buttons */}
          <div className="flex flex-wrap items-center justify-end gap-3 border-t border-slate-200/60 pt-4 dark:border-white/[0.06]">
            <button
              type="button"
              onClick={onCancel}
              className="min-h-[44px] rounded-xl border border-slate-300/75 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-white/[0.08] dark:bg-white/[0.04] dark:text-zinc-200 dark:hover:bg-white/[0.08]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="min-h-[44px] rounded-xl bg-[#0038A8] px-5 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-[#0F2B5B] disabled:opacity-60 dark:bg-[#009BDE] dark:hover:bg-[#0284C7]"
            >
              {saving
                ? 'Saving...'
                : isEditingExisting
                  ? 'Save Formula Changes'
                  : 'Create Grading Formula'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default CustomFormulaEditor;
