import React from 'react';

export interface EmptyStateProps {
  icon: React.ReactNode;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}

export function EmptyState({
  icon,
  title,
  description,
  actionLabel,
  onAction,
}: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-slate-200/65 bg-white px-6 py-12 text-center shadow-[0_1px_2px_rgba(15,23,42,0.04),0_6px_20px_-6px_rgba(15,23,42,0.05)] dark:border-white/[0.07] dark:bg-[#18181B]/95 dark:shadow-[0_1px_2px_rgba(0,0,0,0.45),0_10px_28px_-10px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.04)]">
      <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-[#EFF6FF] text-[#0038A8] dark:bg-[#38BDF8]/15 dark:text-[#38BDF8]">
        {icon}
      </div>
      <h3 className="text-lg font-semibold text-slate-900 dark:text-[#F4F4F5]">
        {title}
      </h3>
      <p className="mt-2 max-w-md text-sm leading-relaxed text-slate-600 dark:text-[#A1A1AA]">
        {description}
      </p>
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="mt-6 inline-flex min-h-[44px] items-center justify-center rounded-xl bg-[#0038A8] px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-[#0F2B5B] focus:outline-none focus:ring-2 focus:ring-[#0038A8] focus:ring-offset-2 active:scale-95 dark:bg-[#009BDE] dark:hover:bg-[#0284C7] dark:focus:ring-[#38BDF8] dark:focus:ring-offset-[#09090B]"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}

export default EmptyState;
