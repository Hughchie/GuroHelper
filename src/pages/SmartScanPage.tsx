import { useNavigate } from 'react-router-dom';
import { Camera, CheckCircle2, Layers, Sparkles } from 'lucide-react';
import { PageGuide, GuideToggleButton } from '../components/PageGuide';
import { EmptyState } from '../components/EmptyState';

export function SmartScanPage() {
  const navigate = useNavigate();

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight text-[#0F2B5B] dark:text-slate-100">
              Smart Scan
            </h1>
            <span className="inline-flex items-center rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-[#D97706] dark:bg-amber-950/60 dark:text-amber-300">
              Phase 3
            </span>
          </div>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            Snap-All-First, Review-Later paper checking right from your phone camera.
          </p>
        </div>
        <GuideToggleButton pageId="smart-scan" />
      </header>

      <PageGuide
        pageId="smart-scan"
        title="How Smart Scan works"
        steps={[
          'Pick the class assessment and open your phone camera to snap papers one after another without stopping.',
          'GuroHelper grades OMR bubble sheets completely offline on your device in seconds.',
          'Review flagged or low-confidence items with 1-tap overrides before saving scores to your Class Record.',
        ]}
      />

      <div className="grid gap-4 md:grid-cols-3">
        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xs dark:border-neutral-800 dark:bg-[#0D0D0D]">
          <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-[#EFF6FF] text-[#0038A8] dark:bg-blue-950/60 dark:text-blue-300">
            <Layers className="h-5 w-5" aria-hidden="true" />
          </div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Snap-All-First Queue
          </h2>
          <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300">
            Capture an entire stack of 40–50 student papers rapidly in class, then review
            results calmly at your desk.
          </p>
        </div>

        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xs dark:border-neutral-800 dark:bg-[#0D0D0D]">
          <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-[#EFF6FF] text-[#0038A8] dark:bg-blue-950/60 dark:text-blue-300">
            <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
          </div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Offline OMR + Tap-to-Override
          </h2>
          <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300">
            Free offline bubble detection highlights erased or faint marks so you can tap
            to confirm or override any answer.
          </p>
        </div>

        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xs dark:border-neutral-800 dark:bg-[#0D0D0D]">
          <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-[#D97706] dark:bg-amber-950/50 dark:text-amber-300">
            <Sparkles className="h-5 w-5" aria-hidden="true" />
          </div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Optional Vision AI (Phase 5)
          </h2>
          <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300">
            Need to check regular handwritten quizzes without bubble sheets? Opt-in Vision
            AI support with automatic name/LRN stripping arrives in Phase 5.
          </p>
        </div>
      </div>

      <EmptyState
        icon={<Camera className="h-7 w-7" aria-hidden="true" />}
        title="Camera OMR Scanner Arrives in Phase 3"
        description="While Smart Scan is being built, you can already enter and auto-compute student scores directly in the adaptive Class Record."
        actionLabel="Open Class Record"
        onAction={() => navigate('/class-record')}
      />
    </div>
  );
}

export default SmartScanPage;
