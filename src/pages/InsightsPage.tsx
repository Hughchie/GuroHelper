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
            <h1 className="text-2xl font-bold tracking-tight text-[#0F2B5B] dark:text-slate-100">
              Student Insights
            </h1>
            <span className="inline-flex items-center rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-[#D97706] dark:bg-amber-950/60 dark:text-amber-300">
              Phase 4
            </span>
          </div>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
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
        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xs dark:border-neutral-800 dark:bg-[#0D0D0D]">
          <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-red-50 text-[#CE1126] dark:bg-red-950/50 dark:text-red-300">
            <AlertTriangle className="h-5 w-5" aria-hidden="true" />
          </div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Free Struggling-Student Alerts
          </h2>
          <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300">
            Rule-based early warning flags for learners dropping below passing grade or
            accumulating missing tasks—100% offline.
          </p>
        </div>

        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xs dark:border-neutral-800 dark:bg-[#0D0D0D]">
          <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-[#EFF6FF] text-[#0038A8] dark:bg-blue-950/60 dark:text-blue-300">
            <BarChart3 className="h-5 w-5" aria-hidden="true" />
          </div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Item &amp; Competency Mastery
          </h2>
          <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300">
            Identify the most-missed quiz questions and lowest-scoring MELCs competencies
            across your section.
          </p>
        </div>

        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xs dark:border-neutral-800 dark:bg-[#0D0D0D]">
          <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-[#EFF6FF] text-[#0038A8] dark:bg-blue-950/60 dark:text-blue-300">
            <MessageSquareText className="h-5 w-5" aria-hidden="true" />
          </div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Report Card Remarks
          </h2>
          <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300">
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
