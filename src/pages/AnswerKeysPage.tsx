import { useNavigate } from 'react-router-dom';
import { CheckSquare, FileCheck2, Printer, Tag } from 'lucide-react';
import { PageGuide, GuideToggleButton } from '../components/PageGuide';
import { EmptyState } from '../components/EmptyState';

export function AnswerKeysPage() {
  const navigate = useNavigate();

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight text-[#0F2B5B] dark:text-slate-100">
              Answer Keys &amp; Bubble Sheets
            </h1>
            <span className="inline-flex items-center rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-[#D97706] dark:bg-amber-950/60 dark:text-amber-300">
              Phase 3
            </span>
          </div>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            Create master answer keys and print free offline-scannable OMR bubble sheets.
          </p>
        </div>
        <GuideToggleButton pageId="answer-keys" />
      </header>

      <PageGuide
        pageId="answer-keys"
        title="How Answer Keys & Printable OMR Sheets work"
        steps={[
          'Build a Master Answer Key for your quiz or quarterly exam (Multiple Choice, True/False, or Short Answer).',
          'Download and print free OMR Bubble Sheet PDFs customized with your class section and item count.',
          'Scan answered papers in Smart Scan and sync scores straight into your Class Record.',
        ]}
      />

      <div className="grid gap-4 md:grid-cols-3">
        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xs dark:border-neutral-800 dark:bg-[#0D0D0D]">
          <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-[#EFF6FF] text-[#0038A8] dark:bg-blue-950/60 dark:text-blue-300">
            <CheckSquare className="h-5 w-5" aria-hidden="true" />
          </div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Master Answer Key Editor
          </h2>
          <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300">
            Supports 4-choice and 5-choice MCQ, True/False, and Short Answer items with
            per-question point values.
          </p>
        </div>

        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xs dark:border-neutral-800 dark:bg-[#0D0D0D]">
          <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-[#EFF6FF] text-[#0038A8] dark:bg-blue-950/60 dark:text-blue-300">
            <Printer className="h-5 w-5" aria-hidden="true" />
          </div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Printable OMR PDF Generator
          </h2>
          <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300">
            Generate crisp, printer-friendly bubble sheets offline with alignment fiducials
            and Student ID / LRN blocks.
          </p>
        </div>

        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xs dark:border-neutral-800 dark:bg-[#0D0D0D]">
          <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-[#EFF6FF] text-[#0038A8] dark:bg-blue-950/60 dark:text-blue-300">
            <Tag className="h-5 w-5" aria-hidden="true" />
          </div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            MELCs Competency Tagging
          </h2>
          <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300">
            Tag each test item with its DepEd MELC code so item analysis and remediation
            insights compute automatically.
          </p>
        </div>
      </div>

      <EmptyState
        icon={<FileCheck2 className="h-7 w-7" aria-hidden="true" />}
        title="Master Answer Keys & OMR PDFs Arrive in Phase 3"
        description="Right now in Phase 1, you can set up your classes, import your student roster, and record Written Works, Performance Tasks, and Quarterly Assessments in Class Record."
        actionLabel="Go to Class Record"
        onAction={() => navigate('/class-record')}
      />
    </div>
  );
}

export default AnswerKeysPage;
