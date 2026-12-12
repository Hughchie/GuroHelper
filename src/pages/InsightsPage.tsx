import { useNavigate } from 'react-router-dom';
import { AlertTriangle, BarChart3, LineChart, MessageSquareText } from 'lucide-react';
import { PageGuide, GuideToggleButton } from '../components/PageGuide';
import { EmptyState } from '../components/EmptyState';

export function InsightsPage() {
  const navigate = useNavigate();

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight text-[#0F2B5B] dark:text-[#F4F4F5]">
              Student Insights
            </h1>
            <span className="inline-flex items-center rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-[#D97706] dark:bg-amber-500/15 dark:text-[#F59E0B]">
              Phase 4
            </span>
          </div>
          <p className="mt-1 text-sm text-slate-600 dark:text-[#A1A1AA]">
            Free offline struggling-student alerts, item analysis, and mastery reports.
          </p>
        </div>
        <GuideToggleButton pageId="insights" />
      </header>

      <PageGuide
        pageId="insights"
        title="How Student Insights works"
        steps={[
          'GuroHelper analyzes your Class Record and Smart Scan results offline with zero cost.',
          'Spot students trending below your passing grade (e.g. 75) or missing Written Works early in the quarter.',
          'Review item difficulty and competency mastery to plan targeted classroom remediation.',
        ]}
      />

      <div className="grid gap-4 md:grid-cols-3">
        <div className="rounded-2xl border border-slate-200/65 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_6px_20px_-6px_rgba(15,23,42,0.05)] dark:border-white/[0.07] dark:bg-[#18181B]/95 dark:shadow-[0_1px_2px_rgba(0,0,0,0.45),0_10px_28px_-10px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.04)]">
          <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-red-50 text-[#CE1126] dark:bg-red-500/15 dark:text-[#F87171]">
            <AlertTriangle className="h-5 w-5" aria-hidden="true" />
          </div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-[#F4F4F5]">
            Free Struggling-Student Alerts
          </h2>
          <p className="mt-1.5 text-sm text-slate-600 dark:text-[#A1A1AA]">
            Rule-based early warning flags for learners dropping below passing grade or
            accumulating missing tasks—100% offline.
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200/65 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_6px_20px_-6px_rgba(15,23,42,0.05)] dark:border-white/[0.07] dark:bg-[#18181B]/95 dark:shadow-[0_1px_2px_rgba(0,0,0,0.45),0_10px_28px_-10px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.04)]">
          <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-[#EFF6FF] text-[#0038A8] dark:bg-[#38BDF8]/15 dark:text-[#38BDF8]">
            <BarChart3 className="h-5 w-5" aria-hidden="true" />
          </div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-[#F4F4F5]">
            Item &amp; Competency Mastery
          </h2>
          <p className="mt-1.5 text-sm text-slate-600 dark:text-[#A1A1AA]">
            Identify the most-missed quiz questions and lowest-scoring MELCs competencies
            across your section.
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200/65 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_6px_20px_-6px_rgba(15,23,42,0.05)] dark:border-white/[0.07] dark:bg-[#18181B]/95 dark:shadow-[0_1px_2px_rgba(0,0,0,0.45),0_10px_28px_-10px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.04)]">
          <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-[#EFF6FF] text-[#0038A8] dark:bg-[#38BDF8]/15 dark:text-[#38BDF8]">
            <MessageSquareText className="h-5 w-5" aria-hidden="true" />
          </div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-[#F4F4F5]">
            Report Card Remarks
          </h2>
          <p className="mt-1.5 text-sm text-slate-600 dark:text-[#A1A1AA]">
            Free template-based learner remarks in Phase 4, plus optional privacy-safe AI
            narrative remarks (name &amp; LRN stripped) in Phase 5.
          </p>
        </div>
      </div>

      <EmptyState
        icon={<LineChart className="h-7 w-7" aria-hidden="true" />}
        title="Detailed Student Insights Arrive in Phase 4"
        description="In the meantime, your Home dashboard already highlights at-risk counts per class, and Class Record flags failing grades automatically."
        actionLabel="View Home Overview"
        onAction={() => navigate('/')}
      />
    </div>
  );
}

export default InsightsPage;
