import type {
  AnswerKeyItem,
  GmrcDomainGroupType,
  Quarter,
  QuestionType,
} from '../../types/models';

export const QUARTERS: Quarter[] = [1, 2, 3];
export const ITEM_COUNT_PRESETS = [10, 20, 25, 30, 50] as const;
export const MAX_ITEMS = 60;

export const QUESTION_TYPE_LABELS: Record<QuestionType, string> = {
  mcq4: 'MCQ (A–D)',
  mcq5: 'MCQ (A–E)',
  tf: 'True / False',
  short: 'Short Answer',
};

export interface ParsedBulkEntry {
  number?: number;
  type: QuestionType;
  correctAnswer: string;
}

export interface EditorDraft {
  id: string | null;
  title: string;
  assessmentId: string | null;
  domainGroupId: string | null;
  gmrcGroupType: GmrcDomainGroupType;
  choiceCount: 4 | 5;
  items: AnswerKeyItem[];
}

export interface GroupedAssessmentOption {
  value: string;
  label: string;
  domainGroupId: string | null;
  assessmentId: string;
  groupType: GmrcDomainGroupType | null;
  totalPoints: number;
}

export interface AnswerKeysFeedback {
  type: 'success' | 'error';
  message: string;
}

export interface EditorStats {
  mcqCount: number;
  tfCount: number;
  shortCount: number;
  answeredCount: number;
  melcCount: number;
}

export function scrollToElement(el: HTMLElement | null) {
  if (!el) return;
  requestAnimationFrame(() => {
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  });
}

export function getTodayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

export function createDefaultItems(count: number, choiceCount: 4 | 5): AnswerKeyItem[] {
  const defaultType: QuestionType = choiceCount === 5 ? 'mcq5' : 'mcq4';
  return Array.from({ length: count }, (_, idx) => ({
    number: idx + 1,
    type: defaultType,
    correctAnswer: '',
    points: 1,
    competencyCode: '',
  }));
}

export function renumberItems(items: AnswerKeyItem[]): AnswerKeyItem[] {
  return items.map((item, idx) => ({
    ...item,
    number: idx + 1,
  }));
}

export function computeTotalPoints(items: AnswerKeyItem[]): number {
  const raw = items.reduce((sum, item) => sum + (Number(item.points) || 0), 0);
  return Math.round(raw * 100) / 100;
}

export function formatPoints(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(2).replace(/\.?0+$/, '');
}

export function formatRelativeDate(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return '';
  return parsed.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

/**
 * Parses bulk-pasted answers such as:
 * - "ABCDABCD..."
 * - "A B C D T F"
 * - "1. A 2. B 3. T 4. F 5. E"
 * - "1) A, 2) B, 3: True"
 */
export function parseBulkAnswerString(
  raw: string,
  defaultChoiceCount: 4 | 5,
): ParsedBulkEntry[] {
  const trimmed = raw.trim();
  if (!trimmed) return [];

  const defaultMcqType: QuestionType = defaultChoiceCount === 5 ? 'mcq5' : 'mcq4';

  const classifyToken = (token: string): { type: QuestionType; correctAnswer: string } => {
    const clean = token.trim().replace(/^['"]|['"]$/g, '');
    const upper = clean.toUpperCase();
    if (upper === 'TRUE' || upper === 'T') {
      return { type: 'tf', correctAnswer: 'T' };
    }
    if (upper === 'FALSE' || upper === 'F') {
      return { type: 'tf', correctAnswer: 'F' };
    }
    if (upper === 'E') {
      return { type: 'mcq5', correctAnswer: 'E' };
    }
    if (upper === 'A' || upper === 'B' || upper === 'C' || upper === 'D') {
      return { type: defaultMcqType, correctAnswer: upper };
    }
    return { type: 'short', correctAnswer: clean };
  };

  // Case 1: Numbered patterns like "1. A", "2) B", "3: T", "4 - D"
  const numberedRegex = /(?:^|[\s,;])(\d{1,2})\s*[.):\-]\s*([^\s,;]+)/g;
  const numberedMatches: ParsedBulkEntry[] = [];
  let match: RegExpExecArray | null;
  while ((match = numberedRegex.exec(trimmed)) !== null) {
    const num = Number(match[1]);
    const token = match[2];
    if (num >= 1 && num <= MAX_ITEMS && token) {
      const classified = classifyToken(token);
      numberedMatches.push({ number: num, ...classified });
    }
  }
  if (numberedMatches.length > 0) {
    return numberedMatches;
  }

  // Case 2: Pure contiguous letter string like "ABCDABCD" or "ABCD TF" (with optional spaces)
  const noSpaces = trimmed.replace(/[\s,;]+/g, '').toUpperCase();
  if (/^[A-ETF]+$/.test(noSpaces) && noSpaces.length > 1) {
    // Check if there are multi-letter words like TRUE / FALSE separated by delimiters
    const rawTokens = trimmed.split(/[\s,;]+/).filter(Boolean);
    const hasWordTokens = rawTokens.some((t) => /^(true|false)$/i.test(t));
    if (hasWordTokens) {
      return rawTokens.slice(0, MAX_ITEMS).map((t) => classifyToken(t));
    }
    return noSpaces
      .slice(0, MAX_ITEMS)
      .split('')
      .map((ch) => classifyToken(ch));
  }

  // Case 3: Delimited tokens separated by newlines, commas, semicolons, or whitespace
  const delimiter = /[\n,;]/.test(trimmed) ? /[\n,;]+/ : /\s+/;
  const tokens = trimmed
    .split(delimiter)
    .map((t) => t.trim().replace(/^\d{1,2}\s*[.):\-]\s*/, ''))
    .filter(Boolean)
    .slice(0, MAX_ITEMS);

  return tokens.map((t) => classifyToken(t));
}
