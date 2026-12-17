import { INVALID_OMR_ANSWER } from '../../lib/omr';
import type {
  AnswerKeyItem,
  Quarter,
  ScanItemStatus,
  ScanQueueItem,
  ScannedAnswerDetail,
  Student,
} from '../../types/models';

export type SmartScanTab = 'capture' | 'vision' | 'manual' | 'review';

export interface ToastMessage {
  id: number;
  tone: 'success' | 'warning' | 'error';
  text: string;
}

export interface VisionPhotoItem {
  name: string;
  dataUrl: string;
  maskPercent: number;
}

export const QUARTERS: Quarter[] = [1, 2, 3];

export const CARD_SURFACE_CLASS =
  'rounded-2xl border border-slate-200/65 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04),0_6px_20px_-6px_rgba(15,23,42,0.05)] dark:border-white/[0.07] dark:bg-[#18181B]/95 dark:shadow-[0_1px_2px_rgba(0,0,0,0.45),0_10px_28px_-10px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.04)]';

export const INNER_WELL_CLASS =
  'rounded-xl border border-slate-200/60 bg-slate-50/75 dark:border-white/[0.06] dark:bg-[#111114]/90';

export const INPUT_CLASS =
  'min-h-[44px] w-full min-w-0 max-w-full rounded-xl border border-slate-300/80 bg-white px-3.5 py-2 text-sm text-slate-900 transition-colors focus:border-[#0038A8] focus:outline-none focus:ring-2 focus:ring-[#0038A8]/20 dark:border-white/[0.09] dark:bg-[#111114] dark:text-[#F4F4F5] dark:placeholder:text-zinc-500 dark:focus:border-[#38BDF8]/60 dark:focus:ring-[#38BDF8]/20';

export function scrollToElement(el: HTMLElement | null) {
  if (!el) return;
  requestAnimationFrame(() => {
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  });
}

export function sortStudentsAlphabetically(list: Student[]): Student[] {
  return [...list].sort((a, b) => {
    const lastCmp = a.lastName.localeCompare(b.lastName, undefined, {
      sensitivity: 'base',
    });
    if (lastCmp !== 0) return lastCmp;
    return a.firstName.localeCompare(b.firstName, undefined, {
      sensitivity: 'base',
    });
  });
}

export function formatStudentLabel(student: Student): string {
  const mi = student.middleInitial.trim()
    ? ` ${student.middleInitial.trim().replace(/\.$/, '')}.`
    : '';
  const num = String(student.studentNumber).padStart(2, '0');
  return `${student.lastName}, ${student.firstName}${mi} (#${num})`;
}

export function getTodayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

export function getStatusBadgeMeta(status: ScanItemStatus): {
  label: string;
  className: string;
} {
  switch (status) {
    case 'synced':
      return {
        label: 'Synced',
        className:
          'bg-[#EFF6FF] text-[#0038A8] border border-blue-200/70 dark:bg-[#38BDF8]/15 dark:text-[#38BDF8] dark:border-[#38BDF8]/25',
      };
    case 'graded':
      return {
        label: 'Ready',
        className:
          'bg-emerald-50 text-[#15803D] border border-emerald-200/70 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/25',
      };
    case 'needs_review':
      return {
        label: 'Needs Review',
        className:
          'bg-amber-50 text-[#D97706] border border-amber-200/80 dark:bg-amber-500/15 dark:text-[#F59E0B] dark:border-amber-500/25',
      };
    default:
      return {
        label: 'Pending',
        className:
          'bg-slate-100 text-slate-700 border border-slate-200/70 dark:bg-white/[0.06] dark:text-zinc-300 dark:border-white/[0.08]',
      };
  }
}

export function formatQuestionTypeLabel(type: AnswerKeyItem['type']): string {
  switch (type) {
    case 'mcq4':
      return 'MCQ (A-D)';
    case 'mcq5':
      return 'MCQ (A-E)';
    case 'tf':
      return 'True / False';
    case 'short':
      return 'Short Answer';
  }
}

export function isUnresolvedMarkError(detail: ScannedAnswerDetail): boolean {
  return (
    detail.flagged &&
    (detail.flagReason === 'multi_shaded' || detail.flagReason === 'crossed_out')
  );
}

export function hasUnresolvedMarkErrors(item: ScanQueueItem): boolean {
  return item.answers.some(isUnresolvedMarkError);
}

export function describeDetectedMark(
  detail: ScannedAnswerDetail,
  itemType: AnswerKeyItem['type'],
): string {
  if (itemType === 'short') {
    return detail.selectedAnswer ? `Entered: ${detail.selectedAnswer}` : 'Write-in review';
  }
  if (detail.flagReason === 'multi_shaded' || detail.detectedAnswer === 'MULTI') {
    const letters = detail.shadedAnswers ?? [];
    return letters.length > 0
      ? `${letters.length} shaded (${letters.join(', ')})`
      : 'Multiple bubbles shaded';
  }
  if (detail.flagReason === 'crossed_out' || detail.detectedAnswer === 'CROSSED_OUT') {
    const crossed = detail.crossedOutAnswers?.join(', ') || 'mark';
    return detail.suggestedAnswer
      ? `Crossed out ${crossed} → ${detail.suggestedAnswer}?`
      : `Crossed out ${crossed} (no clean mark)`;
  }
  if (detail.selectedAnswer === INVALID_OMR_ANSWER && !detail.flagged) {
    return 'Marked Invalid (0 pts)';
  }
  if (detail.detectedAnswer === null) {
    return 'Blank (no mark)';
  }
  const pct = Math.round(detail.confidence * 100);
  if (detail.flagged) {
    return `Faint (${detail.detectedAnswer} · ${pct}%)`;
  }
  return `${detail.detectedAnswer} · ${pct}%`;
}
