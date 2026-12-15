import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  AlertCircle,
  Archive,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ClipboardList,
  Download,
  Edit3,
  FileSpreadsheet,
  Plus,
  Table2,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { db } from '../db/database';
import {
  createAssessment,
  softDeleteAssessment,
  updateAssessment,
  updateSettings,
  upsertSubmission,
} from '../db/repositories';
import {
  computeStudentFinalSummary,
  computeStudentQuarterGrade,
  GMRC_DOMAIN_GROUPS,
  getDomainGroupTypeFromCategoryId,
  isGmrcProfile,
} from '../lib/grading';
import {
  exportClassToXlsx,
  exportSectionAllTermsZip,
  exportSectionTermToXlsx,
} from '../lib/export';
import { GuideToggleButton, PageGuide } from '../components/PageGuide';
import { EmptyState } from '../components/EmptyState';
import { useResetModalScroll } from '../lib/hooks/useAutoScrollIntoView';
import type {
  Assessment,
  GmrcDomainGroupType,
  GradingCategory,
  GradingProfile,
  Quarter,
  Student,
  Submission,
} from '../types/models';

const QUARTERS: Quarter[] = [1, 2, 3];

function sortStudentsAlphabetically(list: Student[]): Student[] {
  return [...list].sort((a, b) => {
    const lastCmp = a.lastName.localeCompare(b.lastName, undefined, {
      sensitivity: 'base',
    });
    if (lastCmp !== 0) return lastCmp;
    return a.firstName.localeCompare(b.firstName, undefined, {
      sensitivity: 'base',
    });
  });
}

function formatStudentDisplayName(student: Student): string {
  const mi = student.middleInitial.trim()
    ? ` ${student.middleInitial.trim().replace(/\.$/, '')}.`
    : '';
  return `${student.lastName}, ${student.firstName}${mi}`;
}

function getTodayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

interface ScoreCellProps {
  assessment: Assessment;
  studentId: string;
  submission?: Submission;
  large?: boolean;
}

const ScoreCell: React.FC<ScoreCellProps> = ({
  assessment,
  studentId,
  submission,
  large = false,
}) => {
  const isExcused = submission?.status === 'excused';
  const savedDisplay =
    !isExcused && submission?.score !== null && submission?.score !== undefined
      ? String(submission.score)
      : '';

  const [focused, setFocused] = useState(false);
  const [draft, setDraft] = useState(savedDisplay);
  const [invalid, setInvalid] = useState(false);

  useEffect(() => {
    if (!focused) {
      setDraft(savedDisplay);
      setInvalid(false);
    }
  }, [savedDisplay, focused, isExcused]);

  const handleInputChange = (raw: string) => {
    setDraft(raw);
    const trimmed = raw.trim();
    if (trimmed === '') {
      setInvalid(false);
      void upsertSubmission({
        assessmentId: assessment.id,
        studentId,
        score: null,
        status: 'missing',
        scanMethod: 'manual',
      });
      return;
    }

    const parsed = Number(trimmed);
    if (
      !Number.isFinite(parsed) ||
      parsed < 0 ||
      parsed > assessment.totalPoints
    ) {
      setInvalid(true);
      return;
    }

    setInvalid(false);
    void upsertSubmission({
      assessmentId: assessment.id,
      studentId,
      score: parsed,
      status: 'graded',
      scanMethod: 'manual',
    });
  };

  const handleBlur = () => {
    setFocused(false);
    if (invalid) {
      setDraft(savedDisplay);
      setInvalid(false);
    }
  };

  const handleToggleExcused = () => {
    if (isExcused) {
      void upsertSubmission({
        assessmentId: assessment.id,
        studentId,
        score: null,
        status: 'missing',
        scanMethod: 'manual',
      });
    } else {
      setInvalid(false);
      void upsertSubmission({
        assessmentId: assessment.id,
        studentId,
        score: null,
        status: 'excused',
        scanMethod: 'manual',
      });
    }
  };

  if (large) {
    return (
      <div className="flex items-center gap-2">
        <div className="relative flex items-center">
          <input
            type="number"
            inputMode="decimal"
            min={0}
            max={assessment.totalPoints}
            step="any"
            disabled={isExcused}
            value={isExcused ? '' : draft}
            placeholder={isExcused ? 'EX' : '—'}
            onFocus={() => setFocused(true)}
            onBlur={handleBlur}
            onChange={(e) => handleInputChange(e.target.value)}
            aria-label={`Score for ${assessment.title}`}
            className={`min-h-[48px] w-24 rounded-xl border px-3 py-2 text-center text-base font-semibold tabular-nums transition focus:outline-none focus:ring-2 ${
              isExcused
                ? 'border-amber-200/80 bg-amber-50 text-amber-800 placeholder:text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-[#F59E0B] dark:placeholder:text-[#F59E0B]'
                : invalid
                  ? 'border-[#CE1126] bg-[#FEF2F2] text-[#CE1126] focus:ring-[#CE1126]/30 dark:border-[#F87171]/60 dark:bg-red-500/15 dark:text-[#F87171]'
                  : 'border-slate-300/75 bg-white text-slate-900 focus:border-[#0038A8] focus:ring-[#0038A8]/20 dark:border-white/[0.09] dark:bg-[#111114] dark:text-[#F4F4F5] dark:focus:border-[#38BDF8]/60 dark:focus:ring-[#38BDF8]/20'
            }`}
          />
          <span className="ml-1.5 text-xs font-medium tabular-nums text-slate-500 dark:text-[#A1A1AA]">
            / {assessment.totalPoints}
          </span>
        </div>
        <button
          type="button"
          onClick={handleToggleExcused}
          title={isExcused ? 'Clear Excused status' : 'Mark student as Excused (EX)'}
          className={`min-h-[48px] rounded-xl border px-3 text-xs font-bold transition ${
            isExcused
              ? 'border-amber-300 bg-amber-100 text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/20 dark:text-[#F59E0B]'
              : 'border-slate-200/75 bg-slate-50 text-slate-500 hover:border-amber-200 hover:bg-amber-50 hover:text-amber-800 dark:border-white/[0.08] dark:bg-white/[0.04] dark:text-[#A1A1AA] dark:hover:border-amber-500/30 dark:hover:bg-amber-500/15 dark:hover:text-[#F59E0B]'
          }`}
        >
          EX
        </button>
      </div>
    );
  }

  return (
    <div className="flex items-center justify-center gap-1">
      <input
        type="number"
        inputMode="decimal"
        min={0}
        max={assessment.totalPoints}
        step="any"
        disabled={isExcused}
        value={isExcused ? '' : draft}
        placeholder={isExcused ? 'EX' : ''}
        title={
          invalid
            ? `Score must be between 0 and ${assessment.totalPoints}`
            : `${assessment.title} (HPS: ${assessment.totalPoints})`
        }
        onFocus={() => setFocused(true)}
        onBlur={handleBlur}
        onChange={(e) => handleInputChange(e.target.value)}
        aria-label={`Score for ${assessment.title}`}
        className={`h-9 w-14 rounded-md border px-1.5 text-center text-xs font-medium tabular-nums transition focus:outline-none focus:ring-2 ${
          isExcused
            ? 'border-amber-200/80 bg-amber-50 font-semibold text-amber-800 placeholder:text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-[#F59E0B] dark:placeholder:text-[#F59E0B]'
            : invalid
              ? 'border-[#CE1126] bg-[#FEF2F2] text-[#CE1126] focus:ring-[#CE1126]/30 dark:border-[#F87171]/60 dark:bg-red-500/15 dark:text-[#F87171]'
              : 'border-slate-200/80 bg-white text-slate-900 focus:border-[#0038A8] focus:ring-[#0038A8]/20 dark:border-white/[0.09] dark:bg-[#111114] dark:text-[#F4F4F5] dark:focus:border-[#38BDF8]/60 dark:focus:ring-[#38BDF8]/20'
        }`}
      />
      <button
        type="button"
        onClick={handleToggleExcused}
        title={isExcused ? 'Clear Excused (EX)' : 'Mark Excused (EX)'}
        className={`h-7 rounded px-1.5 text-[10px] font-bold transition ${
          isExcused
            ? 'bg-amber-200 text-amber-900 dark:bg-amber-500/20 dark:text-[#F59E0B]'
            : 'text-slate-400 hover:bg-amber-50 hover:text-amber-800 dark:text-zinc-500 dark:hover:bg-amber-500/15 dark:hover:text-[#F59E0B]'
        }`}
      >
        EX
      </button>
    </div>
  );
};

interface AssessmentModalProps {
  categories: GradingCategory[];
  isGmrc: boolean;
  editingAssessment: Assessment | null;
  editingGroupAssessments?: Assessment[];
  defaultCategoryId: string;
  onSave: (data: {
    categoryId: string;
    title: string;
    date: string;
    totalPoints: number;
    gmrcGroup?: {
      groupType: GmrcDomainGroupType;
      domainPoints: Record<string, number>;
    };
  }) => Promise<void>;
  onDelete?: (assessment: Assessment) => Promise<void>;
  onClose: () => void;
}

