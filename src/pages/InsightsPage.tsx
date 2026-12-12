import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  AlertTriangle,
  ArrowRight,
  Award,
  BarChart3,
  BookOpen,
  Check,
  CheckCircle2,
  ClipboardList,
  Copy,
  Eye,
  FileCheck2,
  GraduationCap,
  LineChart,
  Loader2,
  MessageSquareText,
  RotateCcw,
  Shield,
  Sparkles,
  Square,
  Star,
  Target,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { db } from '../db/database';
import { updateSettings } from '../db/repositories';
import {
  AI_PROVIDER_PRESETS,
  buildAnonymizedStudentMetrics,
  generateAiNarrativeRemark,
  isAiReady,
} from '../lib/ai';
import {
  computeClassInsights,
  computeCompetencyMastery,
  computeItemAnalysis,
  generateStudentRemark,
  type CompetencyMasteryRow,
  type MasteryBand,
  type MasterySource,
  type RemarkLanguage,
  type RemarkTone,
  type RiskLevel,
  type StudentInsightRow,
} from '../lib/insights';
import { EmptyState } from '../components/EmptyState';
import { GuideToggleButton, PageGuide } from '../components/PageGuide';
import type {
  AnswerKey,
  Assessment,
  ClassSection,
  Competency,
  GradingProfile,
  Quarter,
  ScanQueueItem,
  Student,
  Submission,
} from '../types/models';

type InsightsTab = 'overview' | 'items' | 'competencies' | 'remarks';
type RiskFilter = 'all' | 'critical' | 'watch' | 'on_track';
type MasteryFilter =
  | 'all'
  | 'needs_remediation'
  | 'nearing_mastery'
  | 'mastered'
  | 'not_assessed';

const QUARTERS: Quarter[] = [1, 2, 3, 4];

const CARD_SURFACE_CLASS =
  'rounded-2xl border border-slate-200/65 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04),0_6px_20px_-6px_rgba(15,23,42,0.05)] dark:border-white/[0.07] dark:bg-[#18181B]/95 dark:shadow-[0_1px_2px_rgba(0,0,0,0.45),0_10px_28px_-10px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.04)]';

const INNER_WELL_CLASS =
  'rounded-xl border border-slate-200/60 bg-slate-50/75 dark:border-white/[0.06] dark:bg-[#111114]/90';

function formatStudentName(student: Student): string {
  const mi = student.middleInitial.trim()
    ? ` ${student.middleInitial.trim().replace(/\.$/, '')}.`
    : '';
  return `${student.lastName}, ${student.firstName}${mi}`;
}

function getRiskBadgeConfig(risk: RiskLevel): {
  label: string;
  className: string;
} {
  switch (risk) {
    case 'critical':
      return {
        label: 'At Risk',
        className:
          'border-red-200 bg-red-50 text-[#CE1126] dark:border-red-500/30 dark:bg-red-500/15 dark:text-[#F87171]',
      };
    case 'watch':
      return {
        label: 'Watch List',
        className:
          'border-amber-200 bg-amber-50 text-[#B45309] dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-[#F59E0B]',
      };
    case 'on_track':
      return {
        label: 'On Track',
        className:
          'border-emerald-200 bg-emerald-50 text-[#15803D] dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-[#34D399]',
      };
    case 'no_data':
      return {
        label: 'No Scores',
        className:
          'border-slate-200 bg-slate-100 text-slate-600 dark:border-white/[0.08] dark:bg-white/[0.05] dark:text-[#A1A1AA]',
      };
  }
}

function getMasteryBandMeta(band: MasteryBand): {
  label: string;
  badgeClass: string;
  barClass: string;
} {
  switch (band) {
    case 'mastered':
      return {
        label: 'Mastered (≥75%)',
        badgeClass:
          'border-emerald-200 bg-emerald-50 text-[#15803D] dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-[#34D399]',
        barClass: 'bg-[#15803D] dark:bg-[#34D399]',
      };
    case 'nearing_mastery':
      return {
        label: 'Nearing Mastery (50–74%)',
        badgeClass:
          'border-amber-200 bg-amber-50 text-[#B45309] dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-[#F59E0B]',
        barClass: 'bg-[#F59E0B]',
      };
    case 'needs_remediation':
      return {
        label: 'Needs Remediation (<50%)',
        badgeClass:
          'border-red-200 bg-red-50 text-[#CE1126] dark:border-red-500/30 dark:bg-red-500/15 dark:text-[#F87171]',
        barClass: 'bg-[#CE1126] dark:bg-[#F87171]',
      };
    case 'not_assessed':
      return {
        label: 'Not Assessed',
        badgeClass:
          'border-slate-200 bg-slate-100 text-slate-600 dark:border-white/[0.08] dark:bg-white/[0.05] dark:text-[#A1A1AA]',
        barClass: 'bg-slate-300 dark:bg-zinc-700',
      };
  }
}

function getSourceLabel(source: MasterySource): string {
  switch (source) {
    case 'combined':
      return 'Items + Assessments';
    case 'items':
      return 'Smart Scan Items';
    case 'assessments':
      return 'Linked Assessments';
    case 'none':
      return 'No Assessment Data';
  }
}

function getDistributionBarColor(band: string): string {
  switch (band) {
    case '90–100':
      return 'bg-[#15803D] dark:bg-[#34D399]';
    case '85–89':
      return 'bg-[#0038A8] dark:bg-[#38BDF8]';
    case '80–84':
      return 'bg-[#0284C7] dark:bg-[#009BDE]';
    case '75–79':
      return 'bg-[#F59E0B]';
    case '< 75':
      return 'bg-[#CE1126] dark:bg-[#F87171]';
    default:
      return 'bg-slate-300 dark:bg-zinc-600';
  }
}

async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall back to execCommand below
  }

  try {
    const el = document.createElement('textarea');
    el.value = text;
    el.setAttribute('readonly', '');
    el.style.position = 'fixed';
    el.style.opacity = '0';
    document.body.appendChild(el);
    el.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(el);
    return ok;
  } catch {
    return false;
  }
}

