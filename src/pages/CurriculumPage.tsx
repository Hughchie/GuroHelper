import { useNavigate } from 'react-router-dom';
import { BookOpen, CalendarCheck2, FileSpreadsheet, ListChecks } from 'lucide-react';
import { PageGuide, GuideToggleButton } from '../components/PageGuide';
import { EmptyState } from '../components/EmptyState';

export function CurriculumPage() {
  const navigate = useNavigate();

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight text-[#0F2B5B] dark:text-[#F4F4F5]">
              Curriculum &amp; Lessons
            </h1>
            <span className="inline-flex items-center rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-[#D97706] dark:bg-amber-500/15 dark:text-[#F59E0B]">
              Phase 4
            </span>
          </div>
          <p className="mt-1 text-sm text-slate-600 dark:text-[#A1A1AA]">
            Organize DepEd MELCs competencies and build Daily Lesson Logs (DLL/DLP).
          </p>
        </div>
        <GuideToggleButton pageId="curriculum" />
      </header>

      <PageGuide
        pageId="curriculum"
        title="How Curriculum & Lessons work"
        steps={[
          'Browse or import your quarter’s Most Essential Learning Competencies (MELCs) per grade and subject.',
          'Draft Daily Lesson Logs (DLL) or Detailed Lesson Plans (DLP) aligned to each competency.',
          'Track pacing across Q1–Q4 and link quizzes directly to competencies for mastery tracking.',
        ]}
      />

      <div className="grid gap-4 md:grid-cols-3">
        <div className="rounded-2xl border border-slate-200/65 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_6px_20px_-6px_rgba(15,23,42,0.05)] dark:border-white/[0.07] dark:bg-[#18181B]/95 dark:shadow-[0_1px_2px_rgba(0,0,0,0.45),0_10px_28px_-10px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.04)]">
          <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-[#EFF6FF] text-[#0038A8] dark:bg-[#38BDF8]/15 dark:text-[#38BDF8]">
            <ListChecks className="h-5 w-5" aria-hidden="true" />
          </div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-[#F4F4F5]">
            MELCs Competency Tracker
          </h2>
          <p className="mt-1.5 text-sm text-slate-600 dark:text-[#A1A1AA]">
            Mark competencies as Planned, Taught, or Assessed per quarter across all your
            handled sections.
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200/65 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_6px_20px_-6px_rgba(15,23,42,0.05)] dark:border-white/[0.07] dark:bg-[#18181B]/95 dark:shadow-[0_1px_2px_rgba(0,0,0,0.45),0_10px_28px_-10px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.04)]">
          <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-[#EFF6FF] text-[#0038A8] dark:bg-[#38BDF8]/15 dark:text-[#38BDF8]">
            <CalendarCheck2 className="h-5 w-5" aria-hidden="true" />
          </div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-[#F4F4F5]">
            DLL / DLP Lesson Builder
          </h2>
          <p className="mt-1.5 text-sm text-slate-600 dark:text-[#A1A1AA]">
            Structured templates for Objectives, Content, Learning Resources, Procedures,
            and Reflection notes—stored offline.
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200/65 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_6px_20px_-6px_rgba(15,23,42,0.05)] dark:border-white/[0.07] dark:bg-[#18181B]/95 dark:shadow-[0_1px_2px_rgba(0,0,0,0.45),0_10px_28px_-10px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.04)]">
          <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-[#EFF6FF] text-[#0038A8] dark:bg-[#38BDF8]/15 dark:text-[#38BDF8]">
            <FileSpreadsheet className="h-5 w-5" aria-hidden="true" />
          </div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-[#F4F4F5]">
            Assessment Alignment
          </h2>
          <p className="mt-1.5 text-sm text-slate-600 dark:text-[#A1A1AA]">
            Connect Written Works and Performance Tasks to target MELCs so you always know
            which skills need review.
          </p>
        </div>
      </div>

      <EmptyState
        icon={<BookOpen className="h-7 w-7" aria-hidden="true" />}
        title="MELCs & Lesson Planning Arrives in Phase 4"
        description="You can start by organizing your classes and grading profiles in My Classes and Grading & Settings."
        actionLabel="Manage My Classes"
        onAction={() => navigate('/classes')}
      />
    </div>
  );
}

export default CurriculumPage;