const AssessmentModal: React.FC<AssessmentModalProps> = ({
  categories,
  isGmrc,
  editingAssessment,
  editingGroupAssessments = [],
  defaultCategoryId,
  onSave,
  onDelete,
  onClose,
}) => {
  const initialGmrcType: GmrcDomainGroupType | null = useMemo(() => {
    if (!isGmrc) return null;
    if (editingAssessment) {
      return (
        editingAssessment.domainGroupType ??
        getDomainGroupTypeFromCategoryId(editingAssessment.categoryId)
      );
    }
    return getDomainGroupTypeFromCategoryId(defaultCategoryId);
  }, [isGmrc, editingAssessment, defaultCategoryId]);

  const initialSelection = isGmrc
    ? initialGmrcType === 'ww'
      ? 'group:ww'
      : initialGmrcType === 'pt'
        ? 'group:pt'
        : editingAssessment?.categoryId ??
          (defaultCategoryId === 'ex' ? 'ex' : 'group:ww')
    : editingAssessment?.categoryId ?? defaultCategoryId;

  const [categorySelection, setCategorySelection] = useState(initialSelection);
  const [title, setTitle] = useState(editingAssessment?.title ?? '');
  const [date, setDate] = useState(
    editingAssessment?.date ?? getTodayIsoDate()
  );
  const [totalPoints, setTotalPoints] = useState<string>(
    editingAssessment ? String(editingAssessment.totalPoints) : '20'
  );
  const [domainPoints, setDomainPoints] = useState<Record<string, string>>(() => {
    const initial: Record<string, string> = {
      ww_cog: '10',
      ww_aff: '10',
      pt_cog: '10',
      pt_aff: '10',
      pt_beh: '10',
    };
    if (editingGroupAssessments.length > 0) {
      for (const a of editingGroupAssessments) {
        initial[a.categoryId] = String(a.totalPoints);
      }
    } else if (editingAssessment) {
      initial[editingAssessment.categoryId] = String(editingAssessment.totalPoints);
    }
    return initial;
  });
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const modalCardRef = useResetModalScroll<HTMLDivElement>(
    true,
    editingAssessment?.id ?? 'new',
  );

  const activeGroupType: GmrcDomainGroupType | null =
    categorySelection === 'group:ww'
      ? 'ww'
      : categorySelection === 'group:pt'
        ? 'pt'
        : null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const trimmedTitle = title.trim();

    if (!categorySelection) {
      setError('Please choose a grading category.');
      return;
    }
    if (!trimmedTitle) {
      setError('Please enter an assessment title (e.g., WW #1: Fractions Quiz).');
      return;
    }

    if (activeGroupType) {
      const domains = GMRC_DOMAIN_GROUPS[activeGroupType];
      const parsedMap: Record<string, number> = {};
      let sum = 0;
      for (const d of domains) {
        const raw = domainPoints[d.id] ?? '0';
        const val = Number(raw === '' ? '0' : raw);
        if (!Number.isFinite(val) || val < 0) {
          setError(`${d.label} (${d.code}) points cannot be negative.`);
          return;
        }
        parsedMap[d.id] = val;
        sum += val;
      }
      if (sum <= 0) {
        setError('Total points across domains must be greater than 0.');
        return;
      }

      setSaving(true);
      try {
        await onSave({
          categoryId: domains[0].id,
          title: trimmedTitle,
          date: date || getTodayIsoDate(),
          totalPoints: sum,
          gmrcGroup: {
            groupType: activeGroupType,
            domainPoints: parsedMap,
          },
        });
      } catch (err) {
        setError(
          err instanceof Error ? err.message : 'Unable to save assessment.'
        );
      } finally {
        setSaving(false);
      }
      return;
    }

    const hps = Number(totalPoints);
    if (!Number.isFinite(hps) || hps <= 0) {
      setError('Highest Possible Score (HPS) must be greater than 0.');
      return;
    }

    setSaving(true);
    try {
      await onSave({
        categoryId: categorySelection,
        title: trimmedTitle,
        date: date || getTodayIsoDate(),
        totalPoints: hps,
      });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to save assessment.'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[2px] dark:bg-black/75">
      <div
        ref={modalCardRef}
        className="max-h-[92dvh] w-full max-w-md overflow-y-auto overscroll-y-contain rounded-2xl border border-slate-200/65 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04),0_6px_20px_-6px_rgba(15,23,42,0.05)] dark:border-white/[0.07] dark:bg-[#18181B]/95 dark:shadow-[0_1px_2px_rgba(0,0,0,0.45),0_10px_28px_-10px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.04)]"
      >
        <div className="flex items-center justify-between bg-[#0F2B5B] px-5 py-4 text-white dark:border-b dark:border-white/[0.06] dark:bg-[#111114]/90">
          <h2 className="text-base font-semibold">
            {editingAssessment ? 'Edit Assessment' : 'Add New Assessment'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-lg text-blue-100 hover:bg-white/10 hover:text-white"
            aria-label="Close modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          {error && (
            <div className="flex items-start gap-2 rounded-xl border border-[#CE1126]/30 bg-[#FEF2F2] p-3 text-xs font-medium text-[#CE1126] dark:border-red-500/25 dark:bg-red-500/10 dark:text-[#F87171]">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-zinc-300">
              Component / Category
            </label>
            <select
              value={categorySelection}
              onChange={(e) => setCategorySelection(e.target.value)}
              disabled={Boolean(editingAssessment?.domainGroupId)}
              className="min-h-[44px] w-full rounded-xl border border-slate-300/75 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0038A8] focus:outline-none focus:ring-2 focus:ring-[#0038A8]/20 disabled:opacity-60 dark:border-white/[0.09] dark:bg-[#111114] dark:text-[#F4F4F5] dark:focus:border-[#38BDF8]/60 dark:focus:ring-[#38BDF8]/20"
            >
              {isGmrc ? (
                <>
                  <option value="group:ww">
                    WW — Written Work (Cognitive & Affective)
                  </option>
                  <option value="group:pt">
                    PT — Performance Task (Cognitive, Affective & Behavioral)
                  </option>
                  {categories
                    .filter((c) => c.id === 'ex')
                    .map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.code} — {cat.name}
                      </option>
                    ))}
                </>
              ) : (
                categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.code} — {cat.name}
                  </option>
                ))
              )}
            </select>
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-zinc-300">
              Assessment Title
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={
                isGmrc ? 'e.g., WW #1: Respect & Honesty' : 'e.g., WW #1: Fractions Quiz'
              }
              autoFocus
              className="min-h-[44px] w-full rounded-xl border border-slate-300/75 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-[#0038A8] focus:outline-none focus:ring-2 focus:ring-[#0038A8]/20 dark:border-white/[0.09] dark:bg-[#111114] dark:text-[#F4F4F5] dark:placeholder:text-zinc-500 dark:focus:border-[#38BDF8]/60 dark:focus:ring-[#38BDF8]/20"
            />
          </div>

          <div className={activeGroupType ? 'space-y-3' : 'grid grid-cols-2 gap-3'}>
            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-zinc-300">
                Date
              </label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-slate-300/75 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0038A8] focus:outline-none focus:ring-2 focus:ring-[#0038A8]/20 dark:border-white/[0.09] dark:bg-[#111114] dark:text-[#F4F4F5] dark:focus:border-[#38BDF8]/60 dark:focus:ring-[#38BDF8]/20"
              />
            </div>

            {activeGroupType ? (
              <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 dark:border-white/[0.08] dark:bg-white/[0.03]">
                <p className="mb-2 text-xs font-semibold text-slate-700 dark:text-zinc-300">
                  Points per Domain (auto-splits into{' '}
                  {GMRC_DOMAIN_GROUPS[activeGroupType].map((d) => d.code).join(' | ')})
                </p>
                <div
                  className={`grid gap-2 ${
                    activeGroupType === 'pt' ? 'grid-cols-3' : 'grid-cols-2'
                  }`}
                >
                  {GMRC_DOMAIN_GROUPS[activeGroupType].map((domain) => (
                    <div key={domain.id}>
                      <label className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-zinc-400">
                        {domain.label} ({domain.code})
                      </label>
                      <input
                        type="number"
                        min={0}
                        step="any"
                        value={domainPoints[domain.id] ?? '0'}
                        onChange={(e) =>
                          setDomainPoints((prev) => ({
                            ...prev,
                            [domain.id]: e.target.value,
                          }))
                        }
                        className="min-h-[40px] w-full rounded-lg border border-slate-300/75 bg-white px-2.5 py-1.5 text-sm tabular-nums text-slate-900 focus:border-[#0038A8] focus:outline-none focus:ring-2 focus:ring-[#0038A8]/20 dark:border-white/[0.09] dark:bg-[#111114] dark:text-[#F4F4F5]"
                      />
                    </div>
                  ))}
                </div>
                <p className="mt-1.5 text-[11px] text-slate-500 dark:text-zinc-400">
                  Any domain can be 0 (or auto-filled when linked to an Answer Key).
                </p>
              </div>
            ) : (
              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-zinc-300">
                  HPS (Total Points)
                </label>
                <input
                  type="number"
                  min={1}
                  step="any"
                  value={totalPoints}
                  onChange={(e) => setTotalPoints(e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-slate-300/75 bg-white px-3 py-2 text-sm tabular-nums text-slate-900 focus:border-[#0038A8] focus:outline-none focus:ring-2 focus:ring-[#0038A8]/20 dark:border-white/[0.09] dark:bg-[#111114] dark:text-[#F4F4F5] dark:focus:border-[#38BDF8]/60 dark:focus:ring-[#38BDF8]/20"
                />
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/60 pt-4 dark:border-white/[0.06]">
            {editingAssessment && onDelete ? (
              confirmDelete ? (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={async () => {
                      setSaving(true);
                      try {
                        await onDelete(editingAssessment);
                      } finally {
                        setSaving(false);
                      }
                    }}
                    className="min-h-[44px] rounded-xl bg-[#CE1126] px-3.5 py-2 text-xs font-semibold text-white hover:bg-red-800"
                  >
                    Confirm Delete
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="min-h-[44px] rounded-xl border border-slate-300/75 px-3 py-2 text-xs font-medium text-slate-600 dark:border-white/[0.08] dark:text-zinc-300"
                  >
                    Keep
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-red-200/80 bg-[#FEF2F2] px-3.5 py-2 text-xs font-semibold text-[#CE1126] hover:bg-red-100 dark:border-red-500/25 dark:bg-red-500/10 dark:text-[#F87171] dark:hover:bg-red-500/20"
                >
                  <Trash2 className="h-4 w-4" />
                  Delete
                </button>
              )
            ) : (
              <span />
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] rounded-xl border border-slate-300/75 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-white/[0.08] dark:bg-white/[0.04] dark:text-zinc-200 dark:hover:bg-white/[0.08]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="min-h-[44px] rounded-xl bg-[#0038A8] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0F2B5B] disabled:opacity-60 dark:bg-[#009BDE] dark:hover:bg-[#0284C7]"
              >
                {saving
                  ? 'Saving...'
                  : editingAssessment
                    ? 'Save Changes'
                    : 'Add Assessment'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};

export function ClassRecordPage() {
  const navigate = useNavigate();

  const [viewMode, setViewMode] = useState<'quarter' | 'summary'>('quarter');
  const [mobileTab, setMobileTab] = useState<string>('summary');
  const [mobileFullTable, setMobileFullTable] = useState(false);
  const [selectedMobileAssessmentByCat, setSelectedMobileAssessmentByCat] =
    useState<Record<string, string>>({});

  const [assessmentModal, setAssessmentModal] = useState<{
    open: boolean;
    editing: Assessment | null;
    defaultCategoryId: string;
  }>({ open: false, editing: null, defaultCategoryId: '' });

  const [exporting, setExporting] = useState(false);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const exportMenuRef = useRef<HTMLDivElement | null>(null);
  const [exportFeedback, setExportFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  useEffect(() => {
    if (!exportMenuOpen) return;
    const handleOutsideClick = (event: MouseEvent) => {
      if (
        exportMenuRef.current &&
        !exportMenuRef.current.contains(event.target as Node)
      ) {
        setExportMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [exportMenuOpen]);

  const settings = useLiveQuery(() => db.appSettings.get('singleton'), []);
  const classes = useLiveQuery(
    () => db.classes.filter((c) => c.deletedAt === null).toArray(),
    []
  );
  const gradingProfiles = useLiveQuery(
    () => db.gradingProfiles.filter((p) => p.deletedAt === null).toArray(),
    []
  );

  const sortedClasses = useMemo(
    () => [...(classes ?? [])].sort((a, b) => a.name.localeCompare(b.name)),
    [classes]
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
      const match = gradingProfiles.find(
        (p) => p.id === activeClass.gradingProfileId
      );
      if (match) return match;
    }
    return gradingProfiles[0];
  }, [gradingProfiles, activeClass]);

  const students = useLiveQuery(
    async () => {
      if (!activeClassId) return [] as Student[];
      return db.students
        .where('classId')
        .equals(activeClassId)
        .filter((s) => s.deletedAt === null)
        .toArray();
    },
    [activeClassId]
  );

  const allClassAssessments = useLiveQuery(
    async () => {
      if (!activeClassId) return [] as Assessment[];
      return db.assessments
        .where('classId')
        .equals(activeClassId)
        .filter((a) => a.deletedAt === null)
        .toArray();
    },
    [activeClassId]
  );

  const assessmentIds = useMemo(
    () => (allClassAssessments ?? []).map((a) => a.id),
    [allClassAssessments]
  );

  const allClassSubmissions = useLiveQuery(
    async () => {
      if (assessmentIds.length === 0) return [] as Submission[];
      return db.submissions
        .where('assessmentId')
        .anyOf(assessmentIds)
        .filter((s) => s.deletedAt === null)
        .toArray();
    },
    [assessmentIds.join(',')]
  );

  const maleStudents = useMemo(
    () =>
      sortStudentsAlphabetically(
        (students ?? []).filter((s) => s.gender === 'M')
      ),
    [students]
  );

  const femaleStudents = useMemo(
    () =>
      sortStudentsAlphabetically(
        (students ?? []).filter((s) => s.gender === 'F')
      ),
    [students]
  );

  const quarterAssessments = useMemo(() => {
    return [...(allClassAssessments ?? [])]
      .filter((a) => a.quarter === activeQuarter)
      .sort((a, b) => a.orderIndex - b.orderIndex);
  }, [allClassAssessments, activeQuarter]);

  const isGmrc = isGmrcProfile(activeProfile);

  const assessmentsByCategory = useMemo(() => {
    const map = new Map<string, Assessment[]>();
    for (const cat of activeProfile?.categories ?? []) {
      map.set(cat.id, []);
    }
    for (const a of quarterAssessments) {
      if (a.domainGroupId && a.totalPoints <= 0) {
        continue;
      }
      const list = map.get(a.categoryId);
      if (list) {
        list.push(a);
      } else {
        map.set(a.categoryId, [a]);
      }
    }
    return map;
  }, [activeProfile, quarterAssessments]);

  const submissionLookup = useMemo(() => {
    const map = new Map<string, Submission>();
    for (const sub of allClassSubmissions ?? []) {
      map.set(`${sub.assessmentId}:${sub.studentId}`, sub);
    }
    return map;
  }, [allClassSubmissions]);

  const quarterGradesByStudent = useMemo(() => {
    const map = new Map<
      string,
      ReturnType<typeof computeStudentQuarterGrade>
    >();
    if (!activeProfile) return map;
    for (const student of students ?? []) {
      map.set(
        student.id,
        computeStudentQuarterGrade(
          student.id,
          quarterAssessments,
          allClassSubmissions ?? [],
          activeProfile
        )
      );
    }
    return map;
  }, [students, quarterAssessments, allClassSubmissions, activeProfile]);

  const finalSummariesByStudent = useMemo(() => {
    const map = new Map<
      string,
      ReturnType<typeof computeStudentFinalSummary>
    >();
    if (!activeProfile) return map;

    const assessmentsByQuarter: Record<Quarter, Assessment[]> = {
      1: [],
      2: [],
      3: [],
    };
    for (const a of allClassAssessments ?? []) {
      if (a.quarter === 1 || a.quarter === 2 || a.quarter === 3) {
        assessmentsByQuarter[a.quarter].push(a);
      }
    }

    for (const student of students ?? []) {
      const qGrades: Record<Quarter, number | null> = {
        1: null,
        2: null,
        3: null,
      };
      for (const q of QUARTERS) {
        const res = computeStudentQuarterGrade(
          student.id,
          assessmentsByQuarter[q],
          allClassSubmissions ?? [],
          activeProfile
        );
        qGrades[q] = res.transmutedGrade;
      }
      map.set(
        student.id,
        computeStudentFinalSummary(
          student.id,
          qGrades,
          activeProfile.passingGrade
        )
      );
    }
    return map;
  }, [students, allClassAssessments, allClassSubmissions, activeProfile]);

  // Ensure mobileTab stays valid when switching classes/profiles
  useEffect(() => {
    if (!activeProfile) return;
    if (
      mobileTab !== 'summary' &&
      !activeProfile.categories.some((c) => c.id === mobileTab)
    ) {
      setMobileTab('summary');
    }
  }, [activeProfile, mobileTab]);

  const handleOpenAddAssessment = (categoryId?: string) => {
    const fallbackCat =
      categoryId ?? activeProfile?.categories[0]?.id ?? '';
    setAssessmentModal({
      open: true,
      editing: null,
      defaultCategoryId: fallbackCat,
    });
  };

  const handleSaveAssessment = async (data: {
    categoryId: string;
    title: string;
    date: string;
    totalPoints: number;
    gmrcGroup?: {
      groupType: GmrcDomainGroupType;
      domainPoints: Record<string, number>;
    };
  }) => {
    if (!activeClassId) return;
    if (assessmentModal.editing) {
      const editing = assessmentModal.editing;
      if (editing.domainGroupId && data.gmrcGroup) {
        const siblings = quarterAssessments.filter(
          (a) => a.domainGroupId === editing.domainGroupId,
        );
        const siblingByCat = new Map(siblings.map((s) => [s.categoryId, s]));
        for (const domain of GMRC_DOMAIN_GROUPS[data.gmrcGroup.groupType]) {
          const pts = data.gmrcGroup.domainPoints[domain.id] ?? 0;
          const existing = siblingByCat.get(domain.id);
          if (existing) {
            await updateAssessment(existing.id, {
              title: data.title,
              date: data.date,
              totalPoints: pts,
            });
          } else {
            await createAssessment({
              classId: activeClassId,
              quarter: activeQuarter,
              categoryId: domain.id,
              title: data.title,
              date: data.date,
              totalPoints: pts,
              domainGroupId: editing.domainGroupId,
              domainGroupType: data.gmrcGroup.groupType,
            });
          }
        }
      } else {
        await updateAssessment(editing.id, {
          categoryId: data.categoryId,
          title: data.title,
          date: data.date,
          totalPoints: data.totalPoints,
        });
      }
    } else if (data.gmrcGroup) {
      const groupId = crypto.randomUUID();
      let firstCreated: Assessment | null = null;
      for (const domain of GMRC_DOMAIN_GROUPS[data.gmrcGroup.groupType]) {
        const pts = data.gmrcGroup.domainPoints[domain.id] ?? 0;
        const created = await createAssessment({
          classId: activeClassId,
          quarter: activeQuarter,
          categoryId: domain.id,
          title: data.title,
          date: data.date,
          totalPoints: pts,
          domainGroupId: groupId,
          domainGroupType: data.gmrcGroup.groupType,
        });
        if (!firstCreated && pts > 0) {
          firstCreated = created;
        }
      }
      if (firstCreated) {
        setSelectedMobileAssessmentByCat((prev) => ({
          ...prev,
          [firstCreated.categoryId]: firstCreated.id,
        }));
      }
    } else {
      const created = await createAssessment({
        classId: activeClassId,
        quarter: activeQuarter,
        categoryId: data.categoryId,
        title: data.title,
        date: data.date,
        totalPoints: data.totalPoints,
      });
      setSelectedMobileAssessmentByCat((prev) => ({
        ...prev,
        [data.categoryId]: created.id,
      }));
    }
    setAssessmentModal({ open: false, editing: null, defaultCategoryId: '' });
  };

  const handleDeleteAssessment = async (assessment: Assessment) => {
    if (assessment.domainGroupId) {
      const siblings = (allClassAssessments ?? []).filter(
        (a) => a.domainGroupId === assessment.domainGroupId,
      );
      for (const sibling of siblings) {
        await softDeleteAssessment(sibling.id);
      }
    } else {
      await softDeleteAssessment(assessment.id);
    }
    setAssessmentModal({ open: false, editing: null, defaultCategoryId: '' });
  };

  const handleExportSectionTerm = async (term: Quarter) => {
    if (!activeClassId || exporting) return;
    setExportMenuOpen(false);
    setExporting(true);
    setExportFeedback(null);
    try {
      const { filename, status } = await exportSectionTermToXlsx(activeClassId, term);
      if (status === 'cancelled') return;
      setExportFeedback({
        type: 'success',
        message: `Downloaded ${filename} (All section subjects + Input Data & Summary for Term ${term}).`,
      });
      setTimeout(() => setExportFeedback(null), 5000);
    } catch (err) {
      setExportFeedback({
        type: 'error',
        message:
          err instanceof Error
            ? err.message
            : `Unable to generate Term ${term} .xlsx workbook.`,
      });
    } finally {
      setExporting(false);
    }
  };

  const handleExportAllGradesZip = async () => {
    if (!activeClassId || exporting) return;
    setExportMenuOpen(false);
    setExporting(true);
    setExportFeedback(null);
    try {
      const { filename, status } = await exportSectionAllTermsZip(activeClassId);
      if (status === 'cancelled') return;
      setExportFeedback({
        type: 'success',
        message: `Downloaded ${filename} (Term 1, Term 2, Term 3 & Final Summary T1–T3 workbooks).`,
      });
      setTimeout(() => setExportFeedback(null), 5000);
    } catch (err) {
      setExportFeedback({
        type: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'Unable to generate All Grades .zip bundle.',
      });
    } finally {
      setExporting(false);
    }
  };

  const handleExportXlsx = async () => {
    if (!activeClassId || exporting) return;
    setExportMenuOpen(false);
    setExporting(true);
    setExportFeedback(null);
    try {
      const { filename, status } = await exportClassToXlsx(activeClassId);
      if (status === 'cancelled') return;
      setExportFeedback({
        type: 'success',
        message: `Downloaded ${filename} (Current subject: Term 1–3, Final Grades & Helper sheets).`,
      });
      setTimeout(() => setExportFeedback(null), 5000);
    } catch (err) {
      setExportFeedback({
        type: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'Unable to generate DepEd .xlsx workbook.',
      });
    } finally {
      setExporting(false);
    }
  };

  const totalStudentsCount = (students ?? []).length;

  const quarterStats = useMemo(() => {
    let gradedStudents = 0;
    let atRisk = 0;
    let sum = 0;
    for (const res of quarterGradesByStudent.values()) {
      if (res.transmutedGrade !== null) {
        gradedStudents += 1;
        sum += res.transmutedGrade;
        if (res.isPassing === false) atRisk += 1;
      }
    }
    return {
      gradedStudents,
      atRisk,
      average: gradedStudents > 0 ? sum / gradedStudents : null,
    };
  }, [quarterGradesByStudent]);

  const renderStudentGroupRows = (
    groupLabel: string,
    groupStudents: Student[],
    colSpanAll: number
  ) => {
    if (groupStudents.length === 0) return null;
    return (
      <React.Fragment key={groupLabel}>
        <tr className="bg-slate-100/90 dark:bg-white/[0.04]">
          <td
            colSpan={colSpanAll}
            className="sticky left-0 z-10 border-y border-slate-200/60 bg-slate-100 px-3 py-1.5 text-xs font-bold tracking-wider text-[#0F2B5B] dark:border-white/[0.06] dark:bg-[#141418] dark:text-[#38BDF8]"
          >
            {groupLabel} ({groupStudents.length})
          </td>
        </tr>
        {groupStudents.map((student, idx) => {
          const gradeRes = quarterGradesByStudent.get(student.id);
          const isFailing = gradeRes?.isPassing === false;
          const isPassing = gradeRes?.isPassing === true;

          return (
            <tr
              key={student.id}
              className="group border-b border-slate-200/60 bg-white transition-colors hover:bg-blue-50/30 dark:border-white/[0.06] dark:bg-[#18181B] dark:hover:bg-white/[0.03]"
            >
              <td className="sticky left-0 z-10 border-r border-slate-200/60 bg-white px-3 py-2 text-left text-xs font-medium text-slate-900 shadow-[6px_0_14px_-6px_rgba(15,23,42,0.08)] group-hover:bg-[#F8FAFF] dark:border-white/[0.06] dark:bg-[#18181B] dark:text-[#F4F4F5] dark:shadow-[6px_0_14px_-6px_rgba(0,0,0,0.7)] dark:group-hover:bg-[#1F1F24]">
                <div className="flex items-center gap-2">
                  <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded bg-slate-100 text-[11px] font-semibold tabular-nums text-slate-600 dark:bg-white/[0.06] dark:text-zinc-300">
                    {idx + 1}
                  </span>
                  <span className="truncate" title={formatStudentDisplayName(student)}>
                    {formatStudentDisplayName(student)}
                  </span>
                </div>
              </td>

              {(activeProfile?.categories ?? []).map((cat) => {
                const catAssessments = assessmentsByCategory.get(cat.id) ?? [];
                const catRes = gradeRes?.categories[cat.id];
                const hasCatScores = (catRes?.gradedCount ?? 0) > 0;

                return (
                  <React.Fragment key={cat.id}>
                    {catAssessments.length === 0 ? (
                      <td className="border-r border-slate-200/60 px-2 py-2 text-center text-xs text-slate-300 dark:border-white/[0.06] dark:text-zinc-600">
                        —
                      </td>
                    ) : (
                      catAssessments.map((assessment) => (
                        <td
                          key={assessment.id}
                          className="border-r border-slate-200/60 px-1.5 py-1.5 text-center dark:border-white/[0.06]"
                        >
                          <ScoreCell
                            assessment={assessment}
                            studentId={student.id}
                            submission={submissionLookup.get(
                              `${assessment.id}:${student.id}`
                            )}
                          />
                        </td>
                      ))
                    )}

                    <td className="border-r border-slate-200/60 bg-slate-50/70 px-2.5 py-2 text-right text-xs font-semibold tabular-nums text-slate-800 dark:border-white/[0.06] dark:bg-white/[0.03] dark:text-zinc-200">
                      {hasCatScores ? catRes?.total : '—'}
                    </td>
                    <td className="border-r border-slate-200/60 bg-slate-50/70 px-2.5 py-2 text-right text-xs tabular-nums text-slate-700 dark:border-white/[0.06] dark:bg-white/[0.03] dark:text-zinc-300">
                      {hasCatScores && catRes ? catRes.ps.toFixed(2) : '—'}
                    </td>
                    <td className="border-r border-slate-200/80 bg-slate-50 px-2.5 py-2 text-right text-xs font-semibold tabular-nums text-[#0F2B5B] dark:border-white/[0.08] dark:bg-[#111114]/90 dark:text-[#38BDF8]">
                      {hasCatScores && catRes ? catRes.ws.toFixed(2) : '—'}
                    </td>
                  </React.Fragment>
                );
              })}

              <td className="border-r border-slate-200/60 bg-slate-50/70 px-3 py-2 text-right text-xs font-semibold tabular-nums text-slate-900 dark:border-white/[0.06] dark:bg-white/[0.03] dark:text-[#F4F4F5]">
                {gradeRes?.hasAnyScores
                  ? gradeRes.initialGrade.toFixed(2)
                  : '—'}
              </td>
              <td
                className={`px-3 py-2 text-center text-sm font-bold tabular-nums ${
                  isFailing
                    ? 'bg-[#FEF2F2] text-[#CE1126] dark:bg-red-500/15 dark:text-[#F87171]'
                    : isPassing
                      ? 'bg-emerald-50/60 text-[#15803D] dark:bg-emerald-500/15 dark:text-[#10B981]'
                      : 'text-slate-400 dark:text-zinc-600'
                }`}
              >
                {gradeRes?.transmutedGrade ?? '—'}
              </td>
            </tr>
          );
        })}
      </React.Fragment>
    );
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#0F2B5B] dark:text-[#F4F4F5]">
            Class Record
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-[#A1A1AA]">
            Enter Written Works, Performance Tasks, and Term Exam scores with instant auto-save and DepEd transmutation.
          </p>
        </div>
        <GuideToggleButton pageId="class-record" />
      </header>

      <PageGuide
        pageId="class-record"
        title="How the Class Record works"
        steps={[
          'Select your Class and Term (T1–T3) below, then click + Add Assessment to create quizzes or tasks.',
          'Type scores inline (auto-saved immediately) or click EX to mark an excused learner without hurting their average.',
          'Switch between Term Record and Summary of Term Grades to review T1–T3 final averages and PASSED/FAILED remarks.',
        ]}
      />

      {/* Empty state if no classes */}
      {classes !== undefined && sortedClasses.length === 0 && (
        <EmptyState
          icon={<ClipboardList className="h-7 w-7" />}
          title="No Classes Yet"
          description="Create your first class section and add your student roster before recording scores."
          actionLabel="Go to My Classes"
          onAction={() => navigate('/classes')}
        />
      )}

      {sortedClasses.length > 0 && activeClass && (
        <>
          {/* Top Class & Quarter Switcher + View Toggle + Action Bar */}
          <div className="flex flex-col gap-3 rounded-2xl border border-slate-200/65 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_6px_20px_-6px_rgba(15,23,42,0.05)] dark:border-white/[0.07] dark:bg-[#18181B]/95 dark:shadow-[0_1px_2px_rgba(0,0,0,0.45),0_10px_28px_-10px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.04)] lg:flex-row lg:items-center lg:justify-between">
            {/* Class & Quarter Switcher */}
            <div className="flex min-w-0 flex-wrap items-center gap-3">
              <div className="w-full min-w-0 flex-1 sm:w-auto sm:min-w-[200px] sm:flex-initial">
                <label className="sr-only" htmlFor="class-record-class-select">
                  Active Class
                </label>
                <select
                  id="class-record-class-select"
                  value={activeClass.id}
                  onChange={(e) =>
                    void updateSettings({ activeClassId: e.target.value })
                  }
                  className="min-h-[44px] w-full min-w-0 max-w-full rounded-xl border border-slate-300/75 bg-white px-3 py-2 text-sm font-semibold text-[#0F2B5B] focus:border-[#0038A8] focus:outline-none focus:ring-2 focus:ring-[#0038A8]/20 dark:border-white/[0.09] dark:bg-[#111114] dark:text-[#F4F4F5] dark:focus:border-[#38BDF8]/60 dark:focus:ring-[#38BDF8]/20"
                >
                  {sortedClasses.map((cls) => (
                    <option key={cls.id} value={cls.id}>
                      {cls.name} — {cls.subject}
                    </option>
                  ))}
                </select>
              </div>

              <div
                className="inline-flex rounded-xl border border-slate-200/60 bg-slate-100 p-1 dark:border-white/[0.06] dark:bg-[#111114]/90"
                role="group"
                aria-label="Select term"
              >
                {QUARTERS.map((q) => {
                  const active = activeQuarter === q;
                  return (
                    <button
                      key={q}
                      type="button"
                      onClick={() => void updateSettings({ activeQuarter: q })}
                      className={`min-h-[36px] rounded-lg px-3 py-1 text-xs font-bold transition ${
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

              {activeProfile && (
                <span className="hidden rounded-full bg-[#EFF6FF] px-3 py-1 text-xs font-medium text-[#0038A8] dark:bg-[#38BDF8]/15 dark:text-[#38BDF8] xl:inline-flex">
                  {activeProfile.name}
                </span>
              )}
            </div>

            {/* View Toggle & Actions */}
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="inline-flex rounded-xl border border-slate-200/60 bg-slate-100 p-1 dark:border-white/[0.06] dark:bg-[#111114]/90">
                <button
                  type="button"
                  onClick={() => setViewMode('quarter')}
                  className={`min-h-[36px] rounded-lg px-3 py-1 text-xs font-semibold transition ${
                    viewMode === 'quarter'
                      ? 'bg-white text-[#0F2B5B] shadow-xs dark:bg-[#18181B] dark:text-[#F4F4F5]'
                      : 'text-slate-600 hover:text-slate-900 dark:text-[#A1A1AA] dark:hover:text-[#F4F4F5]'
                  }`}
                >
                  Term Record (T{activeQuarter})
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('summary')}
                  className={`min-h-[36px] rounded-lg px-3 py-1 text-xs font-semibold transition ${
                    viewMode === 'summary'
                      ? 'bg-white text-[#0F2B5B] shadow-xs dark:bg-[#18181B] dark:text-[#F4F4F5]'
                      : 'text-slate-600 hover:text-slate-900 dark:text-[#A1A1AA] dark:hover:text-[#F4F4F5]'
                  }`}
                >
                  Summary (T1–T3)
                </button>
              </div>

              {viewMode === 'quarter' && (
                <button
                  type="button"
                  onClick={() => handleOpenAddAssessment()}
                  disabled={totalStudentsCount === 0}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#0038A8] px-4 py-2 text-sm font-semibold text-white shadow-xs transition hover:bg-[#0F2B5B] disabled:cursor-not-allowed disabled:opacity-50 dark:bg-[#009BDE] dark:hover:bg-[#0284C7]"
                >
                  <Plus className="h-4 w-4" />
                  Add Assessment
                </button>
              )}

              <div className="relative" ref={exportMenuRef}>
                <button
                  type="button"
                  disabled={exporting || !activeClass || !activeProfile}
                  onClick={() => setExportMenuOpen((prev) => !prev)}
                  aria-expanded={exportMenuOpen}
                  aria-haspopup="menu"
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-emerald-200/80 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-[#15803D] transition hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:text-[#10B981] dark:hover:bg-emerald-500/20"
                >
                  <FileSpreadsheet className="h-4 w-4 text-[#15803D] dark:text-[#10B981]" />
                  {exporting ? 'Exporting...' : 'Download Grades'}
                  <ChevronDown className="h-3.5 w-3.5" />
                </button>

                {exportMenuOpen && (
                  <div
                    role="menu"
                    className="absolute right-0 z-40 mt-2 w-64 rounded-2xl border border-slate-200/80 bg-white p-1.5 shadow-xl dark:border-white/[0.1] dark:bg-[#18181B]"
                  >
                    <div className="px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-zinc-500">
                      Section Export (All Subjects)
                    </div>
                    {QUARTERS.map((q) => (
                      <button
                        key={q}
                        type="button"
                        role="menuitem"
                        onClick={() => void handleExportSectionTerm(q)}
                        className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-semibold text-slate-700 transition hover:bg-emerald-50 hover:text-[#15803D] dark:text-zinc-200 dark:hover:bg-emerald-500/10 dark:hover:text-[#10B981]"
                      >
                        <Download className="h-3.5 w-3.5 shrink-0" />
                        <span>Download Term {q} Grade (.xlsx)</span>
                      </button>
                    ))}
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => void handleExportAllGradesZip()}
                      className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-semibold text-[#0038A8] transition hover:bg-[#EFF6FF] dark:text-[#38BDF8] dark:hover:bg-[#38BDF8]/10"
                    >
                      <Archive className="h-3.5 w-3.5 shrink-0" />
                      <span>Download All Grades (.zip)</span>
                    </button>

                    <div className="my-1 border-t border-slate-200/70 dark:border-white/[0.08]" />

                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => void handleExportXlsx()}
                      className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 dark:text-zinc-400 dark:hover:bg-white/[0.06] dark:hover:text-zinc-200"
                    >
                      <FileSpreadsheet className="h-3.5 w-3.5 shrink-0" />
                      <span>Current Subject Only (.xlsx)</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>

          {exportFeedback && (
            <div
              className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm font-medium ${
                exportFeedback.type === 'success'
                  ? 'border-emerald-200/80 bg-emerald-50 text-[#15803D] dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:text-[#10B981]'
                  : 'border-red-200/80 bg-[#FEF2F2] text-[#CE1126] dark:border-red-500/25 dark:bg-red-500/10 dark:text-[#F87171]'
              }`}
            >
              <div className="flex items-center gap-2">
                {exportFeedback.type === 'success' ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                ) : (
                  <AlertCircle className="h-4 w-4 shrink-0" />
                )}
                <span>{exportFeedback.message}</span>
              </div>
              <button
                type="button"
                onClick={() => setExportFeedback(null)}
                aria-label="Dismiss export notice"
                className="rounded-lg p-1 hover:bg-black/5 dark:hover:bg-white/10"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          {/* Empty state if class has 0 students */}
          {students !== undefined && totalStudentsCount === 0 ? (
            <EmptyState
              icon={<Users className="h-7 w-7" />}
              title={`No Students in ${activeClass.name}`}
              description="Add or bulk-import learners to this class roster before entering assessment scores."
              actionLabel="Add Students in My Classes"
              onAction={() => navigate('/classes')}
            />
          ) : viewMode === 'quarter' && activeProfile ? (
            <>
              {/* Quick Stats Strip */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="min-w-0 rounded-xl border border-slate-200/65 bg-white px-4 py-3 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_6px_20px_-6px_rgba(15,23,42,0.05)] dark:border-white/[0.07] dark:bg-[#18181B]/95 dark:shadow-[0_1px_2px_rgba(0,0,0,0.45),0_10px_28px_-10px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.04)]">
                  <div className="text-[11px] font-medium uppercase tracking-wide text-slate-500 dark:text-[#A1A1AA]">
                    Learners
                  </div>
                  <div className="mt-0.5 text-lg font-bold tabular-nums text-[#0F2B5B] dark:text-[#F4F4F5]">
                    {totalStudentsCount}{' '}
                    <span className="text-xs font-normal text-slate-500 dark:text-[#A1A1AA]">
                      ({maleStudents.length}M / {femaleStudents.length}F)
                    </span>
                  </div>
                </div>
                <div className="min-w-0 rounded-xl border border-slate-200/65 bg-white px-4 py-3 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_6px_20px_-6px_rgba(15,23,42,0.05)] dark:border-white/[0.07] dark:bg-[#18181B]/95 dark:shadow-[0_1px_2px_rgba(0,0,0,0.45),0_10px_28px_-10px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.04)]">
                  <div className="text-[11px] font-medium uppercase tracking-wide text-slate-500 dark:text-[#A1A1AA]">
                    Q{activeQuarter} Assessments
                  </div>
                  <div className="mt-0.5 text-lg font-bold tabular-nums text-[#0F2B5B] dark:text-[#F4F4F5]">
                    {quarterAssessments.length}
                  </div>
                </div>
                <div className="min-w-0 rounded-xl border border-slate-200/65 bg-white px-4 py-3 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_6px_20px_-6px_rgba(15,23,42,0.05)] dark:border-white/[0.07] dark:bg-[#18181B]/95 dark:shadow-[0_1px_2px_rgba(0,0,0,0.45),0_10px_28px_-10px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.04)]">
                  <div className="text-[11px] font-medium uppercase tracking-wide text-slate-500 dark:text-[#A1A1AA]">
                    Q{activeQuarter} Class Average
                  </div>
                  <div className="mt-0.5 text-lg font-bold tabular-nums text-[#0038A8] dark:text-[#38BDF8]">
                    {quarterStats.average !== null
                      ? quarterStats.average.toFixed(1)
                      : '—'}
                  </div>
                </div>
                <div className="min-w-0 rounded-xl border border-slate-200/65 bg-white px-4 py-3 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_6px_20px_-6px_rgba(15,23,42,0.05)] dark:border-white/[0.07] dark:bg-[#18181B]/95 dark:shadow-[0_1px_2px_rgba(0,0,0,0.45),0_10px_28px_-10px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.04)]">
                  <div className="text-[11px] font-medium uppercase tracking-wide text-slate-500 dark:text-[#A1A1AA]">
                    At-Risk (&lt; {activeProfile.passingGrade})
                  </div>
                  <div
                    className={`mt-0.5 text-lg font-bold tabular-nums ${
                      quarterStats.atRisk > 0
                        ? 'text-[#CE1126] dark:text-[#F87171]'
                        : 'text-[#15803D] dark:text-[#10B981]'
                    }`}
                  >
                    {quarterStats.atRisk}
                  </div>
                </div>
              </div>

              {/* MOBILE (< 768px): Component Tabs + Full Table Toggle */}
              <div className="space-y-4 md:hidden">
                <div className="flex min-w-0 items-center justify-between gap-2">
                  <div className="no-scrollbar flex min-w-0 flex-1 gap-1.5 overflow-x-auto pb-1">
                    <button
                      type="button"
                      onClick={() => {
                        setMobileTab('summary');
                        setMobileFullTable(false);
                      }}
                      className={`min-h-[44px] shrink-0 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                        !mobileFullTable && mobileTab === 'summary'
                          ? 'bg-[#0F2B5B] text-white dark:bg-[#009BDE]'
                          : 'border border-slate-200/75 bg-white text-slate-700 dark:border-white/[0.08] dark:bg-[#18181B]/95 dark:text-zinc-200'
                      }`}
                    >
                      Summary
                    </button>
                    {activeProfile.categories.map((cat) => (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => {
                          setMobileTab(cat.id);
                          setMobileFullTable(false);
                        }}
                        className={`min-h-[44px] shrink-0 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                          !mobileFullTable && mobileTab === cat.id
                            ? 'bg-[#0038A8] text-white dark:bg-[#009BDE]'
                            : 'border border-slate-200/75 bg-white text-slate-700 dark:border-white/[0.08] dark:bg-[#18181B]/95 dark:text-zinc-200'
                        }`}
                      >
                        {cat.code}
                        {activeProfile.mode === 'weighted'
                          ? ` (${cat.weight}%)`
                          : ''}
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() => setMobileFullTable((prev) => !prev)}
                    className={`inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold ${
                      mobileFullTable
                        ? 'border-[#0038A8] bg-[#EFF6FF] text-[#0038A8] dark:border-[#38BDF8]/40 dark:bg-[#38BDF8]/15 dark:text-[#38BDF8]'
                        : 'border-slate-300/75 bg-white text-slate-700 dark:border-white/[0.08] dark:bg-[#18181B]/95 dark:text-zinc-200'
                    }`}
                  >
                    <Table2 className="h-4 w-4" />
                    {mobileFullTable ? 'Card View' : 'Full Table'}
                  </button>
                </div>

                {/* Mobile Card Views when not Full Table */}
                {!mobileFullTable && mobileTab === 'summary' && (
                  <div className="space-y-4">
                    {[
                      { label: 'MALE', list: maleStudents },
                      { label: 'FEMALE', list: femaleStudents },
                    ].map((group) =>
                      group.list.length > 0 ? (
                        <div key={group.label} className="space-y-2">
                          <h3 className="text-xs font-bold tracking-wider text-[#0F2B5B] dark:text-[#38BDF8]">
                            {group.label} ({group.list.length})
                          </h3>
                          {group.list.map((student, idx) => {
                            const gradeRes = quarterGradesByStudent.get(
                              student.id
                            );
                            const failing = gradeRes?.isPassing === false;
                            const passing = gradeRes?.isPassing === true;
                            return (
                              <div
                                key={student.id}
                                className="rounded-2xl border border-slate-200/65 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_6px_20px_-6px_rgba(15,23,42,0.05)] dark:border-white/[0.07] dark:bg-[#18181B]/95 dark:shadow-[0_1px_2px_rgba(0,0,0,0.45),0_10px_28px_-10px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.04)]"
                              >
                                <div className="flex items-center justify-between gap-3">
                                  <div className="min-w-0">
                                    <div className="truncate text-sm font-semibold text-slate-900 dark:text-[#F4F4F5]">
                                      {idx + 1}.{' '}
                                      {formatStudentDisplayName(student)}
                                    </div>
                                    <div className="mt-1 flex flex-wrap gap-1.5">
                                      {activeProfile.categories.map((cat) => {
                                        const cRes =
                                          gradeRes?.categories[cat.id];
                                        return (
                                          <span
                                            key={cat.id}
                                            className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium tabular-nums text-slate-700 dark:bg-white/[0.05] dark:text-zinc-300"
                                          >
                                            {cat.code}:{' '}
                                            {cRes && cRes.gradedCount > 0
                                              ? `${cRes.total}/${cRes.studentMax} (${cRes.ps.toFixed(0)}%)`
                                              : '—'}
                                          </span>
                                        );
                                      })}
                                    </div>
                                  </div>
                                  <div className="shrink-0 text-right">
                                    <div
                                      className={`inline-flex min-h-[40px] min-w-[52px] items-center justify-center rounded-xl px-3 text-base font-bold tabular-nums ${
                                        failing
                                          ? 'bg-[#FEF2F2] text-[#CE1126] dark:bg-red-500/15 dark:text-[#F87171]'
                                          : passing
                                            ? 'bg-emerald-50 text-[#15803D] dark:bg-emerald-500/15 dark:text-[#10B981]'
                                            : 'bg-slate-100 text-slate-500 dark:bg-white/[0.06] dark:text-[#A1A1AA]'
                                      }`}
                                    >
                                      {gradeRes?.transmutedGrade ?? '—'}
                                    </div>
                                    <div className="mt-0.5 text-[11px] tabular-nums text-slate-500 dark:text-[#A1A1AA]">
                                      Init:{' '}
                                      {gradeRes?.hasAnyScores
                                        ? gradeRes.initialGrade.toFixed(1)
                                        : '—'}
                                    </div>
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      ) : null
                    )}
                  </div>
                )}

                {!mobileFullTable &&
                  mobileTab !== 'summary' &&
                  (() => {
                    const activeCat = activeProfile.categories.find(
                      (c) => c.id === mobileTab
                    );
                    if (!activeCat) return null;
                    const catAssessments =
                      assessmentsByCategory.get(activeCat.id) ?? [];
                    const selectedId =
                      selectedMobileAssessmentByCat[activeCat.id];
                    const selectedAssessment =
                      catAssessments.find((a) => a.id === selectedId) ??
                      catAssessments[0] ??
                      null;

                    return (
                      <div className="space-y-3">
                        <div className="rounded-2xl border border-slate-200/65 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_6px_20px_-6px_rgba(15,23,42,0.05)] dark:border-white/[0.07] dark:bg-[#18181B]/95">
                          <div className="flex items-center justify-between gap-2">
                            <div>
                              <h3 className="text-sm font-bold text-[#0F2B5B] dark:text-[#F4F4F5]">
                                {activeCat.name} ({activeCat.code})
                              </h3>
                              <p className="text-xs text-slate-500 dark:text-[#A1A1AA]">
                                {catAssessments.length} item(s) in Q
                                {activeQuarter}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                handleOpenAddAssessment(activeCat.id)
                              }
                              className="inline-flex min-h-[44px] items-center gap-1 rounded-xl bg-[#0038A8] px-3 py-2 text-xs font-semibold text-white dark:bg-[#009BDE]"
                            >
                              <Plus className="h-4 w-4" />
                              Add {activeCat.code}
                            </button>
                          </div>

                          {catAssessments.length > 0 && (
                            <div className="mt-3 flex flex-wrap gap-2">
                              {catAssessments.map((a, idx) => {
                                const isSel =
                                  selectedAssessment?.id === a.id;
                                return (
                                  <button
                                    key={a.id}
                                    type="button"
                                    onClick={() =>
                                      setSelectedMobileAssessmentByCat(
                                        (prev) => ({
                                          ...prev,
                                          [activeCat.id]: a.id,
                                        })
                                      )
                                    }
                                    className={`min-h-[40px] rounded-lg border px-3 py-1.5 text-left text-xs transition ${
                                      isSel
                                        ? 'border-[#0038A8] bg-[#EFF6FF] font-semibold text-[#0038A8] dark:border-[#38BDF8]/40 dark:bg-[#38BDF8]/15 dark:text-[#38BDF8]'
                                        : 'border-slate-200/60 bg-slate-50 text-slate-700 dark:border-white/[0.06] dark:bg-white/[0.03] dark:text-zinc-300'
                                    }`}
                                  >
                                    #{idx + 1}: {a.title} (HPS {a.totalPoints})
                                  </button>
                                );
                              })}
                            </div>
                          )}
                        </div>

                        {!selectedAssessment ? (
                          <div className="rounded-2xl border border-dashed border-slate-300/75 bg-white p-6 text-center text-sm text-slate-600 dark:border-white/[0.09] dark:bg-[#18181B]/95 dark:text-[#A1A1AA]">
                            No assessments in {activeCat.name} yet. Tap{' '}
                            <strong>+ Add {activeCat.code}</strong> above to
                            create one.
                          </div>
                        ) : (
                          <div className="space-y-3">
                            <div className="flex items-center justify-between rounded-xl border border-blue-200/80 bg-[#EFF6FF] px-4 py-2.5 dark:border-[#38BDF8]/25 dark:bg-[#38BDF8]/10">
                              <div className="min-w-0">
                                <div className="truncate text-sm font-semibold text-[#0F2B5B] dark:text-[#38BDF8]">
                                  {selectedAssessment.title}
                                </div>
                                <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-zinc-300">
                                  <span className="inline-flex items-center gap-1">
                                    <Calendar className="h-3 w-3" />
                                    {selectedAssessment.date}
                                  </span>
                                  <span>·</span>
                                  <span className="font-semibold tabular-nums">
                                    HPS: {selectedAssessment.totalPoints}
                                  </span>
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() =>
                                  setAssessmentModal({
                                    open: true,
                                    editing: selectedAssessment,
                                    defaultCategoryId:
                                      selectedAssessment.categoryId,
                                  })
                                }
                                className="inline-flex min-h-[40px] items-center gap-1 rounded-lg border border-blue-200/80 bg-white px-3 py-1.5 text-xs font-semibold text-[#0038A8] dark:border-[#38BDF8]/30 dark:bg-[#18181B] dark:text-[#38BDF8]"
                              >
                                <Edit3 className="h-3.5 w-3.5" />
                                Edit
                              </button>
                            </div>

                            {[
                              { label: 'MALE', list: maleStudents },
                              { label: 'FEMALE', list: femaleStudents },
                            ].map((group) =>
                              group.list.length > 0 ? (
                                <div key={group.label} className="space-y-2">
                                  <h4 className="text-xs font-bold tracking-wider text-[#0F2B5B] dark:text-[#38BDF8]">
                                    {group.label} ({group.list.length})
                                  </h4>
                                  {group.list.map((student, idx) => (
                                    <div
                                      key={student.id}
                                      className="flex min-h-[56px] items-center justify-between gap-3 rounded-2xl border border-slate-200/65 bg-white px-4 py-2.5 shadow-2xs dark:border-white/[0.07] dark:bg-[#18181B]/95"
                                    >
                                      <div className="min-w-0">
                                        <div className="truncate text-sm font-semibold text-slate-900 dark:text-[#F4F4F5]">
                                          {idx + 1}.{' '}
                                          {formatStudentDisplayName(student)}
                                        </div>
                                      </div>
                                      <ScoreCell
                                        key={`${selectedAssessment.id}:${student.id}`}
                                        assessment={selectedAssessment}
                                        studentId={student.id}
                                        submission={submissionLookup.get(
                                          `${selectedAssessment.id}:${student.id}`
                                        )}
                                        large
                                      />
                                    </div>
                                  ))}
                                </div>
                              ) : null
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })()}
              </div>

              {/* DESKTOP/TABLET SPREADSHEET (md:block, or mobile when Full Table toggled) */}
              <div
                className={`${
                  mobileFullTable ? 'block' : 'hidden md:block'
                } overflow-hidden rounded-2xl border border-slate-200/65 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04),0_6px_20px_-6px_rgba(15,23,42,0.05)] dark:border-white/[0.07] dark:bg-[#18181B]/95 dark:shadow-[0_1px_2px_rgba(0,0,0,0.45),0_10px_28px_-10px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.04)]`}
              >
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead>
                      {/* Group Headers Row */}
                      <tr className="bg-[#0F2B5B] text-white dark:bg-[#111114]">
                        <th
                          rowSpan={2}
                          className="sticky left-0 z-30 min-w-[132px] max-w-[152px] border-b border-r border-blue-900 bg-[#0F2B5B] px-3 py-3 text-left text-xs font-semibold uppercase tracking-wide shadow-[6px_0_14px_-6px_rgba(15,23,42,0.18)] sm:min-w-[215px] sm:max-w-none dark:border-white/[0.06] dark:bg-[#111114] dark:shadow-[6px_0_14px_-6px_rgba(0,0,0,0.7)]"
                        >
                          Learner&apos;s Name
                        </th>

                        {activeProfile.categories.map((cat) => {
                          const catAssessments =
                            assessmentsByCategory.get(cat.id) ?? [];
                          const span =
                            Math.max(1, catAssessments.length) + 3;
                          return (
                            <th
                              key={cat.id}
                              colSpan={span}
                              className="border-b border-r border-blue-900 px-3 py-2.5 text-center text-xs font-bold uppercase tracking-wide dark:border-white/[0.06]"
                              style={{
                                borderTop: `4px solid ${cat.color}`,
                              }}
                            >
                              <div className="flex items-center justify-center gap-2">
                                <span>
                                  {cat.name} ({cat.code}
                                  {activeProfile.mode === 'weighted'
                                    ? ` · ${cat.weight}%`
                                    : ''}
                                  )
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleOpenAddAssessment(cat.id)
                                  }
                                  title={`Add ${cat.code} assessment`}
                                  className="inline-flex h-6 w-6 items-center justify-center rounded bg-white/15 text-white transition hover:bg-white/30"
                                >
                                  <Plus className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </th>
                          );
                        })}

                        <th
                          rowSpan={2}
                          className="min-w-[84px] border-b border-r border-blue-900 bg-[#0F2B5B] px-3 py-3 text-center text-xs font-semibold uppercase dark:border-white/[0.06] dark:bg-[#111114]"
                        >
                          Initial Grade
                        </th>
                        <th
                          rowSpan={2}
                          className="min-w-[96px] border-b border-blue-900 bg-[#0F2B5B] px-3 py-3 text-center text-xs font-semibold uppercase dark:border-white/[0.06] dark:bg-[#111114]"
                        >
                          Term Grade
                        </th>
                      </tr>

                      {/* Item Columns Row */}
                      <tr className="bg-slate-50 text-[11px] font-semibold text-slate-700 dark:bg-white/[0.03] dark:text-zinc-300">
                        {activeProfile.categories.map((cat) => {
                          const catAssessments =
                            assessmentsByCategory.get(cat.id) ?? [];
                          return (
                            <React.Fragment key={cat.id}>
                              {catAssessments.length === 0 ? (
                                <th className="min-w-[84px] border-b border-r border-slate-200/60 px-2 py-2 text-center text-slate-400 dark:border-white/[0.06] dark:text-zinc-500">
                                  No items
                                </th>
                              ) : (
                                catAssessments.map((assessment, idx) => (
                                  <th
                                    key={assessment.id}
                                    className="min-w-[104px] border-b border-r border-slate-200/60 px-2 py-2 text-center dark:border-white/[0.06]"
                                  >
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setAssessmentModal({
                                          open: true,
                                          editing: assessment,
                                          defaultCategoryId:
                                            assessment.categoryId,
                                        })
                                      }
                                      title={`${assessment.title} (${assessment.date}) — Click to edit`}
                                      className="group inline-flex max-w-[110px] flex-col items-center gap-0.5 rounded px-1 py-0.5 hover:bg-blue-50 dark:hover:bg-white/[0.06]"
                                    >
                                      <span className="flex items-center gap-1 font-bold text-[#0038A8] dark:text-[#38BDF8]">
                                        #{idx + 1}
                                        <Edit3 className="h-2.5 w-2.5 opacity-0 transition group-hover:opacity-100" />
                                      </span>
                                      <span className="line-clamp-1 max-w-[96px] text-[10px] font-normal text-slate-600 dark:text-[#A1A1AA]">
                                        {assessment.title}
                                      </span>
                                    </button>
                                  </th>
                                ))
                              )}
                              <th className="min-w-[56px] border-b border-r border-slate-200/60 bg-slate-100 px-2 py-2 text-right dark:border-white/[0.06] dark:bg-[#111114]/90">
                                Total
                              </th>
                              <th className="min-w-[56px] border-b border-r border-slate-200/60 bg-slate-100 px-2 py-2 text-right dark:border-white/[0.06] dark:bg-[#111114]/90">
                                PS
                              </th>
                              <th className="min-w-[56px] border-b border-r border-slate-200/80 bg-slate-100 px-2 py-2 text-right font-bold text-[#0F2B5B] dark:border-white/[0.08] dark:bg-[#111114]/90 dark:text-[#38BDF8]">
                                WS
                              </th>
                            </React.Fragment>
                          );
                        })}
                      </tr>

                      {/* HPS (Highest Possible Score) Row */}
                      <tr className="border-b-2 border-amber-200/80 bg-amber-50/90 text-xs font-bold text-slate-800 dark:border-amber-500/20 dark:bg-amber-500/[0.08] dark:text-amber-200">
                        <td className="sticky left-0 z-20 border-r border-amber-200/80 bg-amber-50 px-3 py-2 text-left text-[11px] uppercase tracking-wide text-amber-900 shadow-[6px_0_14px_-6px_rgba(15,23,42,0.08)] dark:border-amber-500/20 dark:bg-[#1B170D] dark:text-[#F59E0B] dark:shadow-[6px_0_14px_-6px_rgba(0,0,0,0.7)]">
                          Highest Possible Score (HPS)
                        </td>

                        {activeProfile.categories.map((cat) => {
                          const catAssessments =
                            assessmentsByCategory.get(cat.id) ?? [];
                          const catHps = catAssessments.reduce(
                            (sum, a) => sum + a.totalPoints,
                            0
                          );
                          return (
                            <React.Fragment key={cat.id}>
                              {catAssessments.length === 0 ? (
                                <td className="border-r border-amber-200/70 px-2 py-2 text-center tabular-nums text-slate-400 dark:border-amber-500/15 dark:text-zinc-500">
                                  0
                                </td>
                              ) : (
                                catAssessments.map((a) => (
                                  <td
                                    key={a.id}
                                    className="border-r border-amber-200/70 px-2 py-2 text-center tabular-nums text-amber-950 dark:border-amber-500/15 dark:text-amber-200"
                                  >
                                    {a.totalPoints}
                                  </td>
                                ))
                              )}
                              <td className="border-r border-amber-200/70 px-2.5 py-2 text-right tabular-nums dark:border-amber-500/15">
                                {catHps}
                              </td>
                              <td className="border-r border-amber-200/70 px-2.5 py-2 text-right tabular-nums dark:border-amber-500/15">
                                100.00
                              </td>
                              <td className="border-r border-amber-300/80 px-2.5 py-2 text-right tabular-nums text-[#0F2B5B] dark:border-amber-500/25 dark:text-[#F59E0B]">
                                {activeProfile.mode === 'weighted'
                                  ? `${cat.weight.toFixed(2)}%`
                                  : '—'}
                              </td>
                            </React.Fragment>
                          );
                        })}

                        <td className="border-r border-amber-200/70 px-3 py-2 text-right tabular-nums dark:border-amber-500/15">
                          100.00
                        </td>
                        <td className="px-3 py-2 text-center tabular-nums text-[#15803D] dark:text-[#10B981]">
                          100
                        </td>
                      </tr>
                    </thead>

                    <tbody>
                      {(() => {
                        const totalColumns =
                          1 +
                          activeProfile.categories.reduce(
                            (acc, cat) =>
                              acc +
                              Math.max(
                                1,
                                (assessmentsByCategory.get(cat.id) ?? []).length
                              ) +
                              3,
                            0
                          ) +
                          2;
                        return (
                          <>
                            {renderStudentGroupRows(
                              'MALE',
                              maleStudents,
                              totalColumns
                            )}
                            {renderStudentGroupRows(
                              'FEMALE',
                              femaleStudents,
                              totalColumns
                            )}
                          </>
                        );
                      })()}
                    </tbody>
                  </table>
                </div>

                {quarterAssessments.length === 0 && (
                  <div className="border-t border-slate-200/60 bg-[#EFF6FF]/60 px-4 py-3 text-center text-xs text-slate-700 dark:border-white/[0.06] dark:bg-[#38BDF8]/[0.06] dark:text-zinc-300">
                    No assessments in Term {activeQuarter} yet. Click{' '}
                    <button
                      type="button"
                      onClick={() => handleOpenAddAssessment()}
                      className="font-semibold text-[#0038A8] underline dark:text-[#38BDF8]"
                    >
                      + Add Assessment
                    </button>{' '}
                    to add your first Written Work, Performance Task, or Term Exam.
                  </div>
                )}
              </div>
            </>
          ) : (
            /* SUMMARY OF TERM GRADES VIEW (T1-T3 + Final + PASSED/FAILED) */
            activeProfile && (
              <div className="space-y-4">
                <div className="overflow-hidden rounded-2xl border border-slate-200/65 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04),0_6px_20px_-6px_rgba(15,23,42,0.05)] dark:border-white/[0.07] dark:bg-[#18181B]/95 dark:shadow-[0_1px_2px_rgba(0,0,0,0.45),0_10px_28px_-10px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.04)]">
                  <div className="border-b border-slate-200/60 bg-slate-50 px-5 py-3.5 dark:border-white/[0.06] dark:bg-white/[0.03]">
                    <h2 className="text-sm font-bold text-[#0F2B5B] dark:text-[#F4F4F5]">
                      Summary of Term Grades — {activeClass.name} (
                      {activeClass.subject})
                    </h2>
                    <p className="text-xs text-slate-600 dark:text-[#A1A1AA]">
                      Passing Grade:{' '}
                      <strong className="tabular-nums text-slate-800 dark:text-zinc-200">
                        {activeProfile.passingGrade}
                      </strong>
                      . Final Grade is computed once all three terms (T1–T3) have recorded grades.
                    </p>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse text-left text-sm">
                      <thead>
                        <tr className="bg-[#0F2B5B] text-xs uppercase tracking-wide text-white dark:bg-[#111114]">
                          <th className="sticky left-0 z-20 min-w-[132px] max-w-[152px] border-r border-blue-900 bg-[#0F2B5B] px-4 py-3 shadow-[6px_0_14px_-6px_rgba(15,23,42,0.18)] sm:min-w-[210px] sm:max-w-none dark:border-white/[0.06] dark:bg-[#111114] dark:shadow-[6px_0_14px_-6px_rgba(0,0,0,0.7)]">
                            Learner&apos;s Name
                          </th>
                          <th className="px-3 py-3 text-center">T1</th>
                          <th className="px-3 py-3 text-center">T2</th>
                          <th className="px-3 py-3 text-center">T3</th>
                          <th className="bg-[#0B2248] px-4 py-3 text-center dark:bg-white/[0.04]">
                            Final Grade
                          </th>
                          <th className="px-4 py-3 text-center">Remarks</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200/60 dark:divide-white/[0.05]">
                        {[
                          { label: 'MALE', list: maleStudents },
                          { label: 'FEMALE', list: femaleStudents },
                        ].map((group) =>
                          group.list.length > 0 ? (
                            <React.Fragment key={group.label}>
                              <tr className="bg-slate-100 dark:bg-white/[0.04]">
                                <td
                                  colSpan={6}
                                  className="sticky left-0 z-10 bg-slate-100 px-4 py-1.5 text-xs font-bold tracking-wider text-[#0F2B5B] dark:bg-[#141418] dark:text-[#38BDF8]"
                                >
                                  {group.label} ({group.list.length})
                                </td>
                              </tr>
                              {group.list.map((student, idx) => {
                                const summary = finalSummariesByStudent.get(
                                  student.id
                                );
                                return (
                                  <tr
                                    key={student.id}
                                    className="group hover:bg-blue-50/30 dark:hover:bg-white/[0.03]"
                                  >
                                    <td className="sticky left-0 z-10 border-r border-slate-200/60 bg-white px-4 py-2.5 text-xs font-semibold text-slate-900 shadow-[6px_0_14px_-6px_rgba(15,23,42,0.08)] group-hover:bg-[#F8FAFF] dark:border-white/[0.06] dark:bg-[#18181B] dark:text-[#F4F4F5] dark:shadow-[6px_0_14px_-6px_rgba(0,0,0,0.7)] dark:group-hover:bg-[#1F1F24]">
                                      {idx + 1}.{' '}
                                      {formatStudentDisplayName(student)}
                                    </td>
                                    {QUARTERS.map((q) => {
                                      const val =
                                        summary?.quarterGrades[q] ?? null;
                                      const fail =
                                        val !== null &&
                                        val < activeProfile.passingGrade;
                                      return (
                                        <td
                                          key={q}
                                          className={`px-3 py-2.5 text-center text-sm font-semibold tabular-nums ${
                                            fail
                                              ? 'bg-[#FEF2F2] text-[#CE1126] dark:bg-red-500/15 dark:text-[#F87171]'
                                              : val !== null
                                                ? 'text-slate-900 dark:text-[#F4F4F5]'
                                                : 'text-slate-300 dark:text-zinc-600'
                                          }`}
                                        >
                                          {val ?? '—'}
                                        </td>
                                      );
                                    })}
                                    <td
                                      className={`px-4 py-2.5 text-center text-base font-bold tabular-nums ${
                                        summary?.finalGrade !== null &&
                                        summary?.finalGrade !== undefined &&
                                        summary.finalGrade <
                                          activeProfile.passingGrade
                                          ? 'bg-[#FEF2F2] text-[#CE1126] dark:bg-red-500/15 dark:text-[#F87171]'
                                          : summary?.finalGrade !== null &&
                                              summary?.finalGrade !== undefined
                                            ? 'bg-emerald-50/70 text-[#15803D] dark:bg-emerald-500/15 dark:text-[#10B981]'
                                            : 'text-slate-400 dark:text-zinc-600'
                                      }`}
                                    >
                                      {summary?.finalGrade ?? '—'}
                                    </td>
                                    <td className="px-4 py-2.5 text-center">
                                      {summary?.remark === 'PASSED' ? (
                                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-bold text-[#15803D] dark:bg-emerald-500/15 dark:text-[#10B981]">
                                          <CheckCircle2 className="h-3.5 w-3.5" />
                                          PASSED
                                        </span>
                                      ) : summary?.remark === 'FAILED' ? (
                                        <span className="inline-flex items-center gap-1 rounded-full bg-[#FEF2F2] px-2.5 py-0.5 text-xs font-bold text-[#CE1126] dark:bg-red-500/15 dark:text-[#F87171]">
                                          <AlertCircle className="h-3.5 w-3.5" />
                                          FAILED
                                        </span>
                                      ) : (
                                        <span className="inline-flex rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600 dark:bg-white/[0.06] dark:text-[#A1A1AA]">
                                          IN PROGRESS
                                        </span>
                                      )}
                                    </td>
                                  </tr>
                                );
                              })}
                            </React.Fragment>
                          ) : null
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )
          )}
        </>
      )}

      {/* Add / Edit / Delete Assessment Modal */}
      {assessmentModal.open && activeProfile && (
        <AssessmentModal
          categories={activeProfile.categories}
          isGmrc={isGmrc}
          editingAssessment={assessmentModal.editing}
          editingGroupAssessments={
            assessmentModal.editing?.domainGroupId
              ? quarterAssessments.filter(
                  (a) =>
                    a.domainGroupId === assessmentModal.editing?.domainGroupId,
                )
              : []
          }
          defaultCategoryId={assessmentModal.defaultCategoryId}
          onSave={handleSaveAssessment}
          onDelete={
            assessmentModal.editing ? handleDeleteAssessment : undefined
          }
          onClose={() =>
            setAssessmentModal({
              open: false,
              editing: null,
              defaultCategoryId: '',
            })
          }
        />
      )}
    </div>
  );
}

export default ClassRecordPage;
