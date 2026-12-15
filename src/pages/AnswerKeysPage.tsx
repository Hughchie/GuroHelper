import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  AlertCircle,
  ArrowLeft,
  Camera,
  CheckCircle2,
  ClipboardPaste,
  Copy,
  Download,
  Edit3,
  FileCheck2,
  Link2,
  Loader2,
  PenLine,
  Plus,
  Printer,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { db } from '../db/database';
import {
  createAnswerKey,
  createAssessment,
  softDeleteAnswerKey,
  updateAnswerKey,
  updateAssessment,
  updateSettings,
} from '../db/repositories';
import { downloadOmrSheetPdf, getQuestionOptions } from '../lib/omr';
import {
  computeDomainPointsFromItems,
  GMRC_DOMAIN_GROUPS,
  getDomainGroupTypeFromCategoryId,
  isGmrcProfile,
  resolveDomainCategoryId,
} from '../lib/grading';
import { PageGuide, GuideToggleButton } from '../components/PageGuide';
import { EmptyState } from '../components/EmptyState';
import { useAutoScrollIntoView } from '../lib/hooks/useAutoScrollIntoView';
import type {
  AnswerKey,
  AnswerKeyItem,
  Assessment,
  Competency,
  GmrcDomainCategoryId,
  GmrcDomainGroupType,
  GradingCategory,
  GradingProfile,
  Quarter,
  QuestionType,
} from '../types/models';

const QUARTERS: Quarter[] = [1, 2, 3];
const ITEM_COUNT_PRESETS = [10, 20, 25, 30, 50] as const;
const MAX_ITEMS = 60;

const QUESTION_TYPE_LABELS: Record<QuestionType, string> = {
  mcq4: 'MCQ (A–D)',
  mcq5: 'MCQ (A–E)',
  tf: 'True / False',
  short: 'Short Answer',
};

function scrollToElement(el: HTMLElement | null) {
  if (!el) return;
  requestAnimationFrame(() => {
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  });
}

function getTodayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

function createDefaultItems(count: number, choiceCount: 4 | 5): AnswerKeyItem[] {
  const defaultType: QuestionType = choiceCount === 5 ? 'mcq5' : 'mcq4';
  return Array.from({ length: count }, (_, idx) => ({
    number: idx + 1,
    type: defaultType,
    correctAnswer: '',
    points: 1,
    competencyCode: '',
  }));
}

function renumberItems(items: AnswerKeyItem[]): AnswerKeyItem[] {
  return items.map((item, idx) => ({
    ...item,
    number: idx + 1,
  }));
}

function computeTotalPoints(items: AnswerKeyItem[]): number {
  const raw = items.reduce((sum, item) => sum + (Number(item.points) || 0), 0);
  return Math.round(raw * 100) / 100;
}

function formatPoints(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(2).replace(/\.?0+$/, '');
}

