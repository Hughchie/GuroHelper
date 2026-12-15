import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  AlertTriangle,
  ArrowRight,
  Award,
  BookOpen,
  Camera,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Circle,
  ClipboardList,
  FileSpreadsheet,
  GraduationCap,
  Plus,
  Users,
  X,
} from 'lucide-react';
import { db } from '../db/database';
import { updateSettings } from '../db/repositories';
import { exportClassToXlsx } from '../lib/export';
import { computeStudentQuarterGrade } from '../lib/grading';
import { PageGuide, GuideToggleButton } from '../components/PageGuide';
import { EmptyState } from '../components/EmptyState';
import type {
  Assessment,
  ClassSection,
  GradingProfile,
  Quarter,
  SchoolProfile,
  Student,
  Submission,
} from '../types/models';

function getTimeGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

interface ClassCardMetrics {
  quarter: Quarter;
  maleCount: number;
  femaleCount: number;
  totalStudents: number;
  classAverage: number | null;
  atRiskCount: number;
  passingGrade: number;
  profileName: string;
}

export function HomePage() {
  const navigate = useNavigate();
  const [checklistOpen, setChecklistOpen] = useState(true);
  const [completedBannerExpanded, setCompletedBannerExpanded] = useState(false);
  const [exportingClassId, setExportingClassId] = useState<string | null>(null);
  const [exportFeedback, setExportFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const settings = useLiveQuery(() => db.appSettings.get('singleton'), []);
  const schoolProfiles = useLiveQuery<SchoolProfile[]>(
    () => db.schoolProfiles.filter((p) => p.deletedAt === null).toArray(),
    [],
  );
  const classes = useLiveQuery<ClassSection[]>(
    () => db.classes.filter((c) => c.deletedAt === null).toArray(),
    [],
  );
  const students = useLiveQuery<Student[]>(
    () => db.students.filter((s) => s.deletedAt === null).toArray(),
    [],
  );
  const assessments = useLiveQuery<Assessment[]>(
    () => db.assessments.filter((a) => a.deletedAt === null).toArray(),
    [],
  );
  const submissions = useLiveQuery<Submission[]>(
    () => db.submissions.filter((s) => s.deletedAt === null).toArray(),
    [],
  );
  const gradingProfiles = useLiveQuery<GradingProfile[]>(
    () => db.gradingProfiles.filter((g) => g.deletedAt === null).toArray(),
    [],
  );

  const schoolProfile = schoolProfiles?.[0] ?? null;
  const activeClasses = classes ?? [];
  const activeStudents = students ?? [];
  const activeAssessments = assessments ?? [];
  const activeSubmissions = submissions ?? [];
  const activeProfiles = gradingProfiles ?? [];

  const hasFirstClass = activeClasses.length > 0;
  const hasStudents = activeStudents.length > 0;
  const hasRecordedScore = activeSubmissions.some((s) => s.score !== null);

  const checklistSteps = [
    {
      id: 'setup-class',
      title: 'Set up School Profile & First Class',
      description: 'Add your school details and create a class section with a grading formula.',
      completed: hasFirstClass,
      to: hasFirstClass ? '/settings' : '/classes',
      actionLabel: hasFirstClass ? 'School Profile' : 'Create First Class',
    },
    {
      id: 'add-students',
      title: 'Add Students to Your Roster',
      description: 'Enter learners individually or bulk-paste Male and Female lists.',
      completed: hasStudents,
      to: '/classes',
      actionLabel: 'Add Students',
    },
    {
      id: 'record-score',
      title: 'Record or Scan Your First Score',
      description: 'Create an assessment in Class Record and log scores (or use Smart Scan).',
      completed: hasRecordedScore,
      to: '/class-record',
      actionLabel: 'Open Class Record',
    },
    {
      id: 'export-excel',
      title: 'Export DepEd Excel',
      description: 'Download your DepEd-compatible E-Class Record (.xlsx) workbook with live formulas.',
      completed: Boolean(settings?.lastExportedAt),
      to: '/class-record',
      actionLabel: 'Open Class Record',
    },
  ];

  const completedCount = checklistSteps.filter((step) => step.completed).length;
  const nextStepIndex = checklistSteps.findIndex((step) => !step.completed);
  const allStepsComplete = completedCount === checklistSteps.length;

  const { classMetricsMap, kpiSummary } = useMemo(() => {
    const map = new Map<string, ClassCardMetrics>();
    const profileMap = new Map<string, GradingProfile>();
    for (const p of activeProfiles) {
      profileMap.set(p.id, p);
    }
    const fallbackProfile = activeProfiles[0];

    let totalMale = 0;
    let totalFemale = 0;
    let totalAtRisk = 0;
    let totalGradedSum = 0;
    let totalGradedCount = 0;

    for (const cls of activeClasses) {
      const quarter: Quarter =
        settings?.activeClassId === cls.id
          ? settings.activeQuarter
          : cls.currentQuarter;

      const classStudents = activeStudents.filter((s) => s.classId === cls.id);
      const maleCount = classStudents.filter((s) => s.gender === 'M').length;
      const femaleCount = classStudents.filter((s) => s.gender === 'F').length;
      totalMale += maleCount;
      totalFemale += femaleCount;

      const profile = profileMap.get(cls.gradingProfileId) ?? fallbackProfile;
      const quarterAssessments = activeAssessments.filter(
        (a) => a.classId === cls.id && a.quarter === quarter,
      );

      let classAverage: number | null = null;
      let atRiskCount = 0;

      if (profile && classStudents.length > 0 && quarterAssessments.length > 0) {
        const assessmentIds = new Set(quarterAssessments.map((a) => a.id));
        const relevantSubmissions = activeSubmissions.filter((sub) =>
          assessmentIds.has(sub.assessmentId),
        );

        let sumGrades = 0;
        let gradedStudents = 0;

        for (const student of classStudents) {
          const result = computeStudentQuarterGrade(
            student.id,
            quarterAssessments,
            relevantSubmissions,
            profile,
          );
          if (result.hasAnyScores && result.transmutedGrade !== null) {
            sumGrades += result.transmutedGrade;
            gradedStudents++;
            totalGradedSum += result.transmutedGrade;
            totalGradedCount++;
            if (result.transmutedGrade < profile.passingGrade) {
              atRiskCount++;
              totalAtRisk++;
            }
          }
        }

        if (gradedStudents > 0) {
          classAverage = Math.round((sumGrades / gradedStudents) * 10) / 10;
        }
      }

      map.set(cls.id, {
        quarter,
        maleCount,
        femaleCount,
        totalStudents: classStudents.length,
        classAverage,
        atRiskCount,
        passingGrade: profile?.passingGrade ?? 75,
        profileName: profile?.name ?? 'DepEd Standard',
      });
    }

    const overallAverage =
      totalGradedCount > 0
        ? Math.round((totalGradedSum / totalGradedCount) * 10) / 10
        : null;

    return {
      classMetricsMap: map,
      kpiSummary: {
        activeClassCount: activeClasses.length,
        totalLearners: totalMale + totalFemale,
        totalMale,
        totalFemale,
        overallAverage,
        gradedCount: totalGradedCount,
        atRiskTotal: totalAtRisk,
      },
    };
  }, [
    activeClasses,
    activeStudents,
    activeAssessments,
    activeSubmissions,
    activeProfiles,
    settings?.activeClassId,
    settings?.activeQuarter,
  ]);

  const sortedClasses = useMemo(
    () =>
      [...activeClasses].sort(
        (a, b) => a.gradeLevel - b.gradeLevel || a.section.localeCompare(b.section),
      ),
    [activeClasses],
  );

  const teacherName = schoolProfile?.teacherName?.trim();
  const greetingText = teacherName
    ? `${getTimeGreeting()}, ${teacherName}!`
    : `${getTimeGreeting()}, Teacher!`;

  const handleOpenClassRecord = async (classId: string, quarter: Quarter) => {
    await updateSettings({ activeClassId: classId, activeQuarter: quarter });
    navigate('/class-record');
  };

  const handleManageRoster = async (classId: string) => {
    await updateSettings({ activeClassId: classId });
    navigate('/classes');
  };

  const handleScanPapers = async (classId: string) => {
    await updateSettings({ activeClassId: classId });
    navigate('/smart-scan');
  };

  const handleQuickExportXlsx = async (classId: string) => {
    if (exportingClassId) return;
    setExportingClassId(classId);
    setExportFeedback(null);
    try {
      const { filename, status } = await exportClassToXlsx(classId);
      if (status === 'cancelled') return;
      setExportFeedback({
        type: 'success',
        message: `Downloaded ${filename} (Term 1–3, Final Grades & Helper sheets).`,
      });
      setTimeout(() => setExportFeedback(null), 5000);
    } catch (err) {
      setExportFeedback({
        type: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'Unable to export class record .xlsx.',
      });
    } finally {
      setExportingClassId(null);
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {/* Top Header */}
      <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#0F2B5B] dark:text-[#F4F4F5] sm:text-3xl">
            {greetingText}
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-[#A1A1AA]">
            {schoolProfile?.schoolName
              ? `${schoolProfile.schoolName}${schoolProfile.schoolYear ? ` · SY ${schoolProfile.schoolYear}` : ''}`
              : 'Your offline-first DepEd class record & grading workspace.'}
          </p>
        </div>

        <div className="flex items-center gap-2.5 self-start sm:self-auto">
          <GuideToggleButton pageId="home" />
          <Link
            to="/classes"
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#0038A8] px-4 py-2 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-[#0F2B5B] dark:bg-[#009BDE] dark:hover:bg-[#0284C7]"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            New Class
          </Link>
        </div>
      </header>

      {/* Getting Started Hero Card (VERY TOP when < 4 steps completed) or Compact Green Banner when 4/4 */}
      {!allStepsComplete ? (
        <section
          aria-label="Getting Started Setup"
          className="overflow-hidden rounded-2xl border border-slate-200/65 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04),0_6px_20px_-6px_rgba(15,23,42,0.05)] dark:border-white/[0.07] dark:bg-[#18181B]/95 dark:shadow-[0_1px_2px_rgba(0,0,0,0.45),0_10px_28px_-10px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.04)]"
        >
          {/* Top DepEd gradient accent strip */}
          <div className="h-1.5 w-full bg-gradient-to-r from-[#0F2B5B] via-[#0038A8] to-[#F59E0B] dark:from-[#009BDE] dark:via-[#38BDF8] dark:to-[#F59E0B]" />

          <div className="p-5 sm:p-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-extrabold tracking-wider text-[#D97706] uppercase ring-1 ring-[#F59E0B]/40 dark:bg-amber-500/15 dark:text-[#F59E0B] dark:ring-amber-500/30">
                    <span className="h-2 w-2 animate-pulse rounded-full bg-[#F59E0B]" />
                    START HERE
                  </span>
                  <span className="rounded-full bg-[#EFF6FF] px-2.5 py-0.5 text-xs font-bold text-[#0038A8] tabular-nums dark:bg-[#38BDF8]/15 dark:text-[#38BDF8]">
                    {completedCount} of 4 completed
                  </span>
                </div>

                <h2 className="text-lg font-bold text-[#0F2B5B] dark:text-[#F4F4F5] sm:text-xl">
                  Start Here: Quick 4-Step Setup
                </h2>
                <p className="text-xs text-slate-600 dark:text-[#A1A1AA] sm:text-sm">
                  Follow Step 1 first to set up your class, then add learners and log your first score.
                </p>
              </div>

              <div className="flex items-center gap-3 self-start sm:self-center">
                <div className="h-2.5 w-32 overflow-hidden rounded-full bg-slate-100 dark:bg-white/[0.06]">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#0038A8] to-[#F59E0B] transition-all duration-300 dark:from-[#38BDF8] dark:to-[#F59E0B]"
                    style={{ width: `${(completedCount / 4) * 100}%` }}
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setChecklistOpen((prev) => !prev)}
                  aria-expanded={checklistOpen}
                  aria-label={checklistOpen ? 'Collapse setup steps' : 'Expand setup steps'}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200/75 bg-[#F8FAFC] text-slate-600 transition-colors hover:bg-slate-100 dark:border-white/[0.08] dark:bg-white/[0.04] dark:text-zinc-300 dark:hover:bg-white/[0.08]"
                >
                  {checklistOpen ? (
                    <ChevronUp className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <ChevronDown className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>

            {checklistOpen && (
              <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {checklistSteps.map((step, index) => {
                  const isNextStep = index === nextStepIndex;

                  return (
                    <div
                      key={step.id}
                      className={`flex min-w-0 flex-col justify-between rounded-xl border p-4 transition-all ${
                        step.completed
                          ? 'border-emerald-200/75 bg-emerald-50/60 dark:border-emerald-500/20 dark:bg-emerald-500/[0.07]'
                          : isNextStep
                            ? 'border-[#0038A8]/40 bg-[#EFF6FF]/60 ring-2 ring-[#0038A8] dark:border-[#F59E0B]/40 dark:bg-[#111114]/90 dark:ring-[#F59E0B]/70'
                            : 'border-slate-200/60 bg-[#F8FAFC] dark:border-white/[0.06] dark:bg-white/[0.03]'
                      }`}
                    >
                      <div>
                        <div className="mb-2 flex items-center justify-between gap-2">
                          <span
                            className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold tabular-nums ${
                              step.completed
                                ? 'bg-[#15803D] text-white dark:bg-[#10B981] dark:text-zinc-950'
                                : isNextStep
                                  ? 'bg-[#0038A8] text-white dark:bg-[#F59E0B] dark:text-zinc-950'
                                  : 'bg-slate-200 text-slate-700 dark:bg-white/[0.08] dark:text-zinc-300'
                            }`}
                          >
                            {index + 1}
                          </span>

                          {step.completed ? (
                            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#15803D] dark:text-[#10B981]">
                              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                              Done
                            </span>
                          ) : isNextStep ? (
                            <span className="rounded-full bg-[#F59E0B] px-2 py-0.5 text-[10px] font-extrabold tracking-wider text-slate-950 uppercase">
                              DO THIS NEXT
                            </span>
                          ) : (
                            <Circle className="h-4 w-4 text-slate-300 dark:text-zinc-600" aria-hidden="true" />
                          )}
                        </div>

                        <p
                          className={`text-sm font-bold ${
                            step.completed
                              ? 'text-[#15803D] dark:text-[#10B981]'
                              : 'text-[#0F2B5B] dark:text-[#F4F4F5]'
                          }`}
                        >
                          {step.title}
                        </p>
                        <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-[#A1A1AA]">
                          {step.description}
                        </p>
                      </div>

                      <Link
                        to={step.to}
                        className={`mt-4 inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors ${
                          isNextStep
                            ? 'bg-[#0038A8] text-white shadow-xs hover:bg-[#0F2B5B] dark:bg-[#009BDE] dark:hover:bg-[#0284C7]'
                            : 'border border-slate-200/75 bg-white text-[#0038A8] hover:bg-[#EFF6FF] dark:border-white/[0.08] dark:bg-white/[0.04] dark:text-[#38BDF8] dark:hover:bg-white/[0.08]'
                        }`}
                      >
                        <span>{step.actionLabel}</span>
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </Link>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      ) : (
        <section
          aria-label="Getting Started Complete"
          className="overflow-hidden rounded-2xl border border-emerald-200/75 bg-emerald-50/70 dark:border-emerald-500/20 dark:bg-emerald-500/[0.08]"
        >
          <button
            type="button"
            onClick={() => setCompletedBannerExpanded((prev) => !prev)}
            className="flex w-full items-center justify-between gap-3 px-5 py-3 text-left"
          >
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="h-5 w-5 shrink-0 text-[#15803D] dark:text-[#10B981]" aria-hidden="true" />
              <span className="text-sm font-bold text-[#15803D] dark:text-[#10B981]">
                Setup Complete (4 of 4) — Your class record workspace is ready!
              </span>
            </div>
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#15803D] dark:text-[#10B981]">
              {completedBannerExpanded ? 'Hide' : 'Review'}
              {completedBannerExpanded ? (
                <ChevronUp className="h-4 w-4" aria-hidden="true" />
              ) : (
                <ChevronDown className="h-4 w-4" aria-hidden="true" />
              )}
            </span>
          </button>

          {completedBannerExpanded && (
            <div className="grid grid-cols-1 gap-2.5 border-t border-emerald-200/75 px-5 py-3 sm:grid-cols-2 lg:grid-cols-4 dark:border-emerald-500/20">
              {checklistSteps.map((step, index) => (
                <Link
                  key={step.id}
                  to={step.to}
                  className="flex min-w-0 items-center gap-2 rounded-xl bg-white/80 px-3 py-2 text-xs font-semibold text-[#15803D] hover:bg-white dark:bg-[#18181B]/95 dark:text-[#10B981] dark:hover:bg-white/[0.06]"
                >
                  <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="truncate">
                    {index + 1}. {step.title}
                  </span>
                </Link>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Collapsible 3-step Page Guide */}
      <PageGuide
        pageId="home"
        title="How Home & Class Overview Works"
        steps={[
          'Set up your classes and Male/Female student rosters under My Classes.',
          'Tap Open Class Record on any class card to add Written Works, Performance Tasks, or Term Exams.',
          'Monitor each class average and spot learners needing extra help right here on your dashboard.',
        ]}
      />

      {/* iBU Portal-Inspired At-a-Glance KPI Strip */}
      <section aria-label="At-a-Glance Summary" className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="flex min-w-0 items-center gap-3.5 rounded-2xl border border-slate-200/65 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_6px_20px_-6px_rgba(15,23,42,0.05)] dark:border-white/[0.07] dark:bg-[#18181B]/95 dark:shadow-[0_1px_2px_rgba(0,0,0,0.45),0_10px_28px_-10px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.04)]">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#EFF6FF] text-[#0038A8] dark:bg-[#38BDF8]/15 dark:text-[#38BDF8]">
            <BookOpen className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-[#A1A1AA]">
              Active Classes
            </p>
            <p className="mt-0.5 text-2xl font-bold text-[#0F2B5B] tabular-nums dark:text-[#F4F4F5]">
              {kpiSummary.activeClassCount}
            </p>
            <p className="truncate text-[11px] text-slate-500 dark:text-[#A1A1AA]">
              Grades 1–10 sections
            </p>
          </div>
        </div>

        <div className="flex min-w-0 items-center gap-3.5 rounded-2xl border border-slate-200/65 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_6px_20px_-6px_rgba(15,23,42,0.05)] dark:border-white/[0.07] dark:bg-[#18181B]/95 dark:shadow-[0_1px_2px_rgba(0,0,0,0.45),0_10px_28px_-10px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.04)]">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-[#D97706] dark:bg-amber-500/15 dark:text-[#F59E0B]">
            <Users className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-[#A1A1AA]">
              Total Learners
            </p>
            <p className="mt-0.5 text-2xl font-bold text-[#0F2B5B] tabular-nums dark:text-[#F4F4F5]">
              {kpiSummary.totalLearners}
            </p>
            <p className="truncate text-[11px] text-slate-500 tabular-nums dark:text-[#A1A1AA]">
              {kpiSummary.totalMale} Male · {kpiSummary.totalFemale} Female
            </p>
          </div>
        </div>

        <div className="flex min-w-0 items-center gap-3.5 rounded-2xl border border-slate-200/65 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_6px_20px_-6px_rgba(15,23,42,0.05)] dark:border-white/[0.07] dark:bg-[#18181B]/95 dark:shadow-[0_1px_2px_rgba(0,0,0,0.45),0_10px_28px_-10px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.04)]">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-[#15803D] dark:bg-emerald-500/15 dark:text-[#10B981]">
            <Award className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-[#A1A1AA]">
              Overall Average
            </p>
            <p className="mt-0.5 text-2xl font-bold text-[#0F2B5B] tabular-nums dark:text-[#F4F4F5]">
              {kpiSummary.overallAverage !== null
                ? kpiSummary.overallAverage.toFixed(1)
                : '—'}
            </p>
            <p className="truncate text-[11px] text-slate-500 tabular-nums dark:text-[#A1A1AA]">
              {kpiSummary.gradedCount > 0
                ? `Across ${kpiSummary.gradedCount} graded learners`
                : 'Log scores to compute'}
            </p>
          </div>
        </div>

        <div className="flex min-w-0 items-center gap-3.5 rounded-2xl border border-slate-200/65 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_6px_20px_-6px_rgba(15,23,42,0.05)] dark:border-white/[0.07] dark:bg-[#18181B]/95 dark:shadow-[0_1px_2px_rgba(0,0,0,0.45),0_10px_28px_-10px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.04)]">
          <div
            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${
              kpiSummary.atRiskTotal > 0
                ? 'bg-[#FEF2F2] text-[#CE1126] dark:bg-red-500/15 dark:text-[#F87171]'
                : 'bg-emerald-50 text-[#15803D] dark:bg-emerald-500/15 dark:text-[#10B981]'
            }`}
          >
            <AlertTriangle className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-[#A1A1AA]">
              Learners Needing Help
            </p>
            <p
              className={`mt-0.5 text-2xl font-bold tabular-nums ${
                kpiSummary.atRiskTotal > 0
                  ? 'text-[#CE1126] dark:text-[#F87171]'
                  : 'text-[#15803D] dark:text-[#10B981]'
              }`}
            >
              {kpiSummary.atRiskTotal}
            </p>
            <p className="truncate text-[11px] text-slate-500 dark:text-[#A1A1AA]">
              {kpiSummary.atRiskTotal > 0
                ? 'Below passing threshold'
                : 'No at-risk scores flagged'}
            </p>
          </div>
        </div>
      </section>

      {/* My Classes Overview */}
      <section aria-label="My Classes Overview">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-[#0F2B5B] dark:text-[#F4F4F5]">
              My Classes Overview
            </h2>
            <p className="text-xs text-slate-500 dark:text-[#A1A1AA]">
              Tap any class to enter grades, manage learners, or scan papers.
            </p>
          </div>
          {sortedClasses.length > 0 && (
            <span className="rounded-full bg-white px-3 py-1 text-xs font-semibold text-slate-700 ring-1 ring-slate-200/75 tabular-nums dark:bg-[#18181B]/95 dark:text-zinc-300 dark:ring-white/[0.08]">
              {sortedClasses.length} {sortedClasses.length === 1 ? 'Class' : 'Classes'}
            </span>
          )}
        </div>

        {exportFeedback && (
          <div
            className={`mb-4 flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm font-medium ${
              exportFeedback.type === 'success'
                ? 'border-emerald-200/80 bg-emerald-50 text-[#15803D] dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:text-[#10B981]'
                : 'border-red-200/80 bg-[#FEF2F2] text-[#CE1126] dark:border-red-500/25 dark:bg-red-500/10 dark:text-[#F87171]'
            }`}
          >
            <div className="flex items-center gap-2">
              {exportFeedback.type === 'success' ? (
                <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              ) : (
                <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
              )}
              <span>{exportFeedback.message}</span>
            </div>
            <button
              type="button"
              onClick={() => setExportFeedback(null)}
              aria-label="Dismiss export notice"
              className="rounded-lg p-1 hover:bg-black/5 dark:hover:bg-white/10"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        )}

        {sortedClasses.length === 0 ? (
          <EmptyState
            icon={<GraduationCap className="h-7 w-7" aria-hidden="true" />}
            title="No classes yet"
            description="Create your first Grade & Section to organize your Male and Female learner roster, record scores, and compute DepEd transmuted grades automatically."
            actionLabel="+ Create Your First Class"
            onAction={() => navigate('/classes')}
          />
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {sortedClasses.map((cls) => {
              const metrics = classMetricsMap.get(cls.id);
              const quarter = metrics?.quarter ?? cls.currentQuarter;
              const isActive = settings?.activeClassId === cls.id;

              return (
                <article
                  key={cls.id}
                  className={`flex min-w-0 flex-col justify-between rounded-2xl border bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_6px_20px_-6px_rgba(15,23,42,0.05)] transition-shadow hover:shadow-md dark:bg-[#18181B]/95 dark:shadow-[0_1px_2px_rgba(0,0,0,0.45),0_10px_28px_-10px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.04)] ${
                    isActive
                      ? 'border-[#0038A8]/50 ring-1 ring-[#0038A8]/20 dark:border-[#38BDF8]/40 dark:ring-[#38BDF8]/20'
                      : 'border-slate-200/65 dark:border-white/[0.07]'
                  }`}
                >
                  <div>
                    {/* Top row: Grade & Section + Gold Quarter badge */}
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="text-base font-bold text-[#0F2B5B] dark:text-[#F4F4F5]">
                          Grade {cls.gradeLevel} – {cls.section}
                        </h3>
                        <p className="text-sm font-medium text-slate-700 dark:text-zinc-300">
                          {cls.subject}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-500 dark:text-[#A1A1AA]">
                          SY {cls.schoolYear} · {metrics?.profileName}
                        </p>
                      </div>

                      <span className="inline-flex shrink-0 items-center rounded-full border border-[#F59E0B]/40 bg-amber-50 px-2.5 py-1 text-xs font-bold text-[#D97706] tabular-nums dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-[#F59E0B]">
                        T{quarter}
                      </span>
                    </div>

                    {/* Stats Strip */}
                    <div className="mt-4 grid grid-cols-2 gap-2.5 rounded-xl border border-slate-200/60 bg-[#F8FAFC] p-3 dark:border-white/[0.06] dark:bg-[#111114]/90">
                      <div>
                        <p className="text-[11px] font-medium uppercase tracking-wide text-slate-500 dark:text-[#A1A1AA]">
                          Learners
                        </p>
                        <p className="mt-0.5 text-sm font-bold text-slate-900 tabular-nums dark:text-[#F4F4F5]">
                          {metrics?.maleCount ?? 0} M · {metrics?.femaleCount ?? 0} F
                        </p>
                        <p className="text-[11px] text-slate-500 tabular-nums dark:text-[#A1A1AA]">
                          {metrics?.totalStudents ?? 0} total
                        </p>
                      </div>

                      <div>
                        <p className="text-[11px] font-medium uppercase tracking-wide text-slate-500 dark:text-[#A1A1AA]">
                          Class Average
                        </p>
                        <p
                          className={`mt-0.5 text-sm font-bold tabular-nums ${
                            metrics?.classAverage !== null &&
                            metrics?.classAverage !== undefined
                              ? metrics.classAverage < (metrics.passingGrade ?? 75)
                                ? 'text-[#CE1126] dark:text-[#F87171]'
                                : 'text-[#15803D] dark:text-[#10B981]'
                              : 'text-slate-400 dark:text-zinc-500'
                          }`}
                        >
                          {metrics?.classAverage !== null &&
                          metrics?.classAverage !== undefined
                            ? metrics.classAverage.toFixed(1)
                            : '—'}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-[#A1A1AA]">
                          Transmuted (T{quarter})
                        </p>
                      </div>
                    </div>

                    {/* At-Risk Badge (only shown when > 0) */}
                    {metrics && metrics.atRiskCount > 0 && (
                      <div className="mt-3 flex items-center gap-1.5 rounded-xl border border-red-200/80 bg-[#FEF2F2] px-3 py-2 text-xs font-semibold text-[#CE1126] dark:border-red-500/25 dark:bg-red-500/10 dark:text-[#F87171]">
                        <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span className="tabular-nums">
                          {metrics.atRiskCount}{' '}
                          {metrics.atRiskCount === 1 ? 'learner' : 'learners'} below{' '}
                          {metrics.passingGrade} (At Risk)
                        </span>
                      </div>
                    )}
                  </div>

                  {/* 1-tap Action Buttons */}
                  <div className="mt-4 flex flex-col gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => handleOpenClassRecord(cls.id, quarter)}
                      className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#0038A8] px-4 py-2 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-[#0F2B5B] dark:bg-[#009BDE] dark:hover:bg-[#0284C7]"
                    >
                      <ClipboardList className="h-4 w-4" aria-hidden="true" />
                      Open Class Record
                    </button>

                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => handleManageRoster(cls.id)}
                        className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-slate-200/75 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition-colors hover:border-blue-200 hover:bg-[#EFF6FF] hover:text-[#0038A8] dark:border-white/[0.08] dark:bg-white/[0.04] dark:text-zinc-200 dark:hover:border-[#38BDF8]/40 dark:hover:bg-[#38BDF8]/10 dark:hover:text-[#38BDF8]"
                      >
                        <Users className="h-4 w-4" aria-hidden="true" />
                        Manage Roster
                      </button>

                      <button
                        type="button"
                        onClick={() => handleScanPapers(cls.id)}
                        className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-slate-200/75 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition-colors hover:border-blue-200 hover:bg-[#EFF6FF] hover:text-[#0038A8] dark:border-white/[0.08] dark:bg-white/[0.04] dark:text-zinc-200 dark:hover:border-[#38BDF8]/40 dark:hover:bg-[#38BDF8]/10 dark:hover:text-[#38BDF8]"
                      >
                        <Camera className="h-4 w-4" aria-hidden="true" />
                        Scan Papers
                      </button>
                    </div>

                    <button
                      type="button"
                      disabled={exportingClassId === cls.id}
                      onClick={() => void handleQuickExportXlsx(cls.id)}
                      className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl border border-emerald-200/80 bg-emerald-50/70 px-3 py-2 text-xs font-semibold text-[#15803D] transition-colors hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:text-[#10B981] dark:hover:bg-emerald-500/20"
                    >
                      <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
                      {exportingClassId === cls.id ? 'Exporting .xlsx...' : 'Export .xlsx'}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

export default HomePage;
