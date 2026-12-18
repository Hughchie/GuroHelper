import {
  Camera,
  Copy,
  Download,
  Edit3,
  FileCheck2,
  Link2,
  Loader2,
  PenLine,
  Trash2,
} from 'lucide-react';
import { EmptyState } from '../EmptyState';
import type {
  AnswerKey,
  Assessment,
  ClassSection,
  GradingCategory,
  Quarter,
} from '../../types/models';
import { formatPoints, formatRelativeDate } from './answerKeysHelpers';

export interface AnswerKeysListViewProps {
  activeClass: ClassSection | null;
  activeQuarter: Quarter;
  quarterAnswerKeys: AnswerKey[] | undefined;
  assessmentById: Map<string, Assessment>;
  assessmentsByDomainGroup: Map<string, Assessment[]>;
  categoryById: Map<string, GradingCategory>;
  downloadingKeyId: string | null;
  confirmDeleteId: string | null;
  onStartCreate: () => void;
  onStartEdit: (key: AnswerKey) => void;
  onDownloadPdf: (key: AnswerKey) => void;
  onOpenInSmartScan: (key: AnswerKey) => void;
  onOpenManualEntry: (key: AnswerKey) => void;
  onDuplicateKey: (key: AnswerKey) => void;
  onRequestDeleteId: (id: string | null) => void;
  onConfirmDeleteKey: (key: AnswerKey) => void;
}

