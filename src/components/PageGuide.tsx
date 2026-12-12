import { useLiveQuery } from 'dexie-react-hooks';
import { HelpCircle, X } from 'lucide-react';
import { db } from '../db/database';
import { updateSettings } from '../db/repositories';

export interface PageGuideProps {
  pageId: string;
  title: string;
  steps: [string, string, string];
}

export function PageGuide({ pageId, title, steps }: PageGuideProps) {
  const settings = useLiveQuery(() => db.appSettings.get('singleton'), []);

  if (!settings) {
    return null;
  }

  const dismissed = settings.dismissedGuides ?? [];
  if (dismissed.includes(pageId)) {
    return null;
  }

  const handleDismiss = async () => {
    const nextDismissed = Array.from(new Set([...dismissed, pageId]));
    await updateSettings({ dismissedGuides: nextDismissed });
  };

  return (
    <section
      aria-label={title}
      className="mb-6 rounded-2xl border border-blue-200 bg-[#EFF6FF] p-4 sm:p-5 dark:border-neutral-800 dark:bg-[#0D0D0D]"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-center gap-2.5">
          <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#0038A8] text-white dark:bg-blue-600">
            <HelpCircle className="h-4 w-4" aria-hidden="true" />
          </span>
          <h2 className="text-sm font-semibold text-[#0F2B5B] sm:text-base dark:text-neutral-100">
            {title}
          </h2>
        </div>

        <button
          type="button"
          onClick={handleDismiss}
          className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 self-start rounded-lg border border-blue-200 bg-white px-3 py-1.5 text-xs font-medium text-[#0F2B5B] transition-colors hover:bg-blue-50 focus:outline-none focus:ring-2 focus:ring-[#0038A8] dark:border-neutral-700 dark:bg-[#141414] dark:text-neutral-200 dark:hover:bg-neutral-800"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
          Got it, hide
        </button>
      </div>

      <ol className="mt-4 grid gap-3 sm:grid-cols-3">
        {steps.map((step, index) => (
          <li
            key={index}
            className="flex items-start gap-2.5 rounded-xl bg-white/90 p-3 text-sm text-slate-700 ring-1 ring-blue-100 dark:bg-[#141414] dark:text-neutral-200 dark:ring-neutral-800"
          >
            <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#0038A8] text-xs font-bold text-white tabular-nums dark:bg-blue-600">
              {index + 1}
            </span>
            <span className="leading-snug">{step}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}

export function GuideToggleButton({ pageId }: { pageId: string }) {
  const settings = useLiveQuery(() => db.appSettings.get('singleton'), []);
  const dismissed = settings?.dismissedGuides ?? [];
  const isHidden = dismissed.includes(pageId);

  const handleToggle = async () => {
    if (!settings) return;
    const nextDismissed = isHidden
      ? dismissed.filter((id) => id !== pageId)
      : Array.from(new Set([...dismissed, pageId]));
    await updateSettings({ dismissedGuides: nextDismissed });
  };

  return (
    <button
      type="button"
      onClick={handleToggle}
      aria-pressed={!isHidden}
      title={isHidden ? 'Show how this page works' : 'Hide page guide'}
      className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border px-3 py-1.5 text-sm font-medium transition-colors focus:outline-none focus:ring-2 focus:ring-[#0038A8] ${
        isHidden
          ? 'border-[#E2E8F0] bg-white text-slate-700 hover:border-blue-300 hover:bg-[#EFF6FF] hover:text-[#0038A8] dark:border-neutral-800 dark:bg-[#0D0D0D] dark:text-neutral-200 dark:hover:border-neutral-700 dark:hover:bg-neutral-900 dark:hover:text-white'
          : 'border-blue-200 bg-[#EFF6FF] text-[#0038A8] hover:bg-blue-100 dark:border-neutral-700 dark:bg-[#141414] dark:text-blue-300 dark:hover:bg-neutral-800'
      }`}
    >
      <HelpCircle className="h-4 w-4" aria-hidden="true" />
      <span>Guide</span>
    </button>
  );
}