function formatRelativeDate(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return '';
  return parsed.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

interface ParsedBulkEntry {
  number?: number;
  type: QuestionType;
  correctAnswer: string;
}

/**
 * Parses bulk-pasted answers such as:
 * - "ABCDABCD..."
 * - "A B C D T F"
 * - "1. A 2. B 3. T 4. F 5. E"
 * - "1) A, 2) B, 3: True"
 */
function parseBulkAnswerString(
  raw: string,
  defaultChoiceCount: 4 | 5,
): ParsedBulkEntry[] {
  const trimmed = raw.trim();
  if (!trimmed) return [];

  const defaultMcqType: QuestionType = defaultChoiceCount === 5 ? 'mcq5' : 'mcq4';

  const classifyToken = (token: string): { type: QuestionType; correctAnswer: string } => {
    const clean = token.trim().replace(/^['"]|['"]$/g, '');
    const upper = clean.toUpperCase();
    if (upper === 'TRUE' || upper === 'T') {
      return { type: 'tf', correctAnswer: 'T' };
    }
    if (upper === 'FALSE' || upper === 'F') {
      return { type: 'tf', correctAnswer: 'F' };
    }
    if (upper === 'E') {
      return { type: 'mcq5', correctAnswer: 'E' };
    }
    if (upper === 'A' || upper === 'B' || upper === 'C' || upper === 'D') {
      return { type: defaultMcqType, correctAnswer: upper };
    }
    return { type: 'short', correctAnswer: clean };
  };

  // Case 1: Numbered patterns like "1. A", "2) B", "3: T", "4 - D"
  const numberedRegex = /(?:^|[\s,;])(\d{1,2})\s*[.):\-]\s*([^\s,;]+)/g;
  const numberedMatches: ParsedBulkEntry[] = [];
  let match: RegExpExecArray | null;
  while ((match = numberedRegex.exec(trimmed)) !== null) {
    const num = Number(match[1]);
    const token = match[2];
    if (num >= 1 && num <= MAX_ITEMS && token) {
      const classified = classifyToken(token);
      numberedMatches.push({ number: num, ...classified });
    }
  }
  if (numberedMatches.length > 0) {
    return numberedMatches;
  }

  // Case 2: Pure contiguous letter string like "ABCDABCD" or "ABCD TF" (with optional spaces)
  const noSpaces = trimmed.replace(/[\s,;]+/g, '').toUpperCase();
  if (/^[A-ETF]+$/.test(noSpaces) && noSpaces.length > 1) {
    // Check if there are multi-letter words like TRUE / FALSE separated by delimiters
    const rawTokens = trimmed.split(/[\s,;]+/).filter(Boolean);
    const hasWordTokens = rawTokens.some((t) => /^(true|false)$/i.test(t));
    if (hasWordTokens) {
      return rawTokens.slice(0, MAX_ITEMS).map((t) => classifyToken(t));
    }
    return noSpaces
      .slice(0, MAX_ITEMS)
      .split('')
      .map((ch) => classifyToken(ch));
  }

  // Case 3: Delimited tokens separated by newlines, commas, semicolons, or whitespace
  const delimiter = /[\n,;]/.test(trimmed) ? /[\n,;]+/ : /\s+/;
  const tokens = trimmed
    .split(delimiter)
    .map((t) => t.trim().replace(/^\d{1,2}\s*[.):\-]\s*/, ''))
    .filter(Boolean)
    .slice(0, MAX_ITEMS);

  return tokens.map((t) => classifyToken(t));
}

interface QuickAssessmentModalProps {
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

function QuickAssessmentModal({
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

interface EditorDraft {
  id: string | null;
  title: string;
  assessmentId: string | null;
  domainGroupId: string | null;
  gmrcGroupType: GmrcDomainGroupType;
  choiceCount: 4 | 5;
  items: AnswerKeyItem[];
}

export function AnswerKeysPage() {
  const navigate = useNavigate();

  // Database Queries
  const settings = useLiveQuery(() => db.appSettings.get('singleton'), []);
  const classes = useLiveQuery(
    () => db.classes.filter((c) => c.deletedAt === null).toArray(),
    [],
  );
  const schoolProfiles = useLiveQuery(
    () => db.schoolProfiles.filter((p) => p.deletedAt === null).toArray(),
    [],
  );
  const gradingProfiles = useLiveQuery(
    () => db.gradingProfiles.filter((g) => g.deletedAt === null).toArray(),
    [],
  );

  const sortedClasses = useMemo(
    () => [...(classes ?? [])].sort((a, b) => a.name.localeCompare(b.name)),
    [classes],
  );

  const activeQuarter: Quarter = settings?.activeQuarter ?? 1;

  const activeClass = useMemo(() => {
    if (sortedClasses.length === 0) return null;
    const found = sortedClasses.find((c) => c.id === settings?.activeClassId);
    return found ?? sortedClasses[0];
  }, [sortedClasses, settings?.activeClassId]);

  const activeClassId = activeClass?.id ?? null;

  const activeProfile: GradingProfile | null = useMemo(() => {
    if (!gradingProfiles || gradingProfiles.length === 0) return null;
    if (activeClass) {
      const match = gradingProfiles.find((p) => p.id === activeClass.gradingProfileId);
      if (match) return match;
    }
    return gradingProfiles[0];
  }, [gradingProfiles, activeClass]);

  const schoolProfile = schoolProfiles?.[0] ?? null;

  const quarterAnswerKeys = useLiveQuery(async () => {
    if (!activeClassId) return [] as AnswerKey[];
    const list = await db.answerKeys
      .where('classId')
      .equals(activeClassId)
      .filter((k) => k.deletedAt === null && k.quarter === activeQuarter)
      .toArray();
    return list.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }, [activeClassId, activeQuarter]);

  const quarterAssessments = useLiveQuery(async () => {
    if (!activeClassId) return [] as Assessment[];
    const list = await db.assessments
      .where('[classId+quarter]')
      .equals([activeClassId, activeQuarter])
      .filter((a) => a.deletedAt === null)
      .toArray();
    return list.sort((a, b) => a.orderIndex - b.orderIndex);
  }, [activeClassId, activeQuarter]);

  const quarterCompetencies = useLiveQuery(async () => {
    if (!activeClassId) return [] as Competency[];
    const list = await db.competencies
      .where('[classId+quarter]')
      .equals([activeClassId, activeQuarter])
      .filter((c) => c.deletedAt === null)
      .toArray();
    return list.sort((a, b) => a.orderIndex - b.orderIndex);
  }, [activeClassId, activeQuarter]);

  const assessmentById = useMemo(() => {
    const map = new Map<string, Assessment>();
    for (const a of quarterAssessments ?? []) {
      map.set(a.id, a);
    }
    return map;
  }, [quarterAssessments]);

  const categoryById = useMemo(() => {
    const map = new Map<string, GradingCategory>();
    for (const cat of activeProfile?.categories ?? []) {
      map.set(cat.id, cat);
    }
    return map;
  }, [activeProfile]);

  const isGmrc = isGmrcProfile(activeProfile);

  const assessmentsByDomainGroup = useMemo(() => {
    const map = new Map<string, Assessment[]>();
    for (const a of quarterAssessments ?? []) {
      if (a.domainGroupId) {
        const list = map.get(a.domainGroupId) ?? [];
        list.push(a);
        map.set(a.domainGroupId, list);
      }
    }
    return map;
  }, [quarterAssessments]);

  const groupedAssessmentOptions = useMemo(() => {
    const options: Array<{
      value: string;
      label: string;
      domainGroupId: string | null;
      assessmentId: string;
      groupType: GmrcDomainGroupType | null;
      totalPoints: number;
    }> = [];
    const seenGroups = new Set<string>();

    for (const a of quarterAssessments ?? []) {
      if (a.domainGroupId) {
        if (seenGroups.has(a.domainGroupId)) continue;
        seenGroups.add(a.domainGroupId);
        const siblings = assessmentsByDomainGroup.get(a.domainGroupId) ?? [a];
        const total = siblings.reduce((s, item) => s + item.totalPoints, 0);
        const gType =
          a.domainGroupType ??
          getDomainGroupTypeFromCategoryId(a.categoryId) ??
          'ww';
        const codes = GMRC_DOMAIN_GROUPS[gType].map((d) => d.code).join(' / ');
        options.push({
          value: `group:${a.domainGroupId}`,
          label: `${gType.toUpperCase()} · ${a.title} (${codes} · ${total} pts)`,
          domainGroupId: a.domainGroupId,
          assessmentId: siblings.find((s) => s.totalPoints > 0)?.id ?? a.id,
          groupType: gType,
          totalPoints: total,
        });
      } else {
        const cat = categoryById.get(a.categoryId);
        options.push({
          value: a.id,
          label: `${cat ? `${cat.code} · ` : ''}${a.title} (${a.totalPoints} pts)`,
          domainGroupId: null,
          assessmentId: a.id,
          groupType: getDomainGroupTypeFromCategoryId(a.categoryId),
          totalPoints: a.totalPoints,
        });
      }
    }
    return options;
  }, [quarterAssessments, assessmentsByDomainGroup, categoryById]);

  // UI State
  const [editor, setEditor] = useState<EditorDraft | null>(null);
  const [customCountInput, setCustomCountInput] = useState('20');
  const [bulkInput, setBulkInput] = useState('');
  const [bulkNotice, setBulkNotice] = useState<string | null>(null);
  const [showBulkHelper, setShowBulkHelper] = useState(false);
  const [showQuickAssessmentModal, setShowQuickAssessmentModal] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editorError, setEditorError] = useState<string | null>(null);
  const [editorErrorNonce, setEditorErrorNonce] = useState(0);
  const [invalidItemNumbers, setInvalidItemNumbers] = useState<number[]>([]);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [downloadingKeyId, setDownloadingKeyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);
  const [feedbackErrorNonce, setFeedbackErrorNonce] = useState(0);

  const editorErrorRef = useRef<HTMLDivElement | null>(null);
  const feedbackErrorRef = useRef<HTMLDivElement | null>(null);
  const editorPaneRef = useAutoScrollIntoView<HTMLDivElement>(Boolean(editor), {
    triggerKey: editor ? (editor.id ?? 'new') : null,
  });
  const bulkHelperRef = useAutoScrollIntoView<HTMLDivElement>(showBulkHelper);

  useEffect(() => {
    if (editorError) {
      scrollToElement(editorErrorRef.current);
    }
  }, [editorError, editorErrorNonce]);

  useEffect(() => {
    if (feedback?.type === 'error') {
      scrollToElement(feedbackErrorRef.current);
    }
  }, [feedback, feedbackErrorNonce]);

  const reportEditorError = (msg: string) => {
    setEditorError(msg);
    setEditorErrorNonce((n) => n + 1);
  };

  const reportErrorFeedback = (msg: string) => {
    setFeedback({ type: 'error', message: msg });
    setFeedbackErrorNonce((n) => n + 1);
  };

  const liveTotalPoints = useMemo(
    () => (editor ? computeTotalPoints(editor.items) : 0),
    [editor],
  );

  const editorStats = useMemo(() => {
    if (!editor) {
      return {
        mcqCount: 0,
        tfCount: 0,
        shortCount: 0,
        answeredCount: 0,
        melcCount: 0,
      };
    }
    let mcqCount = 0;
    let tfCount = 0;
    let shortCount = 0;
    let answeredCount = 0;
    let melcCount = 0;

    for (const item of editor.items) {
      if (item.type === 'mcq4' || item.type === 'mcq5') mcqCount += 1;
      else if (item.type === 'tf') tfCount += 1;
      else shortCount += 1;

      if (item.type === 'short' || item.correctAnswer.trim().length > 0) {
        answeredCount += 1;
      }
      if (item.competencyCode && item.competencyCode.trim().length > 0) {
        melcCount += 1;
      }
    }

    return { mcqCount, tfCount, shortCount, answeredCount, melcCount };
  }, [editor]);

  // Context Switch Handlers
  const handleSelectClass = async (classId: string) => {
    setEditor(null);
    setConfirmDeleteId(null);
    await updateSettings({ activeClassId: classId });
  };

  const handleSelectQuarter = async (quarter: Quarter) => {
    setEditor(null);
    setConfirmDeleteId(null);
    await updateSettings({ activeQuarter: quarter });
  };

  // List Actions
  const handleStartCreate = () => {
    setFeedback(null);
    setEditorError(null);
    setInvalidItemNumbers([]);
    setBulkInput('');
    setBulkNotice(null);
    setShowBulkHelper(false);
    setCustomCountInput('20');
    setEditor({
      id: null,
      title: '',
      assessmentId: null,
      domainGroupId: null,
      gmrcGroupType: 'ww',
      choiceCount: 4,
      items: createDefaultItems(20, 4),
    });
  };

  const handleStartEdit = (key: AnswerKey) => {
    setFeedback(null);
    setEditorError(null);
    setInvalidItemNumbers([]);
    setBulkInput('');
    setBulkNotice(null);
    setShowBulkHelper(false);
    const sorted = [...key.items].sort((a, b) => a.number - b.number);
    setCustomCountInput(String(sorted.length));
    const linkedGroupId =
      key.domainGroupId ??
      (key.assessmentId ? assessmentById.get(key.assessmentId)?.domainGroupId ?? null : null);
    const groupSiblings = linkedGroupId ? assessmentsByDomainGroup.get(linkedGroupId) : undefined;
    const inferredFromGroup = groupSiblings?.[0]?.domainGroupType;
    const inferredFromItems = sorted.some((i) => i.domainCategoryId?.startsWith('pt_'))
      ? 'pt'
      : 'ww';
    const gmrcGroupType: GmrcDomainGroupType = inferredFromGroup ?? inferredFromItems;
    setEditor({
      id: key.id,
      title: key.title,
      assessmentId: key.assessmentId,
      domainGroupId: linkedGroupId,
      gmrcGroupType,
      choiceCount: key.choiceCount,
      items: sorted.map((item) => ({
        number: item.number,
        type: item.type,
        correctAnswer: item.correctAnswer,
        points: item.points,
        competencyCode: item.competencyCode ?? '',
        ...(item.domainCategoryId ? { domainCategoryId: item.domainCategoryId } : {}),
      })),
    });
  };

  const handleDuplicateKey = async (key: AnswerKey) => {
    setFeedback(null);
    try {
      const copy = await createAnswerKey({
        classId: key.classId,
        quarter: key.quarter,
        assessmentId: key.assessmentId,
        domainGroupId: key.domainGroupId ?? null,
        title: `${key.title} (Copy)`,
        choiceCount: key.choiceCount,
        items: key.items.map((item) => ({ ...item })),
        totalPoints: key.totalPoints,
      });
      setFeedback({
        type: 'success',
        message: `Duplicated "${copy.title}".`,
      });
    } catch (err) {
      reportErrorFeedback(
        err instanceof Error ? err.message : 'Unable to duplicate answer key.',
      );
    }
  };

  const handleDeleteKey = async (key: AnswerKey) => {
    setFeedback(null);
    try {
      await softDeleteAnswerKey(key.id);
      setConfirmDeleteId(null);
      setFeedback({
        type: 'success',
        message: `Deleted "${key.title}".`,
      });
    } catch (err) {
      reportErrorFeedback(
        err instanceof Error ? err.message : 'Unable to delete answer key.',
      );
    }
  };

  const handleDownloadPdf = async (key: AnswerKey) => {
    if (!activeClass || downloadingKeyId) return;
    setDownloadingKeyId(key.id);
    setFeedback(null);
    try {
      const linkedAssessment = key.assessmentId
        ? assessmentById.get(key.assessmentId)
        : undefined;
      const filename = await downloadOmrSheetPdf({
        answerKey: key,
        classSection: activeClass,
        schoolProfile,
        assessmentTitle: linkedAssessment?.title,
        includeStudentNumberGrid: true,
      });
      setFeedback({
        type: 'success',
        message: `Downloaded printable OMR sheet: ${filename}`,
      });
    } catch (err) {
      reportErrorFeedback(
        err instanceof Error
          ? err.message
          : 'Unable to generate printable OMR PDF.',
      );
    } finally {
      setDownloadingKeyId(null);
    }
  };

  const handleOpenInSmartScan = async (key: AnswerKey) => {
    if (!activeClass) return;
    await updateSettings({
      activeClassId: activeClass.id,
      activeQuarter,
    });
    navigate(`/smart-scan?keyId=${encodeURIComponent(key.id)}`, {
      state: {
        answerKeyId: key.id,
        classId: activeClass.id,
        quarter: activeQuarter,
      },
    });
  };

  const handleOpenManualEntry = async (key: AnswerKey) => {
    await updateSettings({
      activeClassId: key.classId,
      activeQuarter: key.quarter,
    });
    navigate(`/smart-scan?keyId=${encodeURIComponent(key.id)}&tab=manual`, {
      state: {
        answerKeyId: key.id,
        classId: key.classId,
        quarter: key.quarter,
        tab: 'manual' as const,
      },
    });
  };

  // Editor Mutators
  const handleChoiceCountChange = (nextChoiceCount: 4 | 5) => {
    setEditor((prev) => {
      if (!prev || prev.choiceCount === nextChoiceCount) return prev;
      const nextItems = prev.items.map((item) => {
        if (nextChoiceCount === 5 && item.type === 'mcq4') {
          return { ...item, type: 'mcq5' as const };
        }
        if (nextChoiceCount === 4 && item.type === 'mcq5') {
          const clearedAnswer =
            item.correctAnswer.toUpperCase() === 'E' ? '' : item.correctAnswer;
          return { ...item, type: 'mcq4' as const, correctAnswer: clearedAnswer };
        }
        return item;
      });
      return {
        ...prev,
        choiceCount: nextChoiceCount,
        items: nextItems,
      };
    });
  };

  const handleApplyItemCount = (requestedCount: number) => {
    const clamped = Math.max(1, Math.min(MAX_ITEMS, Math.round(requestedCount)));
    setCustomCountInput(String(clamped));
    setInvalidItemNumbers([]);
    setEditor((prev) => {
      if (!prev) return prev;
      if (clamped === prev.items.length) return prev;
      if (clamped < prev.items.length) {
        return {
          ...prev,
          items: renumberItems(prev.items.slice(0, clamped)),
        };
      }
      const defaultType: QuestionType = prev.choiceCount === 5 ? 'mcq5' : 'mcq4';
      const extra: AnswerKeyItem[] = Array.from(
        { length: clamped - prev.items.length },
        (_, idx) => ({
          number: prev.items.length + idx + 1,
          type: defaultType,
          correctAnswer: '',
          points: 1,
          competencyCode: '',
        }),
      );
      return {
        ...prev,
        items: [...prev.items, ...extra],
      };
    });
  };

  const handleUpdateItem = (
    itemNumber: number,
    patch: Partial<AnswerKeyItem>,
  ) => {
    setInvalidItemNumbers((prev) => prev.filter((n) => n !== itemNumber));
    setEditor((prev) => {
      if (!prev) return prev;
      let nextChoiceCount = prev.choiceCount;
      if (patch.type === 'mcq5') {
        nextChoiceCount = 5;
      }

      const nextItems = prev.items.map((item) => {
        if (item.number !== itemNumber) return item;
        const updated: AnswerKeyItem = { ...item, ...patch };
        if (patch.type && patch.type !== item.type) {
          const allowed = getQuestionOptions(patch.type);
          if (patch.type === 'short') {
            // Keep short answer text if already non-option or clear single-letter bubble
            if (['A', 'B', 'C', 'D', 'E', 'T', 'F'].includes(item.correctAnswer)) {
              updated.correctAnswer = '';
            }
          } else if (!allowed.includes(item.correctAnswer.toUpperCase())) {
            updated.correctAnswer = '';
          } else {
            updated.correctAnswer = item.correctAnswer.toUpperCase();
          }
        }
        return updated;
      });

      return {
        ...prev,
        choiceCount: nextChoiceCount,
        items: nextItems,
      };
    });
  };

  const handleRemoveItem = (itemNumber: number) => {
    setEditor((prev) => {
      if (!prev || prev.items.length <= 1) return prev;
      const filtered = prev.items.filter((item) => item.number !== itemNumber);
      const renumbered = renumberItems(filtered);
      setCustomCountInput(String(renumbered.length));
      return {
        ...prev,
        items: renumbered,
      };
    });
  };

  const handleAddSingleItem = () => {
    setEditor((prev) => {
      if (!prev || prev.items.length >= MAX_ITEMS) return prev;
      const defaultType: QuestionType = prev.choiceCount === 5 ? 'mcq5' : 'mcq4';
      const nextItems: AnswerKeyItem[] = [
        ...prev.items,
        {
          number: prev.items.length + 1,
          type: defaultType,
          correctAnswer: '',
          points: 1,
          competencyCode: '',
        },
      ];
      setCustomCountInput(String(nextItems.length));
      return { ...prev, items: nextItems };
    });
  };

  const handleApplyBulkPaste = () => {
    if (!editor) return;
    const parsed = parseBulkAnswerString(bulkInput, editor.choiceCount);
    if (parsed.length === 0) {
      setBulkNotice('No recognizable answers found. Try e.g. "ABCD..." or "1. A 2. B 3. T".');
      return;
    }

    const hasNumbered = parsed.some((p) => p.number !== undefined);
    const maxTargetNumber = hasNumbered
      ? Math.max(...parsed.map((p) => p.number ?? 1))
      : parsed.length;
    const targetLen = Math.min(MAX_ITEMS, Math.max(editor.items.length, maxTargetNumber));

    const defaultType: QuestionType = editor.choiceCount === 5 ? 'mcq5' : 'mcq4';
    const nextItems: AnswerKeyItem[] = Array.from({ length: targetLen }, (_, idx) => {
      const existing = editor.items[idx];
      return existing
        ? { ...existing, number: idx + 1 }
        : {
            number: idx + 1,
            type: defaultType,
            correctAnswer: '',
            points: 1,
            competencyCode: '',
          };
    });

    let needs5Choices = editor.choiceCount === 5;
    let appliedCount = 0;

    parsed.forEach((entry, idx) => {
      const targetIdx = entry.number !== undefined ? entry.number - 1 : idx;
      if (targetIdx < 0 || targetIdx >= nextItems.length) return;
      if (entry.type === 'mcq5') needs5Choices = true;
      nextItems[targetIdx] = {
        ...nextItems[targetIdx],
        type: entry.type,
        correctAnswer: entry.correctAnswer,
      };
      appliedCount += 1;
    });

    const nextChoiceCount: 4 | 5 = needs5Choices ? 5 : editor.choiceCount;
    const normalizedItems = nextItems.map((item) =>
      nextChoiceCount === 5 && item.type === 'mcq4'
        ? { ...item, type: 'mcq5' as const }
        : item,
    );

    setCustomCountInput(String(normalizedItems.length));
    setInvalidItemNumbers([]);
    setEditor({
      ...editor,
      choiceCount: nextChoiceCount,
      items: normalizedItems,
    });
    setBulkNotice(
      `Applied ${appliedCount} answer${appliedCount === 1 ? '' : 's'} across ${normalizedItems.length} items.`,
    );
  };

  const handleSetAllPoints = (pts: number) => {
    setEditor((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        items: prev.items.map((item) => ({ ...item, points: pts })),
      };
    });
  };

  const handleCreateAndLinkAssessment = async (data: {
    categoryId: string;
    title: string;
    date: string;
    totalPoints: number;
    gmrcGroupType?: GmrcDomainGroupType;
  }) => {
    if (!activeClassId) return;
    if (data.gmrcGroupType && editor) {
      const groupId = crypto.randomUUID();
      const domainTotals = computeDomainPointsFromItems(
        editor.items,
        data.gmrcGroupType,
      );
      let primaryId: string | null = null;
      for (const domain of GMRC_DOMAIN_GROUPS[data.gmrcGroupType]) {
        const pts = domainTotals[domain.id] ?? 0;
        const created = await createAssessment({
          classId: activeClassId,
          quarter: activeQuarter,
          categoryId: domain.id,
          title: data.title,
          date: data.date,
          totalPoints: pts,
          domainGroupId: groupId,
          domainGroupType: data.gmrcGroupType,
        });
        if (!primaryId && pts > 0) primaryId = created.id;
        if (!primaryId) primaryId = created.id;
      }
      setEditor((prev) =>
        prev
          ? {
              ...prev,
              assessmentId: primaryId,
              domainGroupId: groupId,
              gmrcGroupType: data.gmrcGroupType!,
            }
          : prev,
      );
      setShowQuickAssessmentModal(false);
      setFeedback({
        type: 'success',
        message: `Created GMRC ${data.gmrcGroupType.toUpperCase()} assessment "${data.title}" with domain split and linked it.`,
      });
      return;
    }

    const created = await createAssessment({
      classId: activeClassId,
      quarter: activeQuarter,
      categoryId: data.categoryId,
      title: data.title,
      date: data.date,
      totalPoints: data.totalPoints,
    });
    setEditor((prev) =>
      prev ? { ...prev, assessmentId: created.id, domainGroupId: null } : prev,
    );
    setShowQuickAssessmentModal(false);
    setFeedback({
      type: 'success',
      message: `Created Class Record assessment "${created.title}" and linked it.`,
    });
  };

  const handleSyncLinkedAssessmentHps = async () => {
    if (!editor) return;
    if (editor.domainGroupId) {
      const siblings = assessmentsByDomainGroup.get(editor.domainGroupId) ?? [];
      const domainTotals = computeDomainPointsFromItems(
        editor.items,
        editor.gmrcGroupType,
      );
      for (const sibling of siblings) {
        await updateAssessment(sibling.id, {
          totalPoints: domainTotals[sibling.categoryId as GmrcDomainCategoryId] ?? 0,
        });
      }
      setFeedback({
        type: 'success',
        message: `Updated GMRC domain HPS breakdown (${GMRC_DOMAIN_GROUPS[editor.gmrcGroupType]
          .map((d) => `${d.code}: ${domainTotals[d.id]}`)
          .join(', ')}).`,
      });
      return;
    }
    if (!editor.assessmentId) return;
    const linked = assessmentById.get(editor.assessmentId);
    if (!linked || liveTotalPoints <= 0) return;
    await updateAssessment(linked.id, { totalPoints: liveTotalPoints });
    setFeedback({
      type: 'success',
      message: `Updated "${linked.title}" HPS to ${formatPoints(liveTotalPoints)} pts.`,
    });
  };

  const saveCurrentEditor = async (): Promise<AnswerKey | null> => {
    if (!editor || !activeClassId) return null;
    setEditorError(null);
    setInvalidItemNumbers([]);

    const trimmedTitle = editor.title.trim();
    if (!trimmedTitle) {
      reportEditorError('Please enter an Answer Key title (e.g., Quiz #1 or T1 Long Test).');
      return null;
    }

    if (editor.items.length < 1 || editor.items.length > MAX_ITEMS) {
      reportEditorError(`Answer keys must contain between 1 and ${MAX_ITEMS} items.`);
      return null;
    }

    const missingNumbers: number[] = [];
    const badPointsNumbers: number[] = [];

    for (const item of editor.items) {
      if (item.type !== 'short' && item.correctAnswer.trim() === '') {
        missingNumbers.push(item.number);
      }
      if (!Number.isFinite(Number(item.points)) || Number(item.points) <= 0) {
        badPointsNumbers.push(item.number);
      }
    }

    if (missingNumbers.length > 0) {
      setInvalidItemNumbers(missingNumbers);
      const preview = missingNumbers.slice(0, 6).map((n) => `#${n}`).join(', ');
      const suffix = missingNumbers.length > 6 ? ` (+${missingNumbers.length - 6} more)` : '';
      reportEditorError(`Please select the correct answer for item(s): ${preview}${suffix}.`);
      return null;
    }

    if (badPointsNumbers.length > 0) {
      setInvalidItemNumbers(badPointsNumbers);
      reportEditorError(
        `Points must be greater than 0 for item(s): ${badPointsNumbers
          .slice(0, 6)
          .map((n) => `#${n}`)
          .join(', ')}.`,
      );
      return null;
    }

    const linkedSingle = editor.assessmentId
      ? assessmentById.get(editor.assessmentId)
      : undefined;
    const isLinkedToEx =
      !editor.domainGroupId && linkedSingle?.categoryId === 'ex';
    const shouldTagDomains = isGmrc && !isLinkedToEx;

    const cleanItems: AnswerKeyItem[] = renumberItems(editor.items).map((item) => ({
      number: item.number,
      type: item.type,
      correctAnswer: item.correctAnswer.trim(),
      points: Math.round(Number(item.points) * 100) / 100,
      ...(item.competencyCode?.trim()
        ? { competencyCode: item.competencyCode.trim() }
        : {}),
      ...(shouldTagDomains
        ? {
            domainCategoryId: resolveDomainCategoryId(
              item.domainCategoryId,
              editor.gmrcGroupType,
            ),
          }
        : {}),
    }));

    const effectiveChoiceCount: 4 | 5 = cleanItems.some((i) => i.type === 'mcq5')
      ? 5
      : editor.choiceCount;
    const totalPoints = computeTotalPoints(cleanItems);

    setSaving(true);
    try {
      let saved: AnswerKey;
      if (editor.id) {
        saved = await updateAnswerKey(editor.id, {
          title: trimmedTitle,
          assessmentId: editor.assessmentId,
          domainGroupId: editor.domainGroupId,
          choiceCount: effectiveChoiceCount,
          items: cleanItems,
          totalPoints,
        });
      } else {
        saved = await createAnswerKey({
          classId: activeClassId,
          quarter: activeQuarter,
          assessmentId: editor.assessmentId,
          domainGroupId: editor.domainGroupId,
          title: trimmedTitle,
          choiceCount: effectiveChoiceCount,
          items: cleanItems,
          totalPoints,
        });
      }

      if (editor.domainGroupId) {
        const siblings = assessmentsByDomainGroup.get(editor.domainGroupId) ?? [];
        const domainTotals = computeDomainPointsFromItems(
          cleanItems,
          editor.gmrcGroupType,
        );
        for (const sibling of siblings) {
          const nextPts =
            domainTotals[sibling.categoryId as GmrcDomainCategoryId] ?? 0;
          if (sibling.totalPoints !== nextPts) {
            await updateAssessment(sibling.id, { totalPoints: nextPts });
          }
        }
      }
      return saved;
    } catch (err) {
      reportEditorError(err instanceof Error ? err.message : 'Unable to save answer key.');
      return null;
    } finally {
      setSaving(false);
    }
  };

  const handleSave = async (andDownloadPdf = false) => {
    const saved = await saveCurrentEditor();
    if (!saved) return;

    setEditor(null);
    if (andDownloadPdf && activeClass) {
      await handleDownloadPdf(saved);
    } else {
      setFeedback({
        type: 'success',
        message: `Saved "${saved.title}" (${saved.items.length} items · ${formatPoints(saved.totalPoints)} pts).`,
      });
    }
  };

  const linkedEditorAssessment =
    editor?.assessmentId ? assessmentById.get(editor.assessmentId) : undefined;
  const linkedEditorGroupSiblings =
    editor?.domainGroupId ? assessmentsByDomainGroup.get(editor.domainGroupId) ?? [] : [];
  const linkedEditorTotalPoints = editor?.domainGroupId
    ? linkedEditorGroupSiblings.reduce((s, a) => s + a.totalPoints, 0)
    : linkedEditorAssessment?.totalPoints;
  const editorShowsGmrcDomains =
    isGmrc &&
    !(
      !editor?.domainGroupId &&
      linkedEditorAssessment?.categoryId === 'ex'
    );
  const editorDomainTotals = useMemo(() => {
    if (!editor || !editorShowsGmrcDomains) return null;
    return computeDomainPointsFromItems(editor.items, editor.gmrcGroupType);
  }, [editor, editorShowsGmrcDomains]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#0F2B5B] dark:text-[#F4F4F5]">
            Answer Keys &amp; Bubble Sheets
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-[#A1A1AA]">
            Create master answer keys and download free offline-scannable OMR bubble sheet PDFs.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <GuideToggleButton pageId="answer-keys" />
        </div>
      </header>

      <PageGuide
        pageId="answer-keys"
        title="How Answer Keys & Printable OMR Sheets work"
        steps={[
          'Build a Master Answer Key for your quiz or term exam (Multiple Choice, True/False, or Short Answer).',
          'Download and print free OMR Bubble Sheet PDFs customized with your class section and item count.',
          'Scan answered papers in Smart Scan and sync scores straight into your Class Record.',
        ]}
      />

      {/* Active Class & Term Context Bar */}
      {classes && classes.length === 0 ? (
        <EmptyState
          icon={<FileCheck2 className="h-7 w-7" aria-hidden="true" />}
          title="Create a Class Section First"
          description="Set up at least one class section in My Classes so your Answer Keys and printable OMR sheets can link directly to your Class Record."
          actionLabel="Go to My Classes"
          onAction={() => navigate('/classes')}
        />
      ) : (
        <>
          <section
            aria-label="Class and Term Selector"
            className="flex flex-col gap-3 rounded-2xl border border-slate-200/65 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_6px_20px_-6px_rgba(15,23,42,0.05)] sm:flex-row sm:items-center sm:justify-between dark:border-white/[0.07] dark:bg-[#18181B]/95 dark:shadow-[0_1px_2px_rgba(0,0,0,0.45),0_10px_28px_-10px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.04)]"
          >
            <div className="flex min-w-0 flex-1 flex-col gap-3 sm:flex-row sm:items-center">
              <div className="w-full min-w-0 flex-1 sm:max-w-xs">
                <label
                  htmlFor="ak-class-select"
                  className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-[#A1A1AA]"
                >
                  Active Class
                </label>
                <select
                  id="ak-class-select"
                  value={activeClassId ?? ''}
                  onChange={(e) => void handleSelectClass(e.target.value)}
                  className="min-h-[44px] w-full min-w-0 max-w-full rounded-xl border border-slate-200/80 bg-white px-3 text-sm font-medium text-slate-900 focus:border-[#0038A8] focus:outline-none focus:ring-2 focus:ring-[#0038A8]/20 dark:border-white/[0.09] dark:bg-[#111114] dark:text-[#F4F4F5] dark:focus:border-[#38BDF8]/60 dark:focus:ring-[#38BDF8]/20"
                >
                  {sortedClasses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} — {c.subject}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <span className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-[#A1A1AA]">
                  Term
                </span>
                <div className="inline-flex rounded-xl border border-slate-200/60 bg-slate-50/80 p-1 dark:border-white/[0.06] dark:bg-[#111114]/90">
                  {QUARTERS.map((q) => {
                    const active = q === activeQuarter;
                    return (
                      <button
                        key={q}
                        type="button"
                        onClick={() => void handleSelectQuarter(q)}
                        aria-pressed={active}
                        className={`min-h-[38px] min-w-[44px] rounded-lg px-3 text-sm font-semibold tabular-nums transition-colors ${
                          active
                            ? 'bg-[#0038A8] text-white shadow-xs dark:bg-[#009BDE]'
                            : 'text-slate-600 hover:text-slate-900 dark:text-[#A1A1AA] dark:hover:text-[#F4F4F5]'
                        }`}
                      >
                        T{q}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {!editor && (
              <div className="flex items-end">
                <button
                  type="button"
                  onClick={handleStartCreate}
                  className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#0038A8] px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-[#0F2B5B] focus:outline-none focus:ring-2 focus:ring-[#0038A8] focus:ring-offset-2 sm:w-auto dark:bg-[#009BDE] dark:hover:bg-[#0284C7] dark:focus:ring-[#38BDF8] dark:focus:ring-offset-[#09090B]"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  New Answer Key
                </button>
              </div>
            )}
          </section>

          {/* Status Feedback Banner */}
          {feedback && (
            <div
              ref={feedback.type === 'error' ? feedbackErrorRef : null}
              role={feedback.type === 'error' ? 'alert' : 'status'}
              className={`flex items-start justify-between gap-3 rounded-2xl border px-4 py-3 text-sm ${
                feedback.type === 'success'
                  ? 'border-emerald-200 bg-emerald-50 text-[#15803D] dark:border-emerald-500/25 dark:bg-emerald-950/35 dark:text-[#10B981]'
                  : 'border-red-200 bg-red-50 text-[#CE1126] dark:border-red-500/30 dark:bg-red-950/35 dark:text-[#F87171]'
              }`}
            >
              <div className="flex items-start gap-2.5">
                {feedback.type === 'success' ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                ) : (
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                )}
                <span className="font-medium">{feedback.message}</span>
              </div>
              <button
                type="button"
                onClick={() => setFeedback(null)}
                aria-label="Dismiss message"
                className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg hover:bg-black/5 dark:hover:bg-white/10"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          )}

          {/* EDITOR VIEW vs SAVED KEYS LIST VIEW */}
          {editor ? (
            <div ref={editorPaneRef} className="scroll-mt-24 space-y-5">
              {/* Editor Top Bar */}
              <div className="flex flex-col gap-3 rounded-2xl border border-slate-200/65 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_6px_20px_-6px_rgba(15,23,42,0.05)] sm:flex-row sm:items-center sm:justify-between sm:p-5 dark:border-white/[0.07] dark:bg-[#18181B]/95 dark:shadow-[0_1px_2px_rgba(0,0,0,0.45),0_10px_28px_-10px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.04)]">
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setEditor(null)}
                    className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-slate-200/80 bg-white text-slate-700 hover:bg-slate-50 dark:border-white/[0.09] dark:bg-[#111114] dark:text-zinc-200 dark:hover:bg-white/[0.06]"
                    aria-label="Back to Answer Keys list"
                  >
                    <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <div>
                    <h2 className="text-lg font-bold text-[#0F2B5B] dark:text-[#F4F4F5]">
                      {editor.id ? 'Edit Answer Key' : 'New Master Answer Key'}
                    </h2>
                    <p className="text-xs text-slate-600 dark:text-[#A1A1AA]">
                      {activeClass?.name} ({activeClass?.subject}) · Term {activeQuarter}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setEditor(null)}
                    className="min-h-[44px] rounded-xl border border-slate-200/80 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-white/[0.09] dark:bg-[#111114] dark:text-zinc-200 dark:hover:bg-white/[0.06]"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void handleSave(false)}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#0038A8] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0F2B5B] disabled:opacity-60 dark:bg-[#009BDE] dark:hover:bg-[#0284C7]"
                  >
                    {saving ? (
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    ) : (
                      <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                    )}
                    Save Answer Key
                  </button>
                </div>
              </div>

              {editorError && (
                <div
                  ref={editorErrorRef}
                  role="alert"
                  className="flex items-start gap-2.5 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-[#CE1126] dark:border-red-500/30 dark:bg-red-950/35 dark:text-[#F87171]"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="font-medium">{editorError}</span>
                </div>
              )}

              {/* Builder Metadata & Assessment Link Card */}
              <section className="rounded-2xl border border-slate-200/65 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_6px_20px_-6px_rgba(15,23,42,0.05)] dark:border-white/[0.07] dark:bg-[#18181B]/95 dark:shadow-[0_1px_2px_rgba(0,0,0,0.45),0_10px_28px_-10px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.04)]">
                <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                  <div className="min-w-0">
                    <label
                      htmlFor="ak-title-input"
                      className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-zinc-200"
                    >
                      Answer Key Title <span className="text-[#CE1126] dark:text-[#F87171]">*</span>
                    </label>
                    <input
                      id="ak-title-input"
                      type="text"
                      value={editor.title}
                      onChange={(e) => {
                        setEditorError(null);
                        setEditor((prev) =>
                          prev ? { ...prev, title: e.target.value } : prev,
                        );
                      }}
                      placeholder="e.g., WW #1: Quadratic Equations"
                      className="min-h-[44px] w-full rounded-xl border border-slate-200/80 bg-white px-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0038A8] focus:outline-none focus:ring-2 focus:ring-[#0038A8]/20 dark:border-white/[0.09] dark:bg-[#111114] dark:text-[#F4F4F5] dark:placeholder:text-zinc-500 dark:focus:border-[#38BDF8]/60 dark:focus:ring-[#38BDF8]/20"
                    />
                  </div>

                  <div className="min-w-0">
                    <label
                      htmlFor="ak-assessment-select"
                      className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-zinc-200"
                    >
                      Link to Class Record Assessment
                    </label>
                    <div className="flex min-w-0 flex-col gap-2 sm:flex-row">
                      <select
                        id="ak-assessment-select"
                        value={
                          editor.domainGroupId
                            ? `group:${editor.domainGroupId}`
                            : (editor.assessmentId ?? '')
                        }
                        onChange={(e) => {
                          const val = e.target.value;
                          if (!val) {
                            setEditor((prev) =>
                              prev
                                ? { ...prev, assessmentId: null, domainGroupId: null }
                                : prev,
                            );
                            return;
                          }
                          const opt = groupedAssessmentOptions.find(
                            (o) => o.value === val,
                          );
                          if (opt) {
                            setEditor((prev) =>
                              prev
                                ? {
                                    ...prev,
                                    assessmentId: opt.assessmentId,
                                    domainGroupId: opt.domainGroupId,
                                    gmrcGroupType: opt.groupType ?? prev.gmrcGroupType,
                                  }
                                : prev,
                            );
                          }
                        }}
                        className="min-h-[44px] w-full min-w-0 max-w-full flex-1 rounded-xl border border-slate-200/80 bg-white px-3 text-sm text-slate-900 focus:border-[#0038A8] focus:outline-none focus:ring-2 focus:ring-[#0038A8]/20 dark:border-white/[0.09] dark:bg-[#111114] dark:text-[#F4F4F5] dark:focus:border-[#38BDF8]/60 dark:focus:ring-[#38BDF8]/20"
                      >
                        <option value="">Unlinked (link later)</option>
                        {groupedAssessmentOptions.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>

                      {activeProfile && activeProfile.categories.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setShowQuickAssessmentModal(true)}
                          className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-xl border border-slate-200/80 bg-slate-50 px-3.5 text-sm font-semibold text-[#0F2B5B] hover:bg-slate-100 dark:border-white/[0.09] dark:bg-[#111114] dark:text-[#38BDF8] dark:hover:bg-white/[0.06]"
                        >
                          <Link2 className="h-4 w-4" aria-hidden="true" />
                          New &amp; Link
                        </button>
                      )}
                    </div>

                    {(linkedEditorAssessment || editor.domainGroupId) &&
                      linkedEditorTotalPoints !== undefined &&
                      linkedEditorTotalPoints !== liveTotalPoints &&
                      liveTotalPoints > 0 && (
                        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200/80 bg-amber-50/70 px-3 py-2 text-xs text-amber-900 dark:border-[#F59E0B]/25 dark:bg-[#F59E0B]/10 dark:text-[#F59E0B]">
                          <span>
                            Linked assessment HPS is{' '}
                            <strong className="tabular-nums">
                              {linkedEditorTotalPoints} pts
                            </strong>
                            , while this key totals{' '}
                            <strong className="tabular-nums">
                              {formatPoints(liveTotalPoints)} pts
                            </strong>
                            .
                          </span>
                          <button
                            type="button"
                            onClick={() => void handleSyncLinkedAssessmentHps()}
                            className="font-semibold underline hover:no-underline"
                          >
                            Update Assessment HPS
                          </button>
                        </div>
                      )}
                  </div>
                </div>

                {/* Generator Controls: Choice Count + Quick Item Count + Bulk Paste */}
                <div className="mt-5 grid grid-cols-1 gap-4 border-t border-slate-200/60 pt-5 lg:grid-cols-12 dark:border-white/[0.06]">
                  {/* Choice Count */}
                  <div className="min-w-0 lg:col-span-4">
                    <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-[#A1A1AA]">
                      Default MCQ Choices
                    </span>
                    <div className="grid grid-cols-2 gap-2 rounded-xl border border-slate-200/60 bg-slate-50/80 p-1 dark:border-white/[0.06] dark:bg-[#111114]/90">
                      <button
                        type="button"
                        onClick={() => handleChoiceCountChange(4)}
                        aria-pressed={editor.choiceCount === 4}
                        className={`min-h-[44px] rounded-lg px-3 text-sm font-semibold transition-colors ${
                          editor.choiceCount === 4
                            ? 'bg-[#0038A8] text-white shadow-xs dark:bg-[#009BDE]'
                            : 'text-slate-600 hover:text-slate-900 dark:text-[#A1A1AA] dark:hover:text-[#F4F4F5]'
                        }`}
                      >
                        4 Choices (A–D)
                      </button>
                      <button
                        type="button"
                        onClick={() => handleChoiceCountChange(5)}
                        aria-pressed={editor.choiceCount === 5}
                        className={`min-h-[44px] rounded-lg px-3 text-sm font-semibold transition-colors ${
                          editor.choiceCount === 5
                            ? 'bg-[#0038A8] text-white shadow-xs dark:bg-[#009BDE]'
                            : 'text-slate-600 hover:text-slate-900 dark:text-[#A1A1AA] dark:hover:text-[#F4F4F5]'
                        }`}
                      >
                        5 Choices (A–E)
                      </button>
                    </div>
                  </div>

                  {/* Quick Item Count Generator */}
                  <div className="min-w-0 lg:col-span-8">
                    <div className="mb-1.5 flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-[#A1A1AA]">
                        Quick Item-Count Generator (1–{MAX_ITEMS})
                      </span>
                      <span className="text-xs text-slate-500 tabular-nums dark:text-[#A1A1AA]">
                        {editor.items.length > 30
                          ? '3-column A4 OMR layout'
                          : '2-column A4 OMR layout'}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {ITEM_COUNT_PRESETS.map((preset) => {
                        const isCurrent = editor.items.length === preset;
                        return (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => handleApplyItemCount(preset)}
                            className={`min-h-[44px] min-w-[52px] rounded-xl border px-3 text-sm font-semibold tabular-nums transition-colors ${
                              isCurrent
                                ? 'border-[#0038A8] bg-[#EFF6FF] text-[#0038A8] dark:border-[#38BDF8]/60 dark:bg-[#38BDF8]/15 dark:text-[#38BDF8]'
                                : 'border-slate-200/80 bg-white text-slate-700 hover:bg-slate-50 dark:border-white/[0.09] dark:bg-[#111114] dark:text-zinc-200 dark:hover:bg-white/[0.06]'
                            }`}
                          >
                            {preset}
                          </button>
                        );
                      })}

                      <div className="flex items-center gap-1.5">
                        <input
                          type="number"
                          min={1}
                          max={MAX_ITEMS}
                          value={customCountInput}
                          onChange={(e) => setCustomCountInput(e.target.value)}
                          aria-label="Custom item count (1 to 60)"
                          className="min-h-[44px] w-20 rounded-xl border border-slate-200/80 bg-white px-3 text-center text-sm font-semibold tabular-nums text-slate-900 focus:border-[#0038A8] focus:outline-none focus:ring-2 focus:ring-[#0038A8]/20 dark:border-white/[0.09] dark:bg-[#111114] dark:text-[#F4F4F5] dark:focus:border-[#38BDF8]/60 dark:focus:ring-[#38BDF8]/20"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const parsed = Number(customCountInput);
                            if (Number.isFinite(parsed)) {
                              handleApplyItemCount(parsed);
                            }
                          }}
                          className="min-h-[44px] rounded-xl border border-slate-200/80 bg-slate-50 px-3.5 text-sm font-semibold text-slate-700 hover:bg-slate-100 dark:border-white/[0.09] dark:bg-[#111114] dark:text-zinc-200 dark:hover:bg-white/[0.06]"
                        >
                          Apply
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => setShowBulkHelper((prev) => !prev)}
                        aria-expanded={showBulkHelper}
                        className={`ml-auto inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border px-3.5 text-sm font-semibold transition-colors ${
                          showBulkHelper
                            ? 'border-[#0038A8]/40 bg-[#EFF6FF] text-[#0038A8] dark:border-[#38BDF8]/40 dark:bg-[#38BDF8]/15 dark:text-[#38BDF8]'
                            : 'border-slate-200/80 bg-white text-slate-700 hover:bg-slate-50 dark:border-white/[0.09] dark:bg-[#111114] dark:text-zinc-200 dark:hover:bg-white/[0.06]'
                        }`}
                      >
                        <ClipboardPaste className="h-4 w-4" aria-hidden="true" />
                        Bulk Paste Answers
                      </button>
                    </div>
                  </div>
                </div>

                {/* Bulk-Paste Answer String Helper */}
                {showBulkHelper && (
                  <div
                    ref={bulkHelperRef}
                    className="mt-4 scroll-mt-24 rounded-xl border border-slate-200/60 bg-slate-50/75 p-4 dark:border-white/[0.06] dark:bg-[#111114]/90"
                  >
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div>
                        <h3 className="text-sm font-semibold text-slate-900 dark:text-[#F4F4F5]">
                          Bulk-Paste Answer String Helper
                        </h3>
                        <p className="mt-0.5 text-xs text-slate-600 dark:text-[#A1A1AA]">
                          Paste a letter sequence (e.g.{' '}
                          <code className="rounded bg-slate-200/70 px-1 py-0.5 font-mono text-[11px] dark:bg-white/10">
                            ABCDABCD
                          </code>
                          ) or numbered answers (e.g.{' '}
                          <code className="rounded bg-slate-200/70 px-1 py-0.5 font-mono text-[11px] dark:bg-white/10">
                            1. A 2. B 3. T 4. F
                          </code>
                          ).
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowBulkHelper(false)}
                        className="self-start text-xs font-medium text-slate-500 hover:text-slate-700 dark:text-[#A1A1AA] dark:hover:text-[#F4F4F5]"
                      >
                        Hide
                      </button>
                    </div>

                    <div className="mt-3 flex flex-col gap-2.5 sm:flex-row">
                      <textarea
                        rows={2}
                        value={bulkInput}
                        onChange={(e) => {
                          setBulkInput(e.target.value);
                          setBulkNotice(null);
                        }}
                        placeholder="Paste answers here: ABCDABCD... or 1. A 2. B 3. C 4. T"
                        aria-label="Bulk paste answer string"
                        className="min-h-[64px] flex-1 rounded-xl border border-slate-200/80 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0038A8] focus:outline-none focus:ring-2 focus:ring-[#0038A8]/20 dark:border-white/[0.09] dark:bg-[#111114] dark:text-[#F4F4F5] dark:placeholder:text-zinc-500 dark:focus:border-[#38BDF8]/60 dark:focus:ring-[#38BDF8]/20"
                      />
                      <div className="flex flex-row gap-2 sm:flex-col">
                        <button
                          type="button"
                          onClick={handleApplyBulkPaste}
                          className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#0038A8] px-4 text-sm font-semibold text-white hover:bg-[#0F2B5B] dark:bg-[#009BDE] dark:hover:bg-[#0284C7]"
                        >
                          <Sparkles className="h-4 w-4" aria-hidden="true" />
                          Populate Items
                        </button>
                      </div>
                    </div>

                    {bulkNotice && (
                      <p className="mt-2 text-xs font-medium text-[#0038A8] dark:text-[#38BDF8]">
                        {bulkNotice}
                      </p>
                    )}
                  </div>
                )}
              </section>

              {/* Live Summary Strip */}
              <section
                aria-label="Answer key summary"
                className="flex flex-col gap-3 rounded-2xl border border-slate-200/65 bg-white px-5 py-3.5 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_6px_20px_-6px_rgba(15,23,42,0.05)] dark:border-white/[0.07] dark:bg-[#18181B]/95 dark:shadow-[0_1px_2px_rgba(0,0,0,0.45),0_10px_28px_-10px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.04)]"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
                  <div>
                    <span className="text-slate-500 dark:text-[#A1A1AA]">Items: </span>
                    <strong className="font-bold tabular-nums text-slate-900 dark:text-[#F4F4F5]">
                      {editor.items.length}
                    </strong>
                    <span className="text-xs text-slate-400 tabular-nums dark:text-zinc-500">
                      {' '}
                      / {MAX_ITEMS}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 dark:text-[#A1A1AA]">Answered: </span>
                    <strong
                      className={`font-bold tabular-nums ${
                        editorStats.answeredCount === editor.items.length
                          ? 'text-[#15803D] dark:text-[#10B981]'
                          : 'text-[#D97706] dark:text-[#F59E0B]'
                      }`}
                    >
                      {editorStats.answeredCount}/{editor.items.length}
                    </strong>
                  </div>
                  <div className="text-xs text-slate-600 tabular-nums dark:text-[#A1A1AA]">
                    {editorStats.mcqCount} MCQ · {editorStats.tfCount} T/F ·{' '}
                    {editorStats.shortCount} Short
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <div className="flex items-center gap-1.5 text-xs">
                    <span className="text-slate-500 dark:text-[#A1A1AA]">Set all pts:</span>
                    {[1, 2].map((pt) => (
                      <button
                        key={pt}
                        type="button"
                        onClick={() => handleSetAllPoints(pt)}
                        className="min-h-[32px] rounded-lg border border-slate-200/80 bg-slate-50 px-2.5 font-semibold tabular-nums text-slate-700 hover:bg-slate-100 dark:border-white/[0.08] dark:bg-[#111114] dark:text-zinc-200 dark:hover:bg-white/[0.06]"
                      >
                        {pt} pt{pt > 1 ? 's' : ''}
                      </button>
                    ))}
                  </div>

                  <div className="rounded-xl border border-blue-200/70 bg-[#EFF6FF] px-3.5 py-1.5 text-sm font-bold tabular-nums text-[#0F2B5B] dark:border-[#38BDF8]/30 dark:bg-[#38BDF8]/10 dark:text-[#38BDF8]">
                    Total: {formatPoints(liveTotalPoints)} pts
                  </div>
                </div>
                </div>

                {editorShowsGmrcDomains && editorDomainTotals && (
                  <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-slate-200/60 pt-2.5 text-xs dark:border-white/[0.06]">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-slate-600 dark:text-zinc-300">
                        GMRC Domain Split:
                      </span>
                      {!editor.domainGroupId && (
                        <div className="inline-flex rounded-lg border border-slate-200/75 bg-slate-50 p-0.5 dark:border-white/[0.08] dark:bg-[#111114]">
                          {(['ww', 'pt'] as const).map((gType) => (
                            <button
                              key={gType}
                              type="button"
                              onClick={() =>
                                setEditor((prev) =>
                                  prev
                                    ? {
                                        ...prev,
                                        gmrcGroupType: gType,
                                        items: prev.items.map((it) => ({
                                          ...it,
                                          domainCategoryId: resolveDomainCategoryId(
                                            it.domainCategoryId,
                                            gType,
                                          ),
                                        })),
                                      }
                                    : prev,
                                )
                              }
                              className={`rounded-md px-2.5 py-1 text-xs font-semibold transition ${
                                editor.gmrcGroupType === gType
                                  ? 'bg-[#0038A8] text-white dark:bg-[#009BDE]'
                                  : 'text-slate-600 hover:text-slate-900 dark:text-zinc-400'
                              }`}
                            >
                              {gType === 'ww'
                                ? 'WW (Cog / Aff)'
                                : 'PT (Cog / Aff / Beh)'}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {GMRC_DOMAIN_GROUPS[editor.gmrcGroupType].map((d) => (
                        <span
                          key={d.id}
                          className="rounded-lg border border-slate-200/70 bg-slate-50 px-2.5 py-1 font-semibold tabular-nums text-slate-700 dark:border-white/[0.08] dark:bg-[#111114] dark:text-zinc-200"
                        >
                          {d.code} ({d.label}):{' '}
                          {formatPoints(editorDomainTotals[d.id] ?? 0)} pts
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </section>

              {/* Per-Item Answer Builder Rows */}
              <section
                aria-label="Answer key items"
                className="rounded-2xl border border-slate-200/65 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04),0_6px_20px_-6px_rgba(15,23,42,0.05)] dark:border-white/[0.07] dark:bg-[#18181B]/95 dark:shadow-[0_1px_2px_rgba(0,0,0,0.45),0_10px_28px_-10px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.04)]"
              >
                <div className="divide-y divide-slate-200/60 dark:divide-white/[0.06]">
                  {editor.items.map((item) => {
                    const isInvalid = invalidItemNumbers.includes(item.number);
                    const options = getQuestionOptions(item.type);

                    return (
                      <div
                        key={item.number}
                        className={`flex flex-col gap-3 p-4 transition-colors lg:flex-row lg:items-center lg:justify-between ${
                          isInvalid
                            ? 'bg-red-50/70 dark:bg-red-950/20'
                            : 'hover:bg-slate-50/60 dark:hover:bg-white/[0.02]'
                        }`}
                      >
                        {/* Left: Item Number + Bubble Selector / Short Input */}
                        <div className="flex min-w-0 flex-wrap items-center gap-3">
                          <span
                            className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-sm font-bold tabular-nums ${
                              isInvalid
                                ? 'bg-[#CE1126] text-white'
                                : 'border border-slate-200/70 bg-slate-100/80 text-[#0F2B5B] dark:border-white/[0.08] dark:bg-[#111114]/90 dark:text-[#F4F4F5]'
                            }`}
                          >
                            {item.number}
                          </span>

                          {item.type === 'short' ? (
                            <input
                              type="text"
                              value={item.correctAnswer}
                              onChange={(e) =>
                                handleUpdateItem(item.number, {
                                  correctAnswer: e.target.value,
                                })
                              }
                              placeholder="Expected answer (graded on review)"
                              aria-label={`Expected answer for item ${item.number}`}
                              className="min-h-[44px] w-full min-w-0 flex-1 rounded-xl border border-slate-200/80 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0038A8] focus:outline-none focus:ring-2 focus:ring-[#0038A8]/20 sm:w-64 sm:min-w-[220px] dark:border-white/[0.09] dark:bg-[#111114] dark:text-[#F4F4F5] dark:placeholder:text-zinc-500 dark:focus:border-[#38BDF8]/60 dark:focus:ring-[#38BDF8]/20"
                            />
                          ) : (
                            <div
                              role="group"
                              aria-label={`Correct answer for item ${item.number}`}
                              className="flex flex-wrap items-center gap-1.5"
                            >
                              {options.map((opt) => {
                                const selected =
                                  item.correctAnswer.toUpperCase() === opt;
                                return (
                                  <button
                                    key={opt}
                                    type="button"
                                    onClick={() =>
                                      handleUpdateItem(item.number, {
                                        correctAnswer: opt,
                                      })
                                    }
                                    aria-pressed={selected}
                                    className={`inline-flex min-h-[44px] ${
                                      item.type === 'tf' ? 'min-w-[54px]' : 'min-w-[44px]'
                                    } items-center justify-center rounded-full border text-sm font-bold transition-all active:scale-95 ${
                                      selected
                                        ? 'border-[#0038A8] bg-[#0038A8] text-white shadow-xs dark:border-[#009BDE] dark:bg-[#009BDE] dark:text-white'
                                        : 'border-slate-200/80 bg-white text-slate-700 hover:border-[#0038A8]/50 hover:bg-[#EFF6FF] hover:text-[#0038A8] dark:border-white/[0.09] dark:bg-[#111114] dark:text-zinc-200 dark:hover:border-[#38BDF8]/50 dark:hover:bg-[#38BDF8]/10 dark:hover:text-[#38BDF8]'
                                    }`}
                                  >
                                    {opt}
                                  </button>
                                );
                              })}
                            </div>
                          )}
                        </div>

                        {/* Right: Domain (GMRC), Question Type, Points, Remove */}
                        <div className="flex flex-wrap items-center gap-2.5">
                          {editorShowsGmrcDomains && (
                            <select
                              value={resolveDomainCategoryId(
                                item.domainCategoryId,
                                editor.gmrcGroupType,
                              )}
                              onChange={(e) =>
                                handleUpdateItem(item.number, {
                                  domainCategoryId: e.target
                                    .value as GmrcDomainCategoryId,
                                })
                              }
                              aria-label={`Domain for item ${item.number}`}
                              className="min-h-[44px] rounded-xl border border-blue-200/80 bg-[#EFF6FF]/60 px-2.5 text-xs font-semibold text-[#0F2B5B] focus:border-[#0038A8] focus:outline-none focus:ring-2 focus:ring-[#0038A8]/20 dark:border-[#38BDF8]/30 dark:bg-[#38BDF8]/10 dark:text-[#38BDF8]"
                            >
                              {GMRC_DOMAIN_GROUPS[editor.gmrcGroupType].map(
                                (domain) => (
                                  <option key={domain.id} value={domain.id}>
                                    {domain.label} ({domain.code})
                                  </option>
                                ),
                              )}
                            </select>
                          )}

                          <select
                            value={item.type}
                            onChange={(e) =>
                              handleUpdateItem(item.number, {
                                type: e.target.value as QuestionType,
                              })
                            }
                            aria-label={`Question type for item ${item.number}`}
                            className="min-h-[44px] rounded-xl border border-slate-200/80 bg-white px-2.5 text-xs font-semibold text-slate-700 focus:border-[#0038A8] focus:outline-none focus:ring-2 focus:ring-[#0038A8]/20 dark:border-white/[0.09] dark:bg-[#111114] dark:text-zinc-200 dark:focus:border-[#38BDF8]/60 dark:focus:ring-[#38BDF8]/20"
                          >
                            {(Object.keys(QUESTION_TYPE_LABELS) as QuestionType[]).map(
                              (qt) => (
                                <option key={qt} value={qt}>
                                  {QUESTION_TYPE_LABELS[qt]}
                                </option>
                              ),
                            )}
                          </select>

                          <div className="flex items-center gap-1.5">
                            <input
                              type="number"
                              min={0.25}
                              step="any"
                              value={item.points}
                              onChange={(e) =>
                                handleUpdateItem(item.number, {
                                  points: Number(e.target.value),
                                })
                              }
                              aria-label={`Points for item ${item.number}`}
                              className="min-h-[44px] w-20 rounded-xl border border-slate-200/80 bg-white px-2.5 text-center text-sm font-semibold tabular-nums text-slate-900 focus:border-[#0038A8] focus:outline-none focus:ring-2 focus:ring-[#0038A8]/20 dark:border-white/[0.09] dark:bg-[#111114] dark:text-[#F4F4F5] dark:focus:border-[#38BDF8]/60 dark:focus:ring-[#38BDF8]/20"
                            />
                            <span className="text-xs font-medium text-slate-500 dark:text-[#A1A1AA]">
                              pts
                            </span>
                          </div>

                          {editor.items.length > 1 && (
                            <button
                              type="button"
                              onClick={() => handleRemoveItem(item.number)}
                              title={`Remove item #${item.number}`}
                              aria-label={`Remove item ${item.number}`}
                              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-slate-400 transition-colors hover:bg-red-50 hover:text-[#CE1126] dark:text-zinc-500 dark:hover:bg-red-950/35 dark:hover:text-[#F87171]"
                            >
                              <Trash2 className="h-4 w-4" aria-hidden="true" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Add Item + Bottom Save Actions */}
                <datalist id="melc-competency-options">
                  {(quarterCompetencies ?? []).map((comp) => (
                    <option key={comp.id} value={comp.code}>
                      {comp.title}
                    </option>
                  ))}
                </datalist>

                <div className="flex flex-col gap-3 border-t border-slate-200/60 p-4 sm:flex-row sm:items-center sm:justify-between dark:border-white/[0.06]">
                  <button
                    type="button"
                    disabled={editor.items.length >= MAX_ITEMS}
                    onClick={handleAddSingleItem}
                    className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-slate-200/80 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-white/[0.09] dark:bg-[#111114] dark:text-zinc-200 dark:hover:bg-white/[0.06]"
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    Add Item ({editor.items.length}/{MAX_ITEMS})
                  </button>

                  <div className="flex flex-wrap items-center justify-end gap-2.5">
                    <button
                      type="button"
                      onClick={() => setEditor(null)}
                      className="min-h-[44px] rounded-xl border border-slate-200/80 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-white/[0.09] dark:bg-[#111114] dark:text-zinc-200 dark:hover:bg-white/[0.06]"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void handleSave(false)}
                      className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#0038A8]/30 bg-[#EFF6FF] px-4 py-2 text-sm font-semibold text-[#0038A8] hover:bg-blue-100 disabled:opacity-60 dark:border-[#38BDF8]/30 dark:bg-[#38BDF8]/10 dark:text-[#38BDF8] dark:hover:bg-[#38BDF8]/20"
                    >
                      Save Key
                    </button>
                    <button
                      type="button"
                      disabled={saving || downloadingKeyId !== null}
                      onClick={() => void handleSave(true)}
                      className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#0038A8] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0F2B5B] disabled:opacity-60 dark:bg-[#009BDE] dark:hover:bg-[#0284C7]"
                    >
                      <Printer className="h-4 w-4" aria-hidden="true" />
                      Save &amp; Download OMR PDF
                    </button>
                  </div>
                </div>
              </section>
            </div>
          ) : !quarterAnswerKeys || quarterAnswerKeys.length === 0 ? (
            <EmptyState
              icon={<FileCheck2 className="h-7 w-7" aria-hidden="true" />}
              title={`No Answer Keys for Term ${activeQuarter}`}
              description={`Create your first master answer key for ${activeClass?.name ?? 'this class'} to print free offline OMR bubble sheets and scan student papers in Smart Scan.`}
              actionLabel="Create Answer Key"
              onAction={handleStartCreate}
            />
          ) : (
            /* SAVED ANSWER KEYS LIST */
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {quarterAnswerKeys.map((key) => {
                const linked = key.assessmentId
                  ? assessmentById.get(key.assessmentId)
                  : undefined;
                const linkedGroupId =
                  key.domainGroupId ?? linked?.domainGroupId ?? null;
                const linkedGroupSiblings = linkedGroupId
                  ? assessmentsByDomainGroup.get(linkedGroupId) ?? []
                  : [];
                const linkedGroupTotal = linkedGroupSiblings.reduce(
                  (sum, a) => sum + a.totalPoints,
                  0,
                );
                const linkedCat = linked ? categoryById.get(linked.categoryId) : undefined;
                const isDownloading = downloadingKeyId === key.id;
                const isConfirmingDelete = confirmDeleteId === key.id;

                return (
                  <article
                    key={key.id}
                    className="flex min-w-0 flex-col justify-between rounded-2xl border border-slate-200/65 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_6px_20px_-6px_rgba(15,23,42,0.05)] dark:border-white/[0.07] dark:bg-[#18181B]/95 dark:shadow-[0_1px_2px_rgba(0,0,0,0.45),0_10px_28px_-10px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.04)]"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <h2 className="truncate text-lg font-bold text-[#0F2B5B] dark:text-[#F4F4F5]">
                            {key.title}
                          </h2>
                          <p className="mt-0.5 text-xs text-slate-500 tabular-nums dark:text-[#A1A1AA]">
                            Updated {formatRelativeDate(key.updatedAt)}
                          </p>
                        </div>

                        <span className="inline-flex shrink-0 items-center rounded-full border border-slate-200/70 bg-slate-50 px-2.5 py-1 text-xs font-semibold tabular-nums text-slate-700 dark:border-white/[0.08] dark:bg-[#111114]/90 dark:text-zinc-200">
                          {key.choiceCount === 5 ? 'A–E' : 'A–D'}
                        </span>
                      </div>

                      {/* Stats Pills */}
                      <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
                        <span className="inline-flex items-center rounded-lg bg-[#EFF6FF] px-2.5 py-1 font-semibold tabular-nums text-[#0038A8] dark:bg-[#38BDF8]/15 dark:text-[#38BDF8]">
                          {key.items.length} Items
                        </span>
                        <span className="inline-flex items-center rounded-lg bg-emerald-50 px-2.5 py-1 font-semibold tabular-nums text-[#15803D] dark:bg-emerald-950/45 dark:text-[#10B981]">
                          {formatPoints(key.totalPoints)} pts
                        </span>
                      </div>

                      {/* Linked Assessment Well */}
                      <div className="mt-3.5 rounded-xl border border-slate-200/60 bg-slate-50/75 px-3 py-2.5 text-xs dark:border-white/[0.06] dark:bg-[#111114]/90">
                        {linkedGroupSiblings.length > 0 ? (
                          <div className="flex min-w-0 items-center justify-between gap-2">
                            <span className="flex min-w-0 items-center gap-1.5 truncate font-medium text-slate-700 dark:text-zinc-200">
                              <Link2
                                className="h-3.5 w-3.5 shrink-0 text-[#15803D] dark:text-[#10B981]"
                                aria-hidden="true"
                              />
                              <span className="truncate">
                                {(linkedGroupSiblings[0].domainGroupType ?? 'ww').toUpperCase()} ·{' '}
                                {linkedGroupSiblings[0].title}
                              </span>
                            </span>
                            <span className="shrink-0 font-semibold tabular-nums text-slate-500 dark:text-[#A1A1AA]">
                              HPS {linkedGroupTotal}
                            </span>
                          </div>
                        ) : linked ? (
                          <div className="flex min-w-0 items-center justify-between gap-2">
                            <span className="flex min-w-0 items-center gap-1.5 truncate font-medium text-slate-700 dark:text-zinc-200">
                              <Link2
                                className="h-3.5 w-3.5 shrink-0 text-[#15803D] dark:text-[#10B981]"
                                aria-hidden="true"
                              />
                              <span className="truncate">
                                {linkedCat ? `${linkedCat.code} · ` : ''}
                                {linked.title}
                              </span>
                            </span>
                            <span className="shrink-0 font-semibold tabular-nums text-slate-500 dark:text-[#A1A1AA]">
                              HPS {linked.totalPoints}
                            </span>
                          </div>
                        ) : (
                          <span className="text-slate-500 dark:text-[#A1A1AA]">
                            Not linked to a Class Record assessment yet (you can link on Edit or during Smart Scan).
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Card Actions */}
                    <div className="mt-4 space-y-2.5 border-t border-slate-200/60 pt-4 dark:border-white/[0.06]">
                      <button
                        type="button"
                        disabled={downloadingKeyId !== null}
                        onClick={() => void handleDownloadPdf(key)}
                        className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-slate-200/80 bg-white px-3.5 text-sm font-semibold text-[#0F2B5B] transition-colors hover:border-[#0038A8]/50 hover:bg-[#EFF6FF] hover:text-[#0038A8] disabled:opacity-60 dark:border-white/[0.09] dark:bg-[#111114] dark:text-[#F4F4F5] dark:hover:border-[#38BDF8]/50 dark:hover:bg-[#38BDF8]/10 dark:hover:text-[#38BDF8]"
                      >
                        {isDownloading ? (
                          <>
                            <Loader2
                              className="h-4 w-4 animate-spin"
                              aria-hidden="true"
                            />
                            Generating...
                          </>
                        ) : (
                          <>
                            <Download className="h-4 w-4" aria-hidden="true" />
                            Download OMR PDF
                          </>
                        )}
                      </button>

                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        <button
                          type="button"
                          onClick={() => void handleOpenInSmartScan(key)}
                          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#0038A8] px-3.5 text-sm font-semibold text-white transition-colors hover:bg-[#0F2B5B] dark:bg-[#009BDE] dark:hover:bg-[#0284C7]"
                        >
                          <Camera className="h-4 w-4" aria-hidden="true" />
                          Open in Smart Scan
                        </button>

                        <button
                          type="button"
                          onClick={() => void handleOpenManualEntry(key)}
                          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[#0038A8]/30 bg-[#EFF6FF] px-3.5 text-sm font-semibold text-[#0038A8] transition-colors hover:bg-blue-100/80 dark:border-[#38BDF8]/30 dark:bg-[#38BDF8]/12 dark:text-[#38BDF8] dark:hover:bg-[#38BDF8]/20"
                        >
                          <PenLine className="h-4 w-4" aria-hidden="true" />
                          Manual Entry
                        </button>
                      </div>

                      {isConfirmingDelete ? (
                        <div className="flex items-center justify-between gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs dark:border-red-500/30 dark:bg-red-950/35">
                          <span className="font-semibold text-[#CE1126] dark:text-[#F87171]">
                            Delete this answer key?
                          </span>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="min-h-[36px] rounded-lg border border-slate-200 bg-white px-2.5 font-medium text-slate-700 hover:bg-slate-50 dark:border-white/[0.09] dark:bg-[#111114] dark:text-zinc-200"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDeleteKey(key)}
                              className="min-h-[36px] rounded-lg bg-[#CE1126] px-2.5 font-semibold text-white hover:bg-red-700"
                            >
                              Delete
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleStartEdit(key)}
                            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-3 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:text-zinc-200 dark:hover:bg-white/[0.06]"
                          >
                            <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDuplicateKey(key)}
                            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-3 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:text-zinc-200 dark:hover:bg-white/[0.06]"
                          >
                            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                            Duplicate
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(key.id)}
                            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-3 text-xs font-semibold text-[#CE1126] hover:bg-red-50 dark:text-[#F87171] dark:hover:bg-red-950/35"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            Delete
                          </button>
                        </div>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* Quick Create Assessment & Link Modal */}
      {showQuickAssessmentModal && activeProfile && editor && (
        <QuickAssessmentModal
          categories={activeProfile.categories}
          isGmrc={isGmrc}
          initialTitle={editor.title.trim()}
          initialTotalPoints={liveTotalPoints || editor.items.length}
          onSave={handleCreateAndLinkAssessment}
          onClose={() => setShowQuickAssessmentModal(false)}
        />
      )}
    </div>
  );
}

export default AnswerKeysPage;