export function InsightsPage() {
  const navigate = useNavigate();

  const [activeTab, setActiveTab] = useState<InsightsTab>('overview');
  const [riskFilter, setRiskFilter] = useState<RiskFilter>('all');
  const [selectedAnswerKeyId, setSelectedAnswerKeyId] = useState<string>('');
  const [masteryFilter, setMasteryFilter] = useState<MasteryFilter>('all');
  const [remarkTone, setRemarkTone] = useState<RemarkTone>('encouraging');
  const [remarkLanguage, setRemarkLanguage] = useState<RemarkLanguage>('en');
  const [editedRemarks, setEditedRemarks] = useState<Record<string, string>>({});
  const [aiDraftedKeys, setAiDraftedKeys] = useState<Record<string, boolean>>({});
  const [aiDraftingStudentId, setAiDraftingStudentId] = useState<string | null>(null);
  const [aiBatchDrafting, setAiBatchDrafting] = useState(false);
  const [aiBatchProgress, setAiBatchProgress] = useState<{ done: number; total: number } | null>(null);
  const [aiRemarkError, setAiRemarkError] = useState<string | null>(null);
  const [showAnonymizedPreview, setShowAnonymizedPreview] = useState(false);
  const aiRemarkErrorRef = useRef<HTMLDivElement | null>(null);
  const aiBatchAbortRef = useRef<AbortController | null>(null);
  const [copiedStudentId, setCopiedStudentId] = useState<string | null>(null);
  const [copiedAll, setCopiedAll] = useState(false);

  const settings = useLiveQuery(() => db.appSettings.get('singleton'), []);
  const classes = useLiveQuery<ClassSection[]>(
    () => db.classes.filter((c) => c.deletedAt === null).toArray(),
    [],
  );
  const gradingProfiles = useLiveQuery<GradingProfile[]>(
    () => db.gradingProfiles.filter((g) => g.deletedAt === null).toArray(),
    [],
  );

  const sortedClasses = useMemo(
    () =>
      [...(classes ?? [])].sort(
        (a, b) => a.gradeLevel - b.gradeLevel || a.section.localeCompare(b.section),
      ),
    [classes],
  );

  const activeClass = useMemo(() => {
    if (sortedClasses.length === 0) return null;
    if (settings?.activeClassId) {
      const matched = sortedClasses.find((c) => c.id === settings.activeClassId);
      if (matched) return matched;
    }
    return sortedClasses[0];
  }, [sortedClasses, settings?.activeClassId]);

  const activeClassId = activeClass?.id ?? null;
  const activeQuarter: Quarter =
    settings?.activeQuarter ?? activeClass?.currentQuarter ?? 1;

  const activeProfile = useMemo(() => {
    const list = gradingProfiles ?? [];
    if (list.length === 0) return null;
    if (activeClass) {
      const found = list.find((p) => p.id === activeClass.gradingProfileId);
      if (found) return found;
    }
    return list[0];
  }, [gradingProfiles, activeClass]);

  const students = useLiveQuery<Student[]>(
    () =>
      activeClassId
        ? db.students
            .where('classId')
            .equals(activeClassId)
            .filter((s) => s.deletedAt === null)
            .toArray()
        : Promise.resolve([]),
    [activeClassId],
  );

  const classAssessments = useLiveQuery<Assessment[]>(
    () =>
      activeClassId
        ? db.assessments
            .where('classId')
            .equals(activeClassId)
            .filter((a) => a.deletedAt === null)
            .toArray()
        : Promise.resolve([]),
    [activeClassId],
  );

  const allSubmissions = useLiveQuery<Submission[]>(
    () => db.submissions.filter((s) => s.deletedAt === null).toArray(),
    [],
  );

  const classAnswerKeys = useLiveQuery<AnswerKey[]>(
    () =>
      activeClassId
        ? db.answerKeys
            .where('classId')
            .equals(activeClassId)
            .filter((k) => k.deletedAt === null)
            .toArray()
        : Promise.resolve([]),
    [activeClassId],
  );

  const classScanItems = useLiveQuery<ScanQueueItem[]>(
    () =>
      activeClassId
        ? db.scanQueue
            .where('classId')
            .equals(activeClassId)
            .filter((item) => item.deletedAt === null)
            .toArray()
        : Promise.resolve([]),
    [activeClassId],
  );

  const quarterCompetencies = useLiveQuery<Competency[]>(
    () =>
      activeClassId
        ? db.competencies
            .where('[classId+quarter]')
            .equals([activeClassId, activeQuarter])
            .filter((c) => c.deletedAt === null)
            .toArray()
        : Promise.resolve([]),
    [activeClassId, activeQuarter],
  );

  const quarterAssessments = useMemo(
    () => (classAssessments ?? []).filter((a) => a.quarter === activeQuarter),
    [classAssessments, activeQuarter],
  );

  const quarterAnswerKeys = useMemo(
    () => (classAnswerKeys ?? []).filter((ak) => ak.quarter === activeQuarter),
    [classAnswerKeys, activeQuarter],
  );

  // Sync default selected answer key when class or quarter changes.
  useEffect(() => {
    const keys = classAnswerKeys ?? [];
    if (keys.length === 0) {
      setSelectedAnswerKeyId('');
      return;
    }
    const stillExists = keys.some((k) => k.id === selectedAnswerKeyId);
    if (!stillExists) {
      const preferred =
        keys.find((k) => k.quarter === activeQuarter) ?? keys[0];
      setSelectedAnswerKeyId(preferred.id);
    }
  }, [classAnswerKeys, activeQuarter, selectedAnswerKeyId]);

  const classInsights = useMemo(() => {
    if (!activeProfile) return null;
    return computeClassInsights({
      students: students ?? [],
      assessments: quarterAssessments,
      submissions: allSubmissions ?? [],
      profile: activeProfile,
      quarter: activeQuarter,
      allClassAssessments: classAssessments ?? [],
      allClassSubmissions: allSubmissions ?? [],
    });
  }, [
    activeProfile,
    students,
    quarterAssessments,
    allSubmissions,
    activeQuarter,
    classAssessments,
  ]);

  const selectedAnswerKey = useMemo(
    () => (classAnswerKeys ?? []).find((k) => k.id === selectedAnswerKeyId) ?? null,
    [classAnswerKeys, selectedAnswerKeyId],
  );

  const itemAnalysis = useMemo(() => {
    if (!selectedAnswerKey) return null;
    return computeItemAnalysis(selectedAnswerKey, classScanItems ?? []);
  }, [selectedAnswerKey, classScanItems]);

  const competencyMastery = useMemo(() => {
    return computeCompetencyMastery({
      competencies: quarterCompetencies ?? [],
      answerKeys:
        quarterAnswerKeys.length > 0 ? quarterAnswerKeys : (classAnswerKeys ?? []),
      scanItems: classScanItems ?? [],
      assessments: quarterAssessments,
      submissions: allSubmissions ?? [],
    });
  }, [
    quarterCompetencies,
    quarterAnswerKeys,
    classAnswerKeys,
    classScanItems,
    quarterAssessments,
    allSubmissions,
  ]);

  const filteredOverviewRows = useMemo(() => {
    const rows = classInsights?.rows ?? [];
    if (riskFilter === 'all') return rows;
    return rows.filter((r) => r.riskLevel === riskFilter);
  }, [classInsights, riskFilter]);

  const filteredCompetencyRows = useMemo(() => {
    const rows = competencyMastery.rows;
    if (masteryFilter === 'all') return rows;
    return rows.filter((r) => r.band === masteryFilter);
  }, [competencyMastery, masteryFilter]);

  const remarksRows = useMemo(() => {
    const rows = [...(classInsights?.rows ?? [])];
    rows.sort((a, b) => {
      const lastCmp = a.student.lastName.localeCompare(b.student.lastName, undefined, {
        sensitivity: 'base',
      });
      if (lastCmp !== 0) return lastCmp;
      return a.student.firstName.localeCompare(b.student.firstName, undefined, {
        sensitivity: 'base',
      });
    });
    return rows;
  }, [classInsights]);

  const remarkContextKey = `${activeClassId ?? 'none'}-Q${activeQuarter}-${remarkTone}-${remarkLanguage}`;

  const getRemarkText = (row: StudentInsightRow): string => {
    const editKey = `${remarkContextKey}::${row.student.id}`;
    if (editKey in editedRemarks) {
      return editedRemarks[editKey];
    }
    return generateStudentRemark(row, {
      passingGrade: activeProfile?.passingGrade ?? 75,
      tone: remarkTone,
      language: remarkLanguage,
      subject: activeClass?.subject,
    });
  };

  const handleClassChange = (nextClassId: string) => {
    void updateSettings({ activeClassId: nextClassId });
  };

  const handleQuarterChange = (nextQuarter: Quarter) => {
    void updateSettings({ activeQuarter: nextQuarter });
  };

  const handleCopySingleRemark = async (row: StudentInsightRow) => {
    const text = getRemarkText(row);
    const ok = await copyTextToClipboard(text);
    if (ok) {
      setCopiedStudentId(row.student.id);
      window.setTimeout(() => {
        setCopiedStudentId((prev) => (prev === row.student.id ? null : prev));
      }, 2000);
    }
  };

  const handleCopyAllRemarks = async () => {
    if (remarksRows.length === 0) return;
    const bundle = remarksRows
      .map((row) => `${formatStudentName(row.student)}: ${getRemarkText(row)}`)
      .join('\n');
    const ok = await copyTextToClipboard(bundle);
    if (ok) {
      setCopiedAll(true);
      window.setTimeout(() => setCopiedAll(false), 2200);
    }
  };

  const aiRemarksReady =
    isAiReady(settings?.ai) && Boolean(settings?.ai?.narrativeCommentsEnabled);

  const sampleAnonymizedPreviewJson = useMemo(() => {
    if (!activeClass || remarksRows.length === 0) return '';
    const metrics = buildAnonymizedStudentMetrics({
      row: remarksRows[0],
      gradeLevel: activeClass.gradeLevel,
      subject: activeClass.subject,
      quarter: activeQuarter,
      passingGrade: activeProfile?.passingGrade ?? 75,
      competencyMasteryRows: competencyMastery.rows,
    });
    return JSON.stringify(metrics, null, 2);
  }, [activeClass, remarksRows, activeQuarter, activeProfile, competencyMastery.rows]);

  const scrollAiErrorIntoView = () => {
    requestAnimationFrame(() => {
      aiRemarkErrorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  };

  const handleDraftSingleRemarkWithAi = async (row: StudentInsightRow) => {
    if (!settings?.ai || !activeClass || !aiRemarksReady) return;
    setAiRemarkError(null);
    setAiDraftingStudentId(row.student.id);
    const editKey = `${remarkContextKey}::${row.student.id}`;
    try {
      const result = await generateAiNarrativeRemark({
        row,
        gradeLevel: activeClass.gradeLevel,
        subject: activeClass.subject,
        quarter: activeQuarter,
        passingGrade: activeProfile?.passingGrade ?? 75,
        tone: remarkTone,
        language: remarkLanguage,
        aiSettings: settings.ai,
        competencyMasteryRows: competencyMastery.rows,
      });
      setEditedRemarks((prev) => ({ ...prev, [editKey]: result.remark }));
      setAiDraftedKeys((prev) => ({ ...prev, [editKey]: true }));
    } catch (err) {
      setAiRemarkError(
        err instanceof Error ? err.message : 'Unable to draft remark with AI.',
      );
      scrollAiErrorIntoView();
    } finally {
      setAiDraftingStudentId((prev) => (prev === row.student.id ? null : prev));
    }
  };

  const handleDraftAllRemarksWithAi = async () => {
    if (!settings?.ai || !activeClass || !aiRemarksReady || remarksRows.length === 0) return;
    setAiRemarkError(null);
    const controller = new AbortController();
    aiBatchAbortRef.current = controller;
    setAiBatchDrafting(true);
    setAiBatchProgress({ done: 0, total: remarksRows.length });

    let firstError: string | null = null;
    try {
      for (let i = 0; i < remarksRows.length; i++) {
        if (controller.signal.aborted) break;
        const row = remarksRows[i];
        const editKey = `${remarkContextKey}::${row.student.id}`;
        try {
          const result = await generateAiNarrativeRemark({
            row,
            gradeLevel: activeClass.gradeLevel,
            subject: activeClass.subject,
            quarter: activeQuarter,
            passingGrade: activeProfile?.passingGrade ?? 75,
            tone: remarkTone,
            language: remarkLanguage,
            aiSettings: settings.ai,
            competencyMasteryRows: competencyMastery.rows,
            signal: controller.signal,
          });
          setEditedRemarks((prev) => ({ ...prev, [editKey]: result.remark }));
          setAiDraftedKeys((prev) => ({ ...prev, [editKey]: true }));
        } catch (err) {
          if (controller.signal.aborted) break;
          if (!firstError) {
            firstError =
              err instanceof Error ? err.message : 'An error occurred while drafting AI remarks.';
          }
          // Stop batch early if provider rejected auth or quota
          if (
            firstError.includes('401') ||
            firstError.includes('403') ||
            firstError.includes('429')
          ) {
            break;
          }
        }
        setAiBatchProgress({ done: i + 1, total: remarksRows.length });
      }
      if (firstError) {
        setAiRemarkError(firstError);
        scrollAiErrorIntoView();
      }
    } finally {
      aiBatchAbortRef.current = null;
      setAiBatchDrafting(false);
      setAiBatchProgress(null);
    }
  };

  const handleStopBatchAiDraft = () => {
    aiBatchAbortRef.current?.abort();
  };

  const maxDistributionCount = useMemo(() => {
    if (!classInsights) return 1;
    return Math.max(1, ...classInsights.gradeDistribution.map((b) => b.count));
  }, [classInsights]);

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#0F2B5B] dark:text-[#F4F4F5]">
            Student Insights
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-[#A1A1AA]">
            Free offline early-warning alerts, item analysis, MELCs mastery, and SF9 remarks.
          </p>
        </div>
        <GuideToggleButton pageId="insights" />
      </header>

      <PageGuide
        pageId="insights"
        title="How Student Insights works"
        steps={[
          'Spot learners trending below your passing grade or missing tasks early using your offline Class Record.',
          'Review Smart Scan item difficulty and MELCs competency mastery to pinpoint topics for remediation.',
          'Generate and copy clean English or Filipino SF9 report card remarks in one click.',
        ]}
      />

      {sortedClasses.length === 0 ? (
        <EmptyState
          icon={<LineChart className="h-7 w-7" aria-hidden="true" />}
          title="No Class Sections Yet"
          description="Create your first class section and add learners to unlock offline early-warning insights, item analysis, and report card remarks."
          actionLabel="Go to Classes & Roster"
          onAction={() => navigate('/classes')}
        />
      ) : (
        <>
          {/* Class & Quarter Selector Bar */}
          <section
            aria-label="Class and quarter filter"
            className={`${CARD_SURFACE_CLASS} p-4 sm:p-5`}
          >
            <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:gap-3">
                <label
                  htmlFor="insights-class-select"
                  className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-[#A1A1AA]"
                >
                  Class Section
                </label>
                <select
                  id="insights-class-select"
                  value={activeClass?.id ?? ''}
                  onChange={(e) => handleClassChange(e.target.value)}
                  className="min-h-[44px] rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-900 shadow-2xs transition-colors focus:border-[#0038A8] focus:outline-none focus:ring-2 focus:ring-[#0038A8]/20 dark:border-white/[0.08] dark:bg-[#111114] dark:text-[#F4F4F5] dark:focus:border-[#38BDF8] dark:focus:ring-[#38BDF8]/30"
                >
                  {sortedClasses.map((cls) => (
                    <option key={cls.id} value={cls.id}>
                      {cls.name} — {cls.subject} ({cls.schoolYear})
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span className="mr-1 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-[#A1A1AA]">
                  Quarter
                </span>
                <div
                  role="group"
                  aria-label="Select quarter"
                  className="inline-flex rounded-xl border border-slate-200/80 bg-slate-100/80 p-1 dark:border-white/[0.07] dark:bg-[#111114]"
                >
                  {QUARTERS.map((q) => {
                    const selected = activeQuarter === q;
                    return (
                      <button
                        key={q}
                        type="button"
                        onClick={() => handleQuarterChange(q)}
                        aria-pressed={selected}
                        className={`min-h-[38px] min-w-[44px] rounded-lg px-3 text-sm font-semibold tabular-nums transition-colors ${
                          selected
                            ? 'bg-[#0038A8] text-white shadow-xs dark:bg-[#009BDE]'
                            : 'text-slate-600 hover:text-slate-900 dark:text-[#A1A1AA] dark:hover:text-[#F4F4F5]'
                        }`}
                      >
                        Q{q}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </section>

          {/* Top 4 KPI Cards */}
          <section
            aria-label="Key class insight metrics"
            className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
          >
            <div className={`${CARD_SURFACE_CLASS} p-5`}>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-[#A1A1AA]">
                    Class Average (Q{activeQuarter})
                  </p>
                  <p className="mt-2 text-3xl font-bold tracking-tight text-[#0F2B5B] tabular-nums dark:text-[#F4F4F5]">
                    {classInsights?.classAverage !== null && classInsights?.classAverage !== undefined
                      ? classInsights.classAverage.toFixed(1)
                      : '—'}
                  </p>
                </div>
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EFF6FF] text-[#0038A8] dark:bg-[#38BDF8]/15 dark:text-[#38BDF8]">
                  <GraduationCap className="h-5 w-5" aria-hidden="true" />
                </div>
              </div>
              <p className="mt-2 text-xs text-slate-600 tabular-nums dark:text-[#A1A1AA]">
                {classInsights?.gradedStudents ?? 0} of {classInsights?.totalStudents ?? 0}{' '}
                graded · {classInsights?.passingCount ?? 0} passing
              </p>
            </div>

            <div className={`${CARD_SURFACE_CLASS} p-5`}>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-[#A1A1AA]">
                    At-Risk Learners
                  </p>
                  <p className="mt-2 text-3xl font-bold tracking-tight text-[#CE1126] tabular-nums dark:text-[#F87171]">
                    {classInsights?.criticalCount ?? 0}
                  </p>
                </div>
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-red-50 text-[#CE1126] dark:bg-red-500/15 dark:text-[#F87171]">
                  <AlertTriangle className="h-5 w-5" aria-hidden="true" />
                </div>
              </div>
              <p className="mt-2 text-xs text-slate-600 tabular-nums dark:text-[#A1A1AA]">
                Below {activeProfile?.passingGrade ?? 75} or ≥2 missing tasks
              </p>
            </div>

            <div className={`${CARD_SURFACE_CLASS} p-5`}>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-[#A1A1AA]">
                    Watch List / Missing
                  </p>
                  <p className="mt-2 text-3xl font-bold tracking-tight text-[#D97706] tabular-nums dark:text-[#F59E0B]">
                    {classInsights?.watchCount ?? 0}
                  </p>
                </div>
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-[#D97706] dark:bg-amber-500/15 dark:text-[#F59E0B]">
                  <Eye className="h-5 w-5" aria-hidden="true" />
                </div>
              </div>
              <p className="mt-2 text-xs text-slate-600 tabular-nums dark:text-[#A1A1AA]">
                {classInsights?.totalMissingTasks ?? 0} total missing submission
                {(classInsights?.totalMissingTasks ?? 0) === 1 ? '' : 's'}
              </p>
            </div>

            <div className={`${CARD_SURFACE_CLASS} p-5`}>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-[#A1A1AA]">
                    Needs Remediation
                  </p>
                  <p className="mt-2 text-3xl font-bold tracking-tight text-[#0F2B5B] tabular-nums dark:text-[#F4F4F5]">
                    {competencyMastery.needsRemediationCount}
                  </p>
                </div>
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EFF6FF] text-[#0038A8] dark:bg-[#38BDF8]/15 dark:text-[#38BDF8]">
                  <Target className="h-5 w-5" aria-hidden="true" />
                </div>
              </div>
              <p className="mt-2 text-xs text-slate-600 tabular-nums dark:text-[#A1A1AA]">
                {competencyMastery.assessedCount} assessed MELCs (&lt;50% mastery)
              </p>
            </div>
          </section>

          {/* 4-Tab Navigation */}
          <div
            role="tablist"
            aria-label="Student insights views"
            className="no-scrollbar flex flex-nowrap gap-1.5 overflow-x-auto rounded-2xl border border-slate-200/70 bg-white/80 p-1.5 shadow-2xs sm:flex-wrap dark:border-white/[0.07] dark:bg-[#18181B]/95"
          >
            {(
              [
                {
                  id: 'overview',
                  label: 'Early Warning & Overview',
                  icon: AlertTriangle,
                },
                { id: 'items', label: 'Item Analysis', icon: BarChart3 },
                { id: 'competencies', label: 'Competency Mastery', icon: Target },
                {
                  id: 'remarks',
                  label: 'Report Card Remarks',
                  icon: MessageSquareText,
                },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold whitespace-nowrap transition-colors sm:flex-1 ${
                    isActive
                      ? 'bg-[#0038A8] text-white shadow-xs dark:bg-[#009BDE]'
                      : 'text-slate-600 hover:bg-slate-100/80 hover:text-slate-900 dark:text-[#A1A1AA] dark:hover:bg-white/[0.05] dark:hover:text-[#F4F4F5]'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* TAB 1: Early Warning & Overview */}
          {activeTab === 'overview' && (
            <div role="tabpanel" aria-label="Early Warning and Overview" className="space-y-6">
              {(students ?? []).length === 0 ? (
                <EmptyState
                  icon={<ClipboardList className="h-7 w-7" aria-hidden="true" />}
                  title={`No Learners in ${activeClass?.name ?? 'This Class'}`}
                  description="Add students to this class section first, then record scores in Class Record or scan papers in Smart Scan."
                  actionLabel="Add Students"
                  onAction={() => navigate('/classes')}
                />
              ) : (
                <>
                  {/* Grade Distribution + Category Performance */}
                  <div className="grid gap-6 lg:grid-cols-2">
                    <section className={`${CARD_SURFACE_CLASS} p-5`}>
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <h2 className="text-base font-semibold text-[#0F2B5B] dark:text-[#F4F4F5]">
                            DepEd Grade Distribution
                          </h2>
                          <p className="text-xs text-slate-500 dark:text-[#A1A1AA]">
                            Quarter {activeQuarter} transmuted grade bands
                          </p>
                        </div>
                        <span className="text-xs font-medium text-slate-500 tabular-nums dark:text-[#A1A1AA]">
                          {classInsights?.totalStudents ?? 0} learners
                        </span>
                      </div>

                      <div className="mt-4 space-y-3">
                        {(classInsights?.gradeDistribution ?? []).map((bucket) => {
                          const widthPercent =
                            bucket.count > 0
                              ? Math.max(8, Math.round((bucket.count / maxDistributionCount) * 100))
                              : 0;
                          return (
                            <div key={bucket.band} className="space-y-1">
                              <div className="flex items-center justify-between text-xs">
                                <span className="font-semibold text-slate-700 tabular-nums dark:text-zinc-200">
                                  {bucket.band}
                                </span>
                                <span className="text-slate-600 tabular-nums dark:text-[#A1A1AA]">
                                  {bucket.count} ({bucket.percent.toFixed(0)}%)
                                </span>
                              </div>
                              <div className="h-3 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-[#111114]">
                                <div
                                  className={`h-full rounded-full transition-all duration-300 ${getDistributionBarColor(bucket.band)}`}
                                  style={{ width: `${widthPercent}%` }}
                                />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </section>

                    <section className={`${CARD_SURFACE_CLASS} p-5`}>
                      <div>
                        <h2 className="text-base font-semibold text-[#0F2B5B] dark:text-[#F4F4F5]">
                          Category Performance (Avg PS%)
                        </h2>
                        <p className="text-xs text-slate-500 dark:text-[#A1A1AA]">
                          Average percentage score per grading component
                        </p>
                      </div>

                      <div className="mt-4 grid gap-3 sm:grid-cols-2">
                        {(classInsights?.categoryAverages ?? []).map((cat) => (
                          <div key={cat.categoryId} className={`${INNER_WELL_CLASS} p-3.5`}>
                            <div className="flex items-center justify-between gap-2">
                              <span className="inline-flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-[#F4F4F5]">
                                <span
                                  className="h-2.5 w-2.5 rounded-full"
                                  style={{ backgroundColor: cat.color || '#0038A8' }}
                                />
                                {cat.code}
                              </span>
                              <span className="text-xs font-medium text-slate-500 tabular-nums dark:text-[#A1A1AA]">
                                {cat.weight}% weight
                              </span>
                            </div>
                            <p className="mt-0.5 truncate text-xs text-slate-600 dark:text-[#A1A1AA]">
                              {cat.name}
                            </p>
                            <div className="mt-3 flex items-baseline justify-between">
                              <span className="text-xl font-bold text-[#0F2B5B] tabular-nums dark:text-[#F4F4F5]">
                                {cat.averagePs !== null ? `${cat.averagePs.toFixed(1)}%` : '—'}
                              </span>
                              <span className="text-xs text-slate-500 tabular-nums dark:text-[#A1A1AA]">
                                {cat.gradedCount} graded
                              </span>
                            </div>
                            <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-200/80 dark:bg-white/[0.06]">
                              <div
                                className="h-full rounded-full transition-all duration-300"
                                style={{
                                  width: `${cat.averagePs !== null ? Math.min(100, Math.max(4, cat.averagePs)) : 0}%`,
                                  backgroundColor: cat.color || '#0038A8',
                                }}
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    </section>
                  </div>

                  {/* Risk-Filterable Learner List */}
                  <section className={`${CARD_SURFACE_CLASS} p-5`}>
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                      <div>
                        <h2 className="text-base font-semibold text-[#0F2B5B] dark:text-[#F4F4F5]">
                          Early Warning Learner Roster
                        </h2>
                        <p className="text-xs text-slate-500 dark:text-[#A1A1AA]">
                          Flagged automatically from Class Record scores, missing tasks, and quarter trends
                        </p>
                      </div>

                      <div className="flex flex-wrap gap-2">
                        {(
                          [
                            {
                              id: 'all',
                              label: `All (${classInsights?.totalStudents ?? 0})`,
                            },
                            {
                              id: 'critical',
                              label: `At Risk (${classInsights?.criticalCount ?? 0})`,
                            },
                            {
                              id: 'watch',
                              label: `Watch List (${classInsights?.watchCount ?? 0})`,
                            },
                            {
                              id: 'on_track',
                              label: `On Track (${classInsights?.onTrackCount ?? 0})`,
                            },
                          ] as const
                        ).map((pill) => {
                          const active = riskFilter === pill.id;
                          return (
                            <button
                              key={pill.id}
                              type="button"
                              onClick={() => setRiskFilter(pill.id)}
                              className={`min-h-[44px] rounded-xl border px-3.5 py-2 text-xs font-semibold tabular-nums transition-colors ${
                                active
                                  ? 'border-[#0038A8] bg-[#0038A8] text-white dark:border-[#009BDE] dark:bg-[#009BDE]'
                                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-white/[0.08] dark:bg-[#111114] dark:text-zinc-200 dark:hover:bg-white/[0.05]'
                              }`}
                            >
                              {pill.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {filteredOverviewRows.length === 0 ? (
                      <div className={`${INNER_WELL_CLASS} mt-4 p-6 text-center text-sm text-slate-600 dark:text-[#A1A1AA]`}>
                        No learners match the selected filter.
                      </div>
                    ) : (
                      <div className="mt-4 space-y-3">
                        {filteredOverviewRows.map((row) => {
                          const badge = getRiskBadgeConfig(row.riskLevel);
                          const grade = row.quarterGrade.transmutedGrade;
                          return (
                            <article
                              key={row.student.id}
                              className={`${INNER_WELL_CLASS} flex flex-col gap-3 p-4 lg:flex-row lg:items-center lg:justify-between`}
                            >
                              <div className="min-w-0 flex-1 space-y-2">
                                <div className="flex flex-wrap items-center gap-2">
                                  <h3 className="text-sm font-semibold text-slate-900 dark:text-[#F4F4F5]">
                                    {formatStudentName(row.student)}
                                  </h3>
                                  <span
                                    className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${badge.className}`}
                                  >
                                    {badge.label}
                                  </span>
                                  {row.missingAssessments.length > 0 && (
                                    <span className="inline-flex items-center rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-[#B45309] tabular-nums dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-[#F59E0B]">
                                      {row.missingAssessments.length} missing
                                    </span>
                                  )}
                                  {row.previousQuarterDelta !== null &&
                                    row.previousQuarterDelta !== 0 && (
                                      <span
                                        className={`inline-flex items-center gap-1 text-xs font-semibold tabular-nums ${
                                          row.previousQuarterDelta < 0
                                            ? 'text-[#CE1126] dark:text-[#F87171]'
                                            : 'text-[#15803D] dark:text-[#34D399]'
                                        }`}
                                      >
                                        {row.previousQuarterDelta < 0 ? (
                                          <TrendingDown className="h-3.5 w-3.5" aria-hidden="true" />
                                        ) : (
                                          <TrendingUp className="h-3.5 w-3.5" aria-hidden="true" />
                                        )}
                                        {row.previousQuarterDelta > 0 ? '+' : ''}
                                        {row.previousQuarterDelta} vs Q{activeQuarter - 1}
                                      </span>
                                    )}
                                </div>

                                {row.reasons.length > 0 ? (
                                  <ul className="space-y-1 text-xs text-slate-600 dark:text-[#A1A1AA]">
                                    {row.reasons.map((reason, idx) => (
                                      <li key={idx} className="flex items-start gap-1.5">
                                        <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-slate-400 dark:bg-zinc-500" />
                                        <span>{reason}</span>
                                      </li>
                                    ))}
                                  </ul>
                                ) : (
                                  <p className="text-xs text-slate-500 dark:text-[#A1A1AA]">
                                    {row.riskLevel === 'on_track'
                                      ? 'All submitted assessments are above passing threshold.'
                                      : 'No recorded scores for this quarter yet.'}
                                  </p>
                                )}

                                {row.missingAssessments.length > 0 && (
                                  <div className="flex flex-wrap gap-1.5">
                                    {row.missingAssessments.map((a) => (
                                      <span
                                        key={a.id}
                                        className="rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-700 dark:border-white/[0.08] dark:bg-[#18181B] dark:text-zinc-300"
                                      >
                                        Missing: {a.title}
                                      </span>
                                    ))}
                                  </div>
                                )}
                              </div>

                              <div className="flex flex-col gap-3 sm:flex-row sm:items-center lg:shrink-0">
                                {/* Q1-Q4 Trend Pills */}
                                <div className="flex items-center gap-1">
                                  {QUARTERS.map((q) => {
                                    const val = row.quarterTrend[q];
                                    const isCurrent = q === activeQuarter;
                                    return (
                                      <div
                                        key={q}
                                        className={`flex flex-col items-center rounded-lg border px-2 py-1 text-center tabular-nums ${
                                          isCurrent
                                            ? 'border-[#0038A8]/40 bg-[#EFF6FF] dark:border-[#38BDF8]/40 dark:bg-[#38BDF8]/10'
                                            : 'border-slate-200/80 bg-white dark:border-white/[0.06] dark:bg-[#18181B]'
                                        }`}
                                      >
                                        <span className="text-[10px] font-semibold text-slate-500 dark:text-[#A1A1AA]">
                                          Q{q}
                                        </span>
                                        <span className="text-xs font-bold text-slate-900 dark:text-[#F4F4F5]">
                                          {val !== null ? val : '—'}
                                        </span>
                                      </div>
                                    );
                                  })}
                                </div>

                                {/* Active Quarter Grade */}
                                <div className="flex items-center gap-2">
                                  <div className="min-w-[56px] rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-center dark:border-white/[0.08] dark:bg-[#18181B]">
                                    <span className="block text-[10px] font-semibold uppercase text-slate-500 dark:text-[#A1A1AA]">
                                      Grade
                                    </span>
                                    <span
                                      className={`text-lg font-bold tabular-nums ${
                                        grade === null
                                          ? 'text-slate-400 dark:text-zinc-500'
                                          : grade < (activeProfile?.passingGrade ?? 75)
                                            ? 'text-[#CE1126] dark:text-[#F87171]'
                                            : 'text-[#0F2B5B] dark:text-[#F4F4F5]'
                                      }`}
                                    >
                                      {grade !== null ? grade : '—'}
                                    </span>
                                  </div>

                                  <div className="flex flex-wrap gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() => navigate('/class-record')}
                                      className="inline-flex min-h-[44px] items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-white/[0.08] dark:bg-[#18181B] dark:text-zinc-200 dark:hover:bg-white/[0.06]"
                                    >
                                      <span>Class Record</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setActiveTab('remarks')}
                                      className="inline-flex min-h-[44px] items-center gap-1 rounded-xl bg-[#0038A8] px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#0F2B5B] dark:bg-[#009BDE] dark:hover:bg-[#0284C7]"
                                    >
                                      <span>Remarks</span>
                                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                                    </button>
                                  </div>
                                </div>
                              </div>
                            </article>
                          );
                        })}
                      </div>
                    )}
                  </section>
                </>
              )}
            </div>
          )}

          {/* TAB 2: Item Analysis */}
          {activeTab === 'items' && (
            <div role="tabpanel" aria-label="Item Analysis" className="space-y-6">
              {(classAnswerKeys ?? []).length === 0 ? (
                <EmptyState
                  icon={<BarChart3 className="h-7 w-7" aria-hidden="true" />}
                  title="No Answer Keys for This Class"
                  description="Create an answer key and scan or enter learner sheets in Smart Scan to see item difficulty and distractor analysis."
                  actionLabel="Open Answer Keys"
                  onAction={() => navigate('/answer-keys')}
                />
              ) : (
                <>
                  <section className={`${CARD_SURFACE_CLASS} p-5`}>
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                      <div>
                        <h2 className="text-base font-semibold text-[#0F2B5B] dark:text-[#F4F4F5]">
                          Answer Key Item Analysis
                        </h2>
                        <p className="text-xs text-slate-500 dark:text-[#A1A1AA]">
                          Deduplicated by student (latest scan kept) · pending items excluded
                        </p>
                      </div>

                      <div className="flex items-center gap-2">
                        <label
                          htmlFor="insights-ak-select"
                          className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-[#A1A1AA]"
                        >
                          Answer Key
                        </label>
                        <select
                          id="insights-ak-select"
                          value={selectedAnswerKeyId}
                          onChange={(e) => setSelectedAnswerKeyId(e.target.value)}
                          className="min-h-[44px] rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-900 focus:border-[#0038A8] focus:outline-none focus:ring-2 focus:ring-[#0038A8]/20 dark:border-white/[0.08] dark:bg-[#111114] dark:text-[#F4F4F5] dark:focus:border-[#38BDF8]"
                        >
                          {(classAnswerKeys ?? []).map((ak) => (
                            <option key={ak.id} value={ak.id}>
                              Q{ak.quarter} — {ak.title} ({ak.items.length} items)
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    {itemAnalysis && (
                      <div className="mt-4 grid gap-3 sm:grid-cols-4">
                        <div className={`${INNER_WELL_CLASS} p-3.5`}>
                          <span className="text-xs font-medium text-slate-500 dark:text-[#A1A1AA]">
                            Papers Analyzed
                          </span>
                          <p className="mt-1 text-2xl font-bold text-[#0F2B5B] tabular-nums dark:text-[#F4F4F5]">
                            {itemAnalysis.totalPapers}
                          </p>
                        </div>
                        <div className={`${INNER_WELL_CLASS} p-3.5`}>
                          <span className="text-xs font-medium text-slate-500 dark:text-[#A1A1AA]">
                            Average Score
                          </span>
                          <p className="mt-1 text-2xl font-bold text-[#0F2B5B] tabular-nums dark:text-[#F4F4F5]">
                            {itemAnalysis.totalPapers > 0
                              ? `${itemAnalysis.averageScore} / ${itemAnalysis.maxScore}`
                              : `— / ${itemAnalysis.maxScore}`}
                          </p>
                        </div>
                        <div className={`${INNER_WELL_CLASS} p-3.5`}>
                          <span className="text-xs font-medium text-slate-500 dark:text-[#A1A1AA]">
                            Mean Accuracy
                          </span>
                          <p className="mt-1 text-2xl font-bold text-[#0038A8] tabular-nums dark:text-[#38BDF8]">
                            {itemAnalysis.totalPapers > 0
                              ? `${itemAnalysis.averagePercent.toFixed(1)}%`
                              : '—'}
                          </p>
                        </div>
                        <div className={`${INNER_WELL_CLASS} p-3.5`}>
                          <span className="text-xs font-medium text-slate-500 dark:text-[#A1A1AA]">
                            Most-Missed (&lt;60%)
                          </span>
                          <p className="mt-1 text-2xl font-bold text-[#CE1126] tabular-nums dark:text-[#F87171]">
                            {itemAnalysis.mostMissedItems.length}
                          </p>
                        </div>
                      </div>
                    )}
                  </section>

                  {itemAnalysis && itemAnalysis.totalPapers === 0 ? (
                    <EmptyState
                      icon={<FileCheck2 className="h-7 w-7" aria-hidden="true" />}
                      title="No Graded Scan Papers Yet"
                      description="Scan or manually enter learner answer sheets for this Answer Key in Smart Scan to populate item-by-item statistics."
                      actionLabel="Open Smart Scan"
                      onAction={() => navigate('/smart-scan')}
                    />
                  ) : itemAnalysis ? (
                    <>
                      {/* Most-Missed Items Callouts */}
                      {itemAnalysis.mostMissedItems.length > 0 && (
                        <section className={`${CARD_SURFACE_CLASS} p-5`}>
                          <div className="flex items-center gap-2">
                            <AlertTriangle
                              className="h-5 w-5 text-[#CE1126] dark:text-[#F87171]"
                              aria-hidden="true"
                            />
                            <h3 className="text-base font-semibold text-[#0F2B5B] dark:text-[#F4F4F5]">
                              Most-Missed Items (&lt;60% Correct)
                            </h3>
                          </div>
                          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                            {itemAnalysis.mostMissedItems.map((item) => (
                              <div
                                key={item.itemNumber}
                                className="rounded-xl border border-red-200/80 bg-red-50/60 p-4 dark:border-red-500/25 dark:bg-red-500/10"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-sm font-bold text-[#CE1126] tabular-nums dark:text-[#F87171]">
                                    Item #{item.itemNumber}
                                  </span>
                                  <span className="rounded-full bg-white px-2.5 py-0.5 text-xs font-bold text-[#CE1126] tabular-nums dark:bg-[#111114] dark:text-[#F87171]">
                                    {item.correctRate.toFixed(1)}% correct
                                  </span>
                                </div>
                                <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-700 dark:text-zinc-200">
                                  <span>
                                    Key: <strong>{item.correctAnswer || '—'}</strong>
                                  </span>
                                  {item.topWrongChoice && (
                                    <span>
                                      · Top distractor:{' '}
                                      <strong>
                                        {item.topWrongChoice} ({item.topWrongChoiceCount})
                                      </strong>
                                    </span>
                                  )}
                                </div>
                                {item.competencyCode && (
                                  <p className="mt-2 inline-block rounded-md bg-white/80 px-2 py-0.5 text-[11px] font-semibold text-[#0038A8] dark:bg-[#111114] dark:text-[#38BDF8]">
                                    MELC: {item.competencyCode}
                                  </p>
                                )}
                              </div>
                            ))}
                          </div>
                        </section>
                      )}

                      {/* Full Item Breakdown */}
                      <section className={`${CARD_SURFACE_CLASS} p-5`}>
                        <h3 className="text-base font-semibold text-[#0F2B5B] dark:text-[#F4F4F5]">
                          Full Item Breakdown ({itemAnalysis.items.length} items)
                        </h3>

                        <div className="mt-4 space-y-3">
                          {itemAnalysis.items.map((item) => {
                            const barColor =
                              item.correctRate >= 80
                                ? 'bg-[#15803D] dark:bg-[#34D399]'
                                : item.correctRate >= 50
                                  ? 'bg-[#F59E0B]'
                                  : 'bg-[#CE1126] dark:bg-[#F87171]';

                            const diffClass =
                              item.difficulty === 'Easy'
                                ? 'border-emerald-200 bg-emerald-50 text-[#15803D] dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-[#34D399]'
                                : item.difficulty === 'Moderate'
                                  ? 'border-amber-200 bg-amber-50 text-[#B45309] dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-[#F59E0B]'
                                  : 'border-red-200 bg-red-50 text-[#CE1126] dark:border-red-500/30 dark:bg-red-500/15 dark:text-[#F87171]';

                            const choiceEntries = Object.entries(item.choiceCounts).sort(
                              ([a], [b]) => a.localeCompare(b),
                            );
                            const normalizedCorrect = item.correctAnswer
                              .trim()
                              .toUpperCase();

                            return (
                              <div
                                key={item.itemNumber}
                                className={`${INNER_WELL_CLASS} p-4 space-y-3`}
                              >
                                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <span className="text-sm font-bold text-[#0F2B5B] tabular-nums dark:text-[#F4F4F5]">
                                      Item #{item.itemNumber}
                                    </span>
                                    <span
                                      className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${diffClass}`}
                                    >
                                      {item.difficulty}
                                    </span>
                                    {item.competencyCode && (
                                      <span className="rounded-md border border-blue-200/80 bg-[#EFF6FF] px-2 py-0.5 text-xs font-semibold text-[#0038A8] dark:border-[#38BDF8]/30 dark:bg-[#38BDF8]/10 dark:text-[#38BDF8]">
                                        {item.competencyCode}
                                      </span>
                                    )}
                                  </div>

                                  <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600 tabular-nums dark:text-[#A1A1AA]">
                                    <span>
                                      Correct: <strong className="text-slate-900 dark:text-[#F4F4F5]">{item.correctCount}</strong>
                                    </span>
                                    <span>
                                      Wrong: <strong className="text-slate-900 dark:text-[#F4F4F5]">{item.incorrectCount}</strong>
                                    </span>
                                    <span>
                                      Blank: <strong className="text-slate-900 dark:text-[#F4F4F5]">{item.blankCount}</strong>
                                    </span>
                                    <span className="text-sm font-bold text-[#0F2B5B] dark:text-[#F4F4F5]">
                                      {item.correctRate.toFixed(1)}%
                                    </span>
                                  </div>
                                </div>

                                <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200/80 dark:bg-white/[0.06]">
                                  <div
                                    className={`h-full rounded-full transition-all duration-300 ${barColor}`}
                                    style={{ width: `${Math.max(2, item.correctRate)}%` }}
                                  />
                                </div>

                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="text-xs font-medium text-slate-500 dark:text-[#A1A1AA]">
                                    Choices:
                                  </span>
                                  {choiceEntries.map(([choice, count]) => {
                                    const isKey =
                                      item.type === 'short'
                                        ? choice.trim() === item.correctAnswer.trim()
                                        : choice.toUpperCase() === normalizedCorrect;
                                    const isTopDistractor =
                                      !isKey &&
                                      item.topWrongChoice !== null &&
                                      choice === item.topWrongChoice &&
                                      count > 0;

                                    return (
                                      <span
                                        key={choice}
                                        className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold tabular-nums ${
                                          isKey
                                            ? 'border-emerald-300 bg-emerald-50 text-[#15803D] dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-[#34D399]'
                                            : isTopDistractor
                                              ? 'border-red-300 bg-red-50 text-[#CE1126] dark:border-red-500/40 dark:bg-red-500/15 dark:text-[#F87171]'
                                              : 'border-slate-200 bg-white text-slate-700 dark:border-white/[0.08] dark:bg-[#18181B] dark:text-zinc-300'
                                        }`}
                                      >
                                        {isKey && (
                                          <Star
                                            className="h-3 w-3 fill-current"
                                            aria-label="Correct answer"
                                          />
                                        )}
                                        <span>
                                          {choice}: {count}
                                        </span>
                                        {isTopDistractor && (
                                          <span className="ml-0.5 text-[10px] font-bold uppercase">
                                            Top Distractor
                                          </span>
                                        )}
                                      </span>
                                    );
                                  })}
                                  {item.blankCount > 0 && (
                                    <span className="inline-flex items-center rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-500 tabular-nums dark:border-white/[0.08] dark:bg-[#18181B] dark:text-[#A1A1AA]">
                                      Blank: {item.blankCount}
                                    </span>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </section>
                    </>
                  ) : null}
                </>
              )}
            </div>
          )}

          {/* TAB 3: Competency Mastery */}
          {activeTab === 'competencies' && (
            <div role="tabpanel" aria-label="Competency Mastery" className="space-y-6">
              {competencyMastery.totalCount === 0 ? (
                <EmptyState
                  icon={<BookOpen className="h-7 w-7" aria-hidden="true" />}
                  title={`No MELCs Competencies for Q${activeQuarter}`}
                  description="Add DepEd MELCs competencies in Curriculum & Lessons or tag Answer Key items with competency codes to track section mastery."
                  actionLabel="Open Curriculum & Lessons"
                  onAction={() => navigate('/curriculum')}
                />
              ) : (
                <section className={`${CARD_SURFACE_CLASS} p-5 space-y-5`}>
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <h2 className="text-base font-semibold text-[#0F2B5B] dark:text-[#F4F4F5]">
                        MELCs Competency Mastery (Q{activeQuarter})
                      </h2>
                      <p className="text-xs text-slate-500 dark:text-[#A1A1AA]">
                        Sorted lowest-mastery assessed competencies first to prioritize remediation
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => navigate('/curriculum')}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#0038A8] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#0F2B5B] dark:bg-[#009BDE] dark:hover:bg-[#0284C7]"
                    >
                      <span>Manage MELCs &amp; DLLs</span>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>

                  {/* Mastery Band Summary Pills */}
                  <div className="flex flex-wrap gap-2">
                    {(
                      [
                        { id: 'all', label: `All (${competencyMastery.totalCount})` },
                        {
                          id: 'needs_remediation',
                          label: `Needs Remediation (${competencyMastery.needsRemediationCount})`,
                        },
                        {
                          id: 'nearing_mastery',
                          label: `Nearing Mastery (${competencyMastery.nearingMasteryCount})`,
                        },
                        {
                          id: 'mastered',
                          label: `Mastered (${competencyMastery.masteredCount})`,
                        },
                        {
                          id: 'not_assessed',
                          label: `Not Assessed (${competencyMastery.notAssessedCount})`,
                        },
                      ] as const
                    ).map((pill) => {
                      const active = masteryFilter === pill.id;
                      return (
                        <button
                          key={pill.id}
                          type="button"
                          onClick={() => setMasteryFilter(pill.id)}
                          className={`min-h-[44px] rounded-xl border px-3.5 py-2 text-xs font-semibold tabular-nums transition-colors ${
                            active
                              ? 'border-[#0038A8] bg-[#0038A8] text-white dark:border-[#009BDE] dark:bg-[#009BDE]'
                              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-white/[0.08] dark:bg-[#111114] dark:text-zinc-200 dark:hover:bg-white/[0.05]'
                          }`}
                        >
                          {pill.label}
                        </button>
                      );
                    })}
                  </div>

                  {filteredCompetencyRows.length === 0 ? (
                    <div className={`${INNER_WELL_CLASS} p-6 text-center text-sm text-slate-600 dark:text-[#A1A1AA]`}>
                      No competencies in this mastery band.
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {filteredCompetencyRows.map((row: CompetencyMasteryRow) => {
                        const meta = getMasteryBandMeta(row.band);
                        return (
                          <article
                            key={row.id}
                            className={`${INNER_WELL_CLASS} p-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between`}
                          >
                            <div className="min-w-0 flex-1 space-y-2">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="rounded-lg border border-blue-200/80 bg-[#EFF6FF] px-2.5 py-0.5 text-xs font-bold text-[#0038A8] dark:border-[#38BDF8]/30 dark:bg-[#38BDF8]/10 dark:text-[#38BDF8]">
                                  {row.code}
                                </span>
                                <span
                                  className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${meta.badgeClass}`}
                                >
                                  {meta.label}
                                </span>
                                <span className="rounded-full border border-slate-200 bg-white px-2.5 py-0.5 text-[11px] font-medium text-slate-600 dark:border-white/[0.08] dark:bg-[#18181B] dark:text-[#A1A1AA]">
                                  {getSourceLabel(row.source)}
                                </span>
                                {row.weekLabel && (
                                  <span className="text-xs text-slate-500 dark:text-[#A1A1AA]">
                                    {row.weekLabel}
                                  </span>
                                )}
                              </div>

                              <p className="text-sm font-medium text-slate-900 dark:text-[#F4F4F5]">
                                {row.title}
                              </p>

                              <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 tabular-nums dark:text-[#A1A1AA]">
                                {row.itemAttempts > 0 && (
                                  <span>
                                    Scan items: {row.itemCorrectCount}/{row.itemAttempts} correct
                                  </span>
                                )}
                                {row.assessmentCount > 0 && (
                                  <span>
                                    Linked assessments: {row.assessmentCount}
                                  </span>
                                )}
                                <span>{row.dataPoints} data points</span>
                              </div>
                            </div>

                            <div className="flex flex-col gap-3 sm:flex-row sm:items-center lg:w-72 lg:shrink-0 lg:justify-end">
                              <div className="flex-1 sm:min-w-[130px]">
                                <div className="flex items-center justify-between text-xs font-bold tabular-nums">
                                  <span className="text-slate-500 dark:text-[#A1A1AA]">
                                    Mastery
                                  </span>
                                  <span className="text-[#0F2B5B] dark:text-[#F4F4F5]">
                                    {row.masteryPercent !== null
                                      ? `${row.masteryPercent.toFixed(1)}%`
                                      : '—'}
                                  </span>
                                </div>
                                <div className="mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-slate-200/80 dark:bg-white/[0.06]">
                                  <div
                                    className={`h-full rounded-full transition-all duration-300 ${meta.barClass}`}
                                    style={{
                                      width: `${
                                        row.masteryPercent !== null
                                          ? Math.max(4, Math.min(100, row.masteryPercent))
                                          : 0
                                      }%`,
                                    }}
                                  />
                                </div>
                              </div>

                              <button
                                type="button"
                                onClick={() => navigate('/curriculum')}
                                className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-[#0038A8] transition-colors hover:bg-[#EFF6FF] dark:border-white/[0.08] dark:bg-[#18181B] dark:text-[#38BDF8] dark:hover:bg-white/[0.06]"
                              >
                                <span>Plan Remediation</span>
                              </button>
                            </div>
                          </article>
                        );
                      })}
                    </div>
                  )}
                </section>
              )}
            </div>
          )}

          {/* TAB 4: Report Card Remarks */}
          {activeTab === 'remarks' && (
            <div role="tabpanel" aria-label="Report Card Remarks" className="space-y-6">
              {remarksRows.length === 0 ? (
                <EmptyState
                  icon={<Award className="h-7 w-7" aria-hidden="true" />}
                  title="No Learners to Generate Remarks For"
                  description="Add learners to this class section to generate instant SF9 report card remarks in English or Filipino."
                  actionLabel="Add Students"
                  onAction={() => navigate('/classes')}
                />
              ) : (
                <section className={`${CARD_SURFACE_CLASS} p-5 space-y-5`}>
                  <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                    <div>
                      <h2 className="text-base font-semibold text-[#0F2B5B] dark:text-[#F4F4F5]">
                        SF9 Report Card Remarks (Q{activeQuarter})
                      </h2>
                      <p className="text-xs text-slate-500 dark:text-[#A1A1AA]">
                        100% offline template remarks tailored to each learner&apos;s grade, missing tasks, and strengths
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-3">
                      {/* Tone Selector */}
                      <div
                        role="group"
                        aria-label="Remark tone"
                        className="inline-flex rounded-xl border border-slate-200/80 bg-slate-100/80 p-1 dark:border-white/[0.07] dark:bg-[#111114]"
                      >
                        {(
                          [
                            { id: 'encouraging', label: 'Encouraging' },
                            { id: 'formal', label: 'Formal' },
                            { id: 'concise', label: 'Concise' },
                          ] as const
                        ).map((t) => {
                          const active = remarkTone === t.id;
                          return (
                            <button
                              key={t.id}
                              type="button"
                              onClick={() => setRemarkTone(t.id)}
                              aria-pressed={active}
                              className={`min-h-[38px] rounded-lg px-3 text-xs font-semibold transition-colors ${
                                active
                                  ? 'bg-[#0038A8] text-white shadow-xs dark:bg-[#009BDE]'
                                  : 'text-slate-600 hover:text-slate-900 dark:text-[#A1A1AA] dark:hover:text-[#F4F4F5]'
                              }`}
                            >
                              {t.label}
                            </button>
                          );
                        })}
                      </div>

                      {/* Language Selector */}
                      <div
                        role="group"
                        aria-label="Remark language"
                        className="inline-flex rounded-xl border border-slate-200/80 bg-slate-100/80 p-1 dark:border-white/[0.07] dark:bg-[#111114]"
                      >
                        {(
                          [
                            { id: 'en', label: 'English' },
                            { id: 'fil', label: 'Filipino' },
                          ] as const
                        ).map((lang) => {
                          const active = remarkLanguage === lang.id;
                          return (
                            <button
                              key={lang.id}
                              type="button"
                              onClick={() => setRemarkLanguage(lang.id)}
                              aria-pressed={active}
                              className={`min-h-[38px] rounded-lg px-3 text-xs font-semibold transition-colors ${
                                active
                                  ? 'bg-[#0038A8] text-white shadow-xs dark:bg-[#009BDE]'
                                  : 'text-slate-600 hover:text-slate-900 dark:text-[#A1A1AA] dark:hover:text-[#F4F4F5]'
                              }`}
                            >
                              {lang.label}
                            </button>
                          );
                        })}
                      </div>

                      {aiRemarksReady && !aiBatchDrafting && (
                        <button
                          type="button"
                          onClick={() => void handleDraftAllRemarksWithAi()}
                          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-violet-300/80 bg-violet-50 px-3.5 py-2 text-xs font-semibold text-violet-800 transition-colors hover:bg-violet-100 dark:border-violet-500/35 dark:bg-violet-500/15 dark:text-violet-300 dark:hover:bg-violet-500/25"
                        >
                          <Sparkles className="h-4 w-4" aria-hidden="true" />
                          <span>Draft All with AI</span>
                        </button>
                      )}

                      {aiRemarksReady && aiBatchDrafting && (
                        <button
                          type="button"
                          onClick={handleStopBatchAiDraft}
                          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-red-300 bg-red-50 px-3.5 py-2 text-xs font-semibold text-[#CE1126] transition-colors hover:bg-red-100 dark:border-red-500/35 dark:bg-red-500/15 dark:text-[#F87171]"
                        >
                          <Square className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                          <span className="tabular-nums">
                            Stop ({aiBatchProgress?.done ?? 0}/{aiBatchProgress?.total ?? 0})
                          </span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => void handleCopyAllRemarks()}
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#0038A8] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#0F2B5B] dark:bg-[#009BDE] dark:hover:bg-[#0284C7]"
                      >
                        {copiedAll ? (
                          <>
                            <Check className="h-4 w-4" aria-hidden="true" />
                            <span>Copied All Remarks!</span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-4 w-4" aria-hidden="true" />
                            <span>Copy All Remarks</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Privacy-Preserving Optional AI Banner */}
                  {!aiRemarksReady ? (
                    <div className="flex flex-col gap-2.5 rounded-xl border border-blue-200/75 bg-[#EFF6FF]/75 px-4 py-3 text-xs text-slate-700 sm:flex-row sm:items-center sm:justify-between dark:border-[#38BDF8]/20 dark:bg-[#38BDF8]/[0.06] dark:text-zinc-300">
                      <div className="flex items-start gap-2.5">
                        <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-[#0038A8] dark:text-[#38BDF8]" aria-hidden="true" />
                        <span>
                          Optional BYOK AI can draft personalized SF9 narrative remarks with student names &amp; LRNs automatically stripped. Offline template remarks above work anytime without AI.
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => navigate('/settings?tab=ai')}
                        className="inline-flex min-h-[36px] shrink-0 items-center justify-center rounded-lg border border-[#0038A8]/30 bg-white px-3 py-1.5 text-xs font-semibold text-[#0038A8] hover:bg-blue-50 dark:border-[#38BDF8]/30 dark:bg-[#18181B] dark:text-[#38BDF8] dark:hover:bg-white/[0.06]"
                      >
                        Configure Optional AI
                      </button>
                    </div>
                  ) : (
                    <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/75 p-3.5 space-y-2.5 dark:border-emerald-500/25 dark:bg-emerald-500/10">
                      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                        <div className="flex items-center gap-2 text-xs font-medium text-[#15803D] dark:text-[#34D399]">
                          <Shield className="h-4 w-4 shrink-0" aria-hidden="true" />
                          <span>
                            BYOK AI Active ({settings?.ai ? `${AI_PROVIDER_PRESETS[settings.ai.provider].shortLabel} · ${settings.ai.model}` : 'BYOK'}) · Student Names &amp; LRNs Auto-Stripped
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setShowAnonymizedPreview((prev) => !prev)}
                          className="inline-flex min-h-[34px] shrink-0 items-center gap-1.5 rounded-lg border border-emerald-300/80 bg-white px-2.5 py-1 text-xs font-semibold text-[#15803D] hover:bg-emerald-50 dark:border-emerald-500/35 dark:bg-[#18181B] dark:text-[#34D399]"
                        >
                          <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>
                            {showAnonymizedPreview ? 'Hide Anonymized Payload' : 'Preview Anonymized Payload'}
                          </span>
                        </button>
                      </div>

                      {showAnonymizedPreview && sampleAnonymizedPreviewJson && (
                        <pre className="max-h-56 overflow-auto rounded-lg border border-emerald-200/70 bg-white p-3 text-[11px] leading-relaxed text-slate-700 dark:border-white/[0.08] dark:bg-[#111114] dark:text-zinc-300">
                          {sampleAnonymizedPreviewJson}
                        </pre>
                      )}
                    </div>
                  )}

                  {aiRemarkError && (
                    <div
                      ref={aiRemarkErrorRef}
                      role="alert"
                      className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-[#FEF2F2] p-3.5 text-xs font-medium text-[#CE1126] dark:border-red-500/30 dark:bg-red-500/10 dark:text-[#F87171]"
                    >
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>{aiRemarkError}</span>
                    </div>
                  )}

                  <div className="space-y-3">
                    {remarksRows.map((row) => {
                      const badge = getRiskBadgeConfig(row.riskLevel);
                      const editKey = `${remarkContextKey}::${row.student.id}`;
                      const isEdited = editKey in editedRemarks;
                      const isAiDraft = Boolean(aiDraftedKeys[editKey] && isEdited);
                      const isDraftingThis = aiDraftingStudentId === row.student.id;
                      const remarkText = getRemarkText(row);
                      const isCopied = copiedStudentId === row.student.id;
                      const grade = row.quarterGrade.transmutedGrade;

                      return (
                        <article
                          key={row.student.id}
                          className={`${INNER_WELL_CLASS} p-4 space-y-2.5`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="text-sm font-semibold text-slate-900 dark:text-[#F4F4F5]">
                                {formatStudentName(row.student)}
                              </h3>
                              <span
                                className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${badge.className}`}
                              >
                                {badge.label}
                              </span>
                              <span className="rounded-lg border border-slate-200 bg-white px-2 py-0.5 text-xs font-bold text-[#0F2B5B] tabular-nums dark:border-white/[0.08] dark:bg-[#18181B] dark:text-[#F4F4F5]">
                                Grade: {grade !== null ? grade : '—'}
                              </span>
                              {isAiDraft && (
                                <span className="inline-flex items-center gap-1 rounded-full border border-violet-200 bg-violet-50 px-2 py-0.5 text-[11px] font-semibold text-violet-700 dark:border-violet-500/30 dark:bg-violet-500/15 dark:text-violet-300">
                                  <Sparkles className="h-3 w-3" aria-hidden="true" />
                                  AI Draft · Verify
                                </span>
                              )}
                            </div>

                            <div className="flex flex-wrap items-center gap-2">
                              {aiRemarksReady && (
                                <button
                                  type="button"
                                  disabled={isDraftingThis || aiBatchDrafting}
                                  onClick={() => void handleDraftSingleRemarkWithAi(row)}
                                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-violet-200 bg-white px-3 py-2 text-xs font-semibold text-violet-700 transition-colors hover:bg-violet-50 disabled:opacity-50 dark:border-violet-500/30 dark:bg-[#18181B] dark:text-violet-300 dark:hover:bg-violet-500/15"
                                >
                                  {isDraftingThis ? (
                                    <>
                                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                                      <span>Drafting...</span>
                                    </>
                                  ) : (
                                    <>
                                      <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                                      <span>Draft with AI</span>
                                    </>
                                  )}
                                </button>
                              )}

                              {isEdited && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditedRemarks((prev) => {
                                      const next = { ...prev };
                                      delete next[editKey];
                                      return next;
                                    });
                                    setAiDraftedKeys((prev) => {
                                      const next = { ...prev };
                                      delete next[editKey];
                                      return next;
                                    });
                                  }}
                                  className="inline-flex min-h-[44px] items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600 transition-colors hover:bg-slate-50 dark:border-white/[0.08] dark:bg-[#18181B] dark:text-[#A1A1AA] dark:hover:bg-white/[0.06]"
                                >
                                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                                  <span>Reset</span>
                                </button>
                              )}

                              <button
                                type="button"
                                onClick={() => void handleCopySingleRemark(row)}
                                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-[#0038A8] transition-colors hover:bg-[#EFF6FF] dark:border-white/[0.08] dark:bg-[#18181B] dark:text-[#38BDF8] dark:hover:bg-white/[0.06]"
                              >
                                {isCopied ? (
                                  <>
                                    <CheckCircle2
                                      className="h-4 w-4 text-[#15803D] dark:text-[#34D399]"
                                      aria-hidden="true"
                                    />
                                    <span className="text-[#15803D] dark:text-[#34D399]">
                                      Copied
                                    </span>
                                  </>
                                ) : (
                                  <>
                                    <Copy className="h-4 w-4" aria-hidden="true" />
                                    <span>Copy</span>
                                  </>
                                )}
                              </button>
                            </div>
                          </div>

                          <label htmlFor={`remark-${row.student.id}`} className="sr-only">
                            Report card remark for {formatStudentName(row.student)}
                          </label>
                          <textarea
                            id={`remark-${row.student.id}`}
                            rows={2}
                            value={remarkText}
                            onChange={(e) =>
                              setEditedRemarks((prev) => ({
                                ...prev,
                                [editKey]: e.target.value,
                              }))
                            }
                            className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm leading-relaxed text-slate-800 focus:border-[#0038A8] focus:outline-none focus:ring-2 focus:ring-[#0038A8]/20 dark:border-white/[0.08] dark:bg-[#18181B] dark:text-[#F4F4F5] dark:focus:border-[#38BDF8] dark:focus:ring-[#38BDF8]/30"
                          />
                        </article>
                      );
                    })}
                  </div>
                </section>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}

export default InsightsPage;