export function AnswerKeysListView({
  activeClass,
  activeQuarter,
  quarterAnswerKeys,
  assessmentById,
  assessmentsByDomainGroup,
  categoryById,
  downloadingKeyId,
  confirmDeleteId,
  onStartCreate,
  onStartEdit,
  onDownloadPdf,
  onOpenInSmartScan,
  onOpenManualEntry,
  onDuplicateKey,
  onRequestDeleteId,
  onConfirmDeleteKey,
}: AnswerKeysListViewProps) {
  if (!quarterAnswerKeys || quarterAnswerKeys.length === 0) {
    return (
      <EmptyState
        icon={<FileCheck2 className="h-7 w-7" aria-hidden="true" />}
        title={`No Answer Keys for Term ${activeQuarter}`}
        description={`Create your first master answer key for ${activeClass?.name ?? 'this class'} to print free offline OMR bubble sheets and scan student papers in Smart Scan.`}
        actionLabel="Create Answer Key"
        onAction={onStartCreate}
      />
    );
  }

  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
      {quarterAnswerKeys.map((key) => {
        const linked = key.assessmentId ? assessmentById.get(key.assessmentId) : undefined;
        const linkedGroupId = key.domainGroupId ?? linked?.domainGroupId ?? null;
        const linkedGroupSiblings = linkedGroupId
          ? assessmentsByDomainGroup.get(linkedGroupId) ?? []
          : [];
        const linkedGroupTotal = linkedGroupSiblings.reduce(
          (sum, a) => sum + a.totalPoints,
          0,
        );
        const linkedCat = linked ? categoryById.get(linked.categoryId) : undefined;
        const isDownloading = downloadingKeyId === key.id;
        const isConfirmingDelete = confirmDeleteId === key.id;

        return (
          <article
            key={key.id}
            className="flex min-w-0 flex-col justify-between rounded-2xl border border-slate-200/65 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_6px_20px_-6px_rgba(15,23,42,0.05)] dark:border-white/[0.07] dark:bg-[#18181B]/95 dark:shadow-[0_1px_2px_rgba(0,0,0,0.45),0_10px_28px_-10px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.04)]"
          >
            <div>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="truncate text-lg font-bold text-[#0F2B5B] dark:text-[#F4F4F5]">
                    {key.title}
                  </h2>
                  <p className="mt-0.5 text-xs tabular-nums text-slate-500 dark:text-[#A1A1AA]">
                    Updated {formatRelativeDate(key.updatedAt)}
                  </p>
                </div>

                <span className="inline-flex shrink-0 items-center rounded-full border border-slate-200/70 bg-slate-50 px-2.5 py-1 text-xs font-semibold tabular-nums text-slate-700 dark:border-white/[0.08] dark:bg-[#111114]/90 dark:text-zinc-200">
                  {key.choiceCount === 5 ? 'A–E' : 'A–D'}
                </span>
              </div>

              {/* Stats Pills */}
              <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
                <span className="inline-flex items-center rounded-lg bg-[#EFF6FF] px-2.5 py-1 font-semibold tabular-nums text-[#0038A8] dark:bg-[#38BDF8]/15 dark:text-[#38BDF8]">
                  {key.items.length} Items
                </span>
                <span className="inline-flex items-center rounded-lg bg-emerald-50 px-2.5 py-1 font-semibold tabular-nums text-[#15803D] dark:bg-emerald-950/45 dark:text-[#10B981]">
                  {formatPoints(key.totalPoints)} pts
                </span>
              </div>

              {/* Linked Assessment Well */}
              <div className="mt-3.5 rounded-xl border border-slate-200/60 bg-slate-50/75 px-3 py-2.5 text-xs dark:border-white/[0.06] dark:bg-[#111114]/90">
                {linkedGroupSiblings.length > 0 ? (
                  <div className="flex min-w-0 items-center justify-between gap-2">
                    <span className="flex min-w-0 items-center gap-1.5 truncate font-medium text-slate-700 dark:text-zinc-200">
                      <Link2
                        className="h-3.5 w-3.5 shrink-0 text-[#15803D] dark:text-[#10B981]"
                        aria-hidden="true"
                      />
                      <span className="truncate">
                        {(linkedGroupSiblings[0].domainGroupType ?? 'ww').toUpperCase()} ·{' '}
                        {linkedGroupSiblings[0].title}
                      </span>
                    </span>
                    <span className="shrink-0 font-semibold tabular-nums text-slate-500 dark:text-[#A1A1AA]">
                      HPS {linkedGroupTotal}
                    </span>
                  </div>
                ) : linked ? (
                  <div className="flex min-w-0 items-center justify-between gap-2">
                    <span className="flex min-w-0 items-center gap-1.5 truncate font-medium text-slate-700 dark:text-zinc-200">
                      <Link2
                        className="h-3.5 w-3.5 shrink-0 text-[#15803D] dark:text-[#10B981]"
                        aria-hidden="true"
                      />
                      <span className="truncate">
                        {linkedCat ? `${linkedCat.code} · ` : ''}
                        {linked.title}
                      </span>
                    </span>
                    <span className="shrink-0 font-semibold tabular-nums text-slate-500 dark:text-[#A1A1AA]">
                      HPS {linked.totalPoints}
                    </span>
                  </div>
                ) : (
                  <span className="text-slate-500 dark:text-[#A1A1AA]">
                    Not linked to a Class Record assessment yet (you can link on Edit or during
                    Smart Scan).
                  </span>
                )}
              </div>
            </div>

            {/* Card Actions */}
            <div className="mt-4 space-y-2.5 border-t border-slate-200/60 pt-4 dark:border-white/[0.06]">
              <button
                type="button"
                disabled={downloadingKeyId !== null}
                onClick={() => onDownloadPdf(key)}
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-slate-200/80 bg-white px-3.5 text-sm font-semibold text-[#0F2B5B] transition-colors hover:border-[#0038A8]/50 hover:bg-[#EFF6FF] hover:text-[#0038A8] disabled:opacity-60 dark:border-white/[0.09] dark:bg-[#111114] dark:text-[#F4F4F5] dark:hover:border-[#38BDF8]/50 dark:hover:bg-[#38BDF8]/10 dark:hover:text-[#38BDF8]"
              >
                {isDownloading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    Generating...
                  </>
                ) : (
                  <>
                    <Download className="h-4 w-4" aria-hidden="true" />
                    Download OMR PDF
                  </>
                )}
              </button>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => onOpenInSmartScan(key)}
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#0038A8] px-3.5 text-sm font-semibold text-white transition-colors hover:bg-[#0F2B5B] dark:bg-[#009BDE] dark:hover:bg-[#0284C7]"
                >
                  <Camera className="h-4 w-4" aria-hidden="true" />
                  Open in Smart Scan
                </button>

                <button
                  type="button"
                  onClick={() => onOpenManualEntry(key)}
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[#0038A8]/30 bg-[#EFF6FF] px-3.5 text-sm font-semibold text-[#0038A8] transition-colors hover:bg-blue-100/80 dark:border-[#38BDF8]/30 dark:bg-[#38BDF8]/12 dark:text-[#38BDF8] dark:hover:bg-[#38BDF8]/20"
                >
                  <PenLine className="h-4 w-4" aria-hidden="true" />
                  Manual Entry
                </button>
              </div>

              {isConfirmingDelete ? (
                <div className="flex items-center justify-between gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs dark:border-red-500/30 dark:bg-red-950/35">
                  <span className="font-semibold text-[#CE1126] dark:text-[#F87171]">
                    Delete this answer key?
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onRequestDeleteId(null)}
                      className="min-h-[36px] rounded-lg border border-slate-200 bg-white px-2.5 font-medium text-slate-700 hover:bg-slate-50 dark:border-white/[0.09] dark:bg-[#111114] dark:text-zinc-200"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={() => onConfirmDeleteKey(key)}
                      className="min-h-[36px] rounded-lg bg-[#CE1126] px-2.5 font-semibold text-white hover:bg-red-700"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex items-center justify-end gap-1.5">
                  <button
                    type="button"
                    onClick={() => onStartEdit(key)}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-3 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:text-zinc-200 dark:hover:bg-white/[0.06]"
                  >
                    <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => onDuplicateKey(key)}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-3 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:text-zinc-200 dark:hover:bg-white/[0.06]"
                  >
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    Duplicate
                  </button>
                  <button
                    type="button"
                    onClick={() => onRequestDeleteId(key.id)}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-3 text-xs font-semibold text-[#CE1126] hover:bg-red-50 dark:text-[#F87171] dark:hover:bg-red-950/35"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Delete
                  </button>
                </div>
              )}
            </div>
          </article>
        );
      })}
    </div>
  );
}
