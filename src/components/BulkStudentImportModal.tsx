import { useMemo, useState } from 'react';
import { AlertCircle, CheckCircle2, FileSpreadsheet, Upload, Users, X } from 'lucide-react';
import { db } from '../db/database';
import { bulkAddStudents, type BulkStudentItem } from '../db/repositories';
import { useResetModalScroll } from '../lib/hooks/useAutoScrollIntoView';
import type { Gender, Student } from '../types/models';

export interface BulkStudentImportModalProps {
  isOpen: boolean;
  classId: string;
  className: string;
  sectionLabel?: string;
  siblingClasses?: Array<{ id: string; subject: string }>;
  onClose: () => void;
  onImported?: (count: number, syncedClassCount?: number) => void;
}

function isSameStudentRecord(existing: Student, candidate: BulkStudentItem): boolean {
  const existingLrn = (existing.lrn ?? '').trim();
  const candidateLrn = (candidate.lrn ?? '').trim();
  if (existingLrn && candidateLrn && existingLrn === candidateLrn) {
    return true;
  }
  return (
    existing.lastName.trim().toLowerCase() === candidate.lastName.trim().toLowerCase() &&
    existing.firstName.trim().toLowerCase() === candidate.firstName.trim().toLowerCase() &&
    existing.middleInitial.trim().toLowerCase() === (candidate.middleInitial ?? '').trim().toLowerCase()
  );
}

type ImportMode = 'mixed' | 'split';

interface ParsedStudentRow {
  rowNumber: number;
  lastName: string;
  firstName: string;
  middleInitial: string;
  gender: Gender | null;
  lrn: string;
  rawLine: string;
  error: string | null;
  warning: string | null;
}

function normalizeMiddleInitial(value: string): string {
  const cleaned = value.replace(/[^a-zA-Z]/g, '').toUpperCase();
  return cleaned.slice(0, 2);
}

function normalizeLrn(value: string): string {
  return value.replace(/[\s-]/g, '').trim();
}

function isValidLrn(lrn: string): boolean {
  return lrn === '' || /^\d{12}$/.test(lrn);
}

function parseGenderToken(token: string): Gender | null {
  const normalized = token.trim().toUpperCase();
  if (normalized === 'M' || normalized === 'MALE' || normalized === 'BOY' || normalized === 'B') {
    return 'M';
  }
  if (normalized === 'F' || normalized === 'FEMALE' || normalized === 'GIRL' || normalized === 'G') {
    return 'F';
  }
  return null;
}

function stripLeadingIndex(line: string): string {
  return line.replace(/^\s*(?:\d+[.)]\s+|[-*•]\s+)/, '').trim();
}

function splitCsvLine(line: string): string[] {
  const cells: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      cells.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

function parseNameChunk(rawName: string): {
  lastName: string;
  firstName: string;
  middleInitial: string;
} {
  const trimmed = rawName.trim();
  if (!trimmed) {
    return { lastName: '', firstName: '', middleInitial: '' };
  }

  if (trimmed.includes(',')) {
    const parts = trimmed.split(',').map((p) => p.trim()).filter(Boolean);
    const lastName = parts[0] ?? '';
    const firstPart = parts[1] ?? '';
    const thirdPart = parts[2] ?? '';

    if (thirdPart) {
      return {
        lastName,
        firstName: firstPart,
        middleInitial: normalizeMiddleInitial(thirdPart),
      };
    }

    const tokens = firstPart.split(/\s+/).filter(Boolean);
    if (tokens.length >= 2) {
      const lastToken = tokens[tokens.length - 1];
      if (/^[A-Za-z]\.?$/.test(lastToken)) {
        return {
          lastName,
          firstName: tokens.slice(0, -1).join(' '),
          middleInitial: normalizeMiddleInitial(lastToken),
        };
      }
    }

    return { lastName, firstName: firstPart, middleInitial: '' };
  }

  const tokens = trimmed.split(/\s+/).filter(Boolean);
  if (tokens.length === 1) {
    return { lastName: tokens[0], firstName: '', middleInitial: '' };
  }

  if (tokens.length >= 3) {
    if (/^[A-Za-z]\.?$/.test(tokens[1])) {
      return {
        firstName: tokens[0],
        middleInitial: normalizeMiddleInitial(tokens[1]),
        lastName: tokens.slice(2).join(' '),
      };
    }
    if (/^[A-Za-z]\.?$/.test(tokens[tokens.length - 2])) {
      return {
        firstName: tokens.slice(0, -2).join(' '),
        middleInitial: normalizeMiddleInitial(tokens[tokens.length - 2]),
        lastName: tokens[tokens.length - 1],
      };
    }
  }

  return {
    firstName: tokens[0],
    lastName: tokens.slice(1).join(' '),
    middleInitial: '',
  };
}

function isMixedHeaderRow(parts: string[]): boolean {
  const joined = parts.join(' ').toLowerCase();
  return (
    (joined.includes('last') && joined.includes('first')) ||
    (joined.includes('name') && joined.includes('gender')) ||
    (joined.includes('surname') && joined.includes('sex'))
  );
}

function parseMixedLines(text: string): ParsedStudentRow[] {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const rows: ParsedStudentRow[] = [];

  lines.forEach((rawLine, idx) => {
    const cleanedLine = stripLeadingIndex(rawLine);
    if (!cleanedLine) return;

    let parts: string[];
    if (cleanedLine.includes('|')) {
      parts = cleanedLine.split('|').map((p) => p.trim());
    } else if (cleanedLine.includes('\t')) {
      parts = cleanedLine.split('\t').map((p) => p.trim());
    } else {
      parts = splitCsvLine(cleanedLine);
    }

    if (idx === 0 && isMixedHeaderRow(parts)) {
      return;
    }

    let lastName = '';
    let firstName = '';
    let middleInitial = '';
    let gender: Gender | null = null;
    let lrn = '';

    if (cleanedLine.includes('|') || cleanedLine.includes('\t')) {
      const remaining: string[] = [];
      for (const part of parts) {
        if (!part) continue;
        const parsedGender = parseGenderToken(part);
        const maybeLrn = normalizeLrn(part);
        if (!gender && parsedGender) {
          gender = parsedGender;
        } else if (!lrn && /^\d{10,14}$/.test(maybeLrn)) {
          lrn = maybeLrn;
        } else {
          remaining.push(part);
        }
      }

      if (remaining.length === 1) {
        const parsed = parseNameChunk(remaining[0]);
        lastName = parsed.lastName;
        firstName = parsed.firstName;
        middleInitial = parsed.middleInitial;
      } else if (remaining.length === 2) {
        if (remaining[0].includes(',')) {
          const parsed = parseNameChunk(remaining[0]);
          lastName = parsed.lastName;
          firstName = parsed.firstName;
          middleInitial = parsed.middleInitial || normalizeMiddleInitial(remaining[1]);
        } else {
          lastName = remaining[0];
          firstName = remaining[1];
        }
      } else if (remaining.length >= 3) {
        lastName = remaining[0];
        firstName = remaining[1];
        middleInitial = normalizeMiddleInitial(remaining[2]);
      }
    } else {
      const working = [...parts];

      if (working.length > 0) {
        const tailLrn = normalizeLrn(working[working.length - 1]);
        if (/^\d{10,14}$/.test(tailLrn)) {
          lrn = tailLrn;
          working.pop();
        }
      }

      if (working.length > 0) {
        const tailGender = parseGenderToken(working[working.length - 1]);
        if (tailGender) {
          gender = tailGender;
          working.pop();
        }
      }

      if (!gender) {
        const genderIdx = working.findIndex((p) => parseGenderToken(p) !== null);
        if (genderIdx !== -1) {
          gender = parseGenderToken(working[genderIdx]);
          working.splice(genderIdx, 1);
        }
      }

      if (working.length === 1) {
        const parsed = parseNameChunk(working[0]);
        lastName = parsed.lastName;
        firstName = parsed.firstName;
        middleInitial = parsed.middleInitial;
      } else if (working.length === 2) {
        lastName = working[0];
        const firstTokens = working[1].split(/\s+/).filter(Boolean);
        if (
          firstTokens.length >= 2 &&
          /^[A-Za-z]\.?$/.test(firstTokens[firstTokens.length - 1])
        ) {
          firstName = firstTokens.slice(0, -1).join(' ');
          middleInitial = normalizeMiddleInitial(firstTokens[firstTokens.length - 1]);
        } else {
          firstName = working[1];
        }
      } else if (working.length >= 3) {
        lastName = working[0];
        firstName = working[1];
        middleInitial = normalizeMiddleInitial(working[2]);
      }
    }

    let error: string | null = null;
    let warning: string | null = null;

    if (!lastName || !firstName) {
      error = 'Missing Last Name or First Name';
    } else if (!gender) {
      error = 'Gender (M or F) is required';
    } else if (lrn && !isValidLrn(lrn)) {
      warning = 'LRN should be 12 digits';
    }

    rows.push({
      rowNumber: rows.length + 1,
      lastName,
      firstName,
      middleInitial,
      gender,
      lrn,
      rawLine,
      error,
      warning,
    });
  });

  return rows;
}

function parseSingleGenderList(text: string, gender: Gender, startRow: number): ParsedStudentRow[] {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const rows: ParsedStudentRow[] = [];

  lines.forEach((rawLine, idx) => {
    const cleaned = stripLeadingIndex(rawLine);
    if (!cleaned) return;

    if (idx === 0 && /^(last\s*name|name|student)/i.test(cleaned)) {
      return;
    }

    let nameText = cleaned;
    let lrn = '';

    if (cleaned.includes('|')) {
      const pipeParts = cleaned.split('|').map((p) => p.trim()).filter(Boolean);
      const maybeLrn = normalizeLrn(pipeParts[pipeParts.length - 1] ?? '');
      if (/^\d{10,14}$/.test(maybeLrn)) {
        lrn = maybeLrn;
        nameText = pipeParts.slice(0, -1).join(' ');
      }
    } else if (cleaned.includes('\t')) {
      const tabParts = cleaned.split('\t').map((p) => p.trim()).filter(Boolean);
      const maybeLrn = normalizeLrn(tabParts[tabParts.length - 1] ?? '');
      if (/^\d{10,14}$/.test(maybeLrn)) {
        lrn = maybeLrn;
        tabParts.pop();
      }
      nameText = tabParts.length >= 2 && !tabParts[0].includes(',')
        ? `${tabParts[0]}, ${tabParts.slice(1).join(' ')}`
        : tabParts.join(' ');
    } else {
      const tokens = cleaned.split(/\s+/);
      const lastToken = normalizeLrn(tokens[tokens.length - 1] ?? '');
      if (/^\d{10,14}$/.test(lastToken) && tokens.length >= 3) {
        lrn = lastToken;
        nameText = tokens.slice(0, -1).join(' ').replace(/,\s*$/, '');
      }
    }

    const parsed = parseNameChunk(nameText);
    let error: string | null = null;
    let warning: string | null = null;

    if (!parsed.lastName || !parsed.firstName) {
      error = 'Need both Last Name and First Name';
    } else if (lrn && !isValidLrn(lrn)) {
      warning = 'LRN should be 12 digits';
    }

    rows.push({
      rowNumber: startRow + rows.length,
      lastName: parsed.lastName,
      firstName: parsed.firstName,
      middleInitial: parsed.middleInitial,
      gender,
      lrn,
      rawLine,
      error,
      warning,
    });
  });

  return rows;
}

const SAMPLE_MIXED = `Dela Cruz, Juan, A. | M | 109283746501
Santos, Maria, B. | F | 109283746502
Reyes, Carlos, D., M, 109283746503
Mendoza, Ana, L., F`;

const SAMPLE_MALE = `Dela Cruz, Juan A.
Carlos Reyes
Bautista, Miguel, R.`;

const SAMPLE_FEMALE = `Santos, Maria B.
Ana Mendoza
Villanueva, Sofia, C.`;

export function BulkStudentImportModal({
  isOpen,
  classId,
  className,
  sectionLabel,
  siblingClasses = [],
  onClose,
  onImported,
}: BulkStudentImportModalProps) {
  const [mode, setMode] = useState<ImportMode>('mixed');
  const [mixedText, setMixedText] = useState('');
  const [maleText, setMaleText] = useState('');
  const [femaleText, setFemaleText] = useState('');
  const [alsoAddToAllSubjects, setAlsoAddToAllSubjects] = useState(true);
  const [isImporting, setIsImporting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const bodyScrollRef = useResetModalScroll<HTMLDivElement>(isOpen, classId);

  const parsedRows = useMemo<ParsedStudentRow[]>(() => {
    if (mode === 'mixed') {
      return parseMixedLines(mixedText);
    }
    const maleRows = parseSingleGenderList(maleText, 'M', 1);
    const femaleRows = parseSingleGenderList(femaleText, 'F', maleRows.length + 1);
    return [...maleRows, ...femaleRows];
  }, [mode, mixedText, maleText, femaleText]);

  const validRows = useMemo(
    () => parsedRows.filter((row) => !row.error && row.gender !== null),
    [parsedRows],
  );

  const errorCount = parsedRows.length - validRows.length;
  const maleCount = validRows.filter((r) => r.gender === 'M').length;
  const femaleCount = validRows.filter((r) => r.gender === 'F').length;

  if (!isOpen) {
    return null;
  }

  const handleLoadSample = () => {
    setSubmitError(null);
    if (mode === 'mixed') {
      setMixedText(SAMPLE_MIXED);
    } else {
      setMaleText(SAMPLE_MALE);
      setFemaleText(SAMPLE_FEMALE);
    }
  };

  const handleImport = async () => {
    if (validRows.length === 0 || isImporting) return;

    setIsImporting(true);
    setSubmitError(null);

    try {
      const items: BulkStudentItem[] = validRows.map((row) => ({
        lastName: row.lastName.trim(),
        firstName: row.firstName.trim(),
        middleInitial: row.middleInitial.trim(),
        gender: row.gender as Gender,
        lrn: isValidLrn(row.lrn) ? row.lrn : '',
      }));

      const created = await bulkAddStudents(classId, items);

      let syncedClassCount = 1;
      if (alsoAddToAllSubjects && siblingClasses.length > 0) {
        for (const sib of siblingClasses) {
          const existingInSib = await db.students
            .where('classId')
            .equals(sib.id)
            .filter((s) => s.deletedAt === null)
            .toArray();
          const missingItems = items.filter(
            (candidate) => !existingInSib.some((existing) => isSameStudentRecord(existing, candidate)),
          );
          if (missingItems.length > 0) {
            await bulkAddStudents(sib.id, missingItems);
          }
          syncedClassCount += 1;
        }
      }

      setMixedText('');
      setMaleText('');
      setFemaleText('');
      onImported?.(created.length, syncedClassCount);
      onClose();
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Failed to import students.');
    } finally {
      setIsImporting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-3 backdrop-blur-xs sm:p-4 dark:bg-black/70"
      role="dialog"
      aria-modal="true"
      aria-labelledby="bulk-import-title"
    >
      <div className="flex max-h-[90dvh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-200/65 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04),0_6px_20px_-6px_rgba(15,23,42,0.05)] dark:border-white/[0.07] dark:bg-[#18181B]/95 dark:shadow-[0_1px_2px_rgba(0,0,0,0.45),0_10px_28px_-10px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.04)]">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-200/60 bg-[#F8FAFC] px-5 py-4 sm:px-6 dark:border-white/[0.06] dark:bg-white/[0.03]">
          <div className="flex items-center gap-3">
            <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EFF6FF] text-[#0038A8] dark:bg-[#38BDF8]/15 dark:text-[#38BDF8]">
              <FileSpreadsheet className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h2 id="bulk-import-title" className="text-lg font-bold text-[#0F2B5B] dark:text-[#F4F4F5]">
                Bulk Paste / CSV Student Import
              </h2>
              <p className="text-xs text-slate-600 sm:text-sm dark:text-[#A1A1AA]">
                Adding learners to{' '}
                <span className="font-semibold text-slate-800 dark:text-[#F4F4F5]">{className}</span>
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close bulk import modal"
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200/75 bg-white text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#0038A8] dark:border-white/[0.08] dark:bg-white/[0.04] dark:text-[#A1A1AA] dark:hover:bg-white/[0.08] dark:hover:text-[#F4F4F5] dark:focus:ring-[#38BDF8]/40"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div ref={bodyScrollRef} className="flex-1 overflow-y-auto overscroll-y-contain p-4 sm:p-6">
          {/* Mode Switcher */}
          <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="inline-flex rounded-xl border border-slate-200/60 bg-[#F8FAFC] p-1 dark:border-white/[0.06] dark:bg-[#111114]/90">
              <button
                type="button"
                onClick={() => setMode('mixed')}
                className={`min-h-[40px] rounded-lg px-3.5 py-1.5 text-sm font-semibold transition-colors ${
                  mode === 'mixed'
                    ? 'bg-[#0038A8] text-white shadow-xs dark:bg-[#009BDE]'
                    : 'text-slate-600 hover:text-slate-900 dark:text-[#A1A1AA] dark:hover:text-[#F4F4F5]'
                }`}
              >
                Mixed List / CSV
              </button>
              <button
                type="button"
                onClick={() => setMode('split')}
                className={`min-h-[40px] rounded-lg px-3.5 py-1.5 text-sm font-semibold transition-colors ${
                  mode === 'split'
                    ? 'bg-[#0038A8] text-white shadow-xs dark:bg-[#009BDE]'
                    : 'text-slate-600 hover:text-slate-900 dark:text-[#A1A1AA] dark:hover:text-[#F4F4F5]'
                }`}
              >
                Separate Male &amp; Female Lists
              </button>
            </div>

            <button
              type="button"
              onClick={handleLoadSample}
              className="inline-flex min-h-[36px] items-center gap-1.5 self-start rounded-lg border border-blue-200/80 bg-[#EFF6FF] px-3 py-1.5 text-xs font-semibold text-[#0038A8] transition-colors hover:bg-blue-100 sm:self-auto dark:border-[#38BDF8]/30 dark:bg-[#38BDF8]/10 dark:text-[#38BDF8] dark:hover:bg-[#38BDF8]/20"
            >
              Load Sample Format
            </button>
          </div>

          {/* Input Areas */}
          {mode === 'mixed' ? (
            <div>
              <label
                htmlFor="mixed-import-input"
                className="mb-1.5 block text-sm font-semibold text-slate-800 dark:text-[#F4F4F5]"
              >
                Paste one student per line (pipe{' '}
                <code className="rounded bg-slate-100 px-1 dark:bg-white/[0.06] dark:text-zinc-200">|</code>,
                tab, or CSV)
              </label>
              <p className="mb-2 text-xs text-slate-500 dark:text-[#A1A1AA]">
                Supported formats:{' '}
                <code className="rounded bg-slate-100 px-1.5 py-0.5 text-slate-700 dark:bg-white/[0.06] dark:text-zinc-300">
                  Dela Cruz, Juan, A. | M | 123456789012
                </code>{' '}
                or{' '}
                <code className="rounded bg-slate-100 px-1.5 py-0.5 text-slate-700 dark:bg-white/[0.06] dark:text-zinc-300">
                  Dela Cruz, Juan, A., M, 123456789012
                </code>
              </p>
              <textarea
                id="mixed-import-input"
                rows={6}
                value={mixedText}
                onChange={(e) => setMixedText(e.target.value)}
                placeholder={`Dela Cruz, Juan, A. | M | 109283746501\nSantos, Maria, B. | F | 109283746502\nReyes, Carlos, D., M`}
                className="w-full rounded-xl border border-slate-200/80 bg-white p-3 font-mono text-sm text-slate-800 placeholder:text-slate-400 focus:border-[#0038A8] focus:outline-none focus:ring-2 focus:ring-[#0038A8]/20 dark:border-white/[0.09] dark:bg-[#111114] dark:text-[#F4F4F5] dark:placeholder:text-zinc-500 dark:focus:border-[#38BDF8]/60 dark:focus:ring-[#38BDF8]/20"
              />
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <label
                  htmlFor="male-import-input"
                  className="mb-1.5 flex items-center gap-2 text-sm font-semibold text-[#0F2B5B] dark:text-[#F4F4F5]"
                >
                  <span className="inline-flex h-5 w-5 items-center justify-center rounded bg-blue-100 text-xs font-bold text-[#0038A8] dark:bg-[#38BDF8]/15 dark:text-[#38BDF8]">
                    M
                  </span>
                  Male Students
                </label>
                <p className="mb-2 text-xs text-slate-500 dark:text-[#A1A1AA]">
                  Accepts{' '}
                  <code className="rounded bg-slate-100 px-1 dark:bg-white/[0.06] dark:text-zinc-300">
                    Last Name, First Name
                  </code>{' '}
                  or{' '}
                  <code className="rounded bg-slate-100 px-1 dark:bg-white/[0.06] dark:text-zinc-300">
                    First Name Last Name
                  </code>
                </p>
                <textarea
                  id="male-import-input"
                  rows={6}
                  value={maleText}
                  onChange={(e) => setMaleText(e.target.value)}
                  placeholder={`Dela Cruz, Juan A.\nCarlos Reyes\nBautista, Miguel, R.`}
                  className="w-full rounded-xl border border-slate-200/80 bg-white p-3 font-mono text-sm text-slate-800 placeholder:text-slate-400 focus:border-[#0038A8] focus:outline-none focus:ring-2 focus:ring-[#0038A8]/20 dark:border-white/[0.09] dark:bg-[#111114] dark:text-[#F4F4F5] dark:placeholder:text-zinc-500 dark:focus:border-[#38BDF8]/60 dark:focus:ring-[#38BDF8]/20"
                />
              </div>

              <div>
                <label
                  htmlFor="female-import-input"
                  className="mb-1.5 flex items-center gap-2 text-sm font-semibold text-[#0F2B5B] dark:text-[#F4F4F5]"
                >
                  <span className="inline-flex h-5 w-5 items-center justify-center rounded bg-amber-100 text-xs font-bold text-amber-800 dark:bg-amber-500/15 dark:text-[#F59E0B]">
                    F
                  </span>
                  Female Students
                </label>
                <p className="mb-2 text-xs text-slate-500 dark:text-[#A1A1AA]">
                  Accepts{' '}
                  <code className="rounded bg-slate-100 px-1 dark:bg-white/[0.06] dark:text-zinc-300">
                    Last Name, First Name
                  </code>{' '}
                  or{' '}
                  <code className="rounded bg-slate-100 px-1 dark:bg-white/[0.06] dark:text-zinc-300">
                    First Name Last Name
                  </code>
                </p>
                <textarea
                  id="female-import-input"
                  rows={6}
                  value={femaleText}
                  onChange={(e) => setFemaleText(e.target.value)}
                  placeholder={`Santos, Maria B.\nAna Mendoza\nVillanueva, Sofia, C.`}
                  className="w-full rounded-xl border border-slate-200/80 bg-white p-3 font-mono text-sm text-slate-800 placeholder:text-slate-400 focus:border-[#0038A8] focus:outline-none focus:ring-2 focus:ring-[#0038A8]/20 dark:border-white/[0.09] dark:bg-[#111114] dark:text-[#F4F4F5] dark:placeholder:text-zinc-500 dark:focus:border-[#38BDF8]/60 dark:focus:ring-[#38BDF8]/20"
                />
              </div>
            </div>
          )}

          {/* Preview Summary */}
          <div className="mt-5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200/60 bg-[#F8FAFC] px-4 py-3 dark:border-white/[0.06] dark:bg-[#111114]/90">
            <div className="flex flex-wrap items-center gap-3 text-xs sm:text-sm">
              <span className="inline-flex items-center gap-1.5 font-semibold text-slate-800 dark:text-[#F4F4F5]">
                <Users className="h-4 w-4 text-[#0038A8] dark:text-[#38BDF8]" aria-hidden="true" />
                Preview: <span className="tabular-nums">{parsedRows.length}</span> lines
              </span>
              <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-[#15803D] ring-1 ring-emerald-200 tabular-nums dark:bg-emerald-500/15 dark:text-[#10B981] dark:ring-emerald-500/25">
                {validRows.length} Ready
              </span>
              <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-[#0038A8] ring-1 ring-blue-200 tabular-nums dark:bg-[#38BDF8]/15 dark:text-[#38BDF8] dark:ring-[#38BDF8]/25">
                {maleCount} Male
              </span>
              <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-800 ring-1 ring-amber-200 tabular-nums dark:bg-amber-500/15 dark:text-[#F59E0B] dark:ring-amber-500/25">
                {femaleCount} Female
              </span>
              {errorCount > 0 && (
                <span className="rounded-full bg-[#FEF2F2] px-2.5 py-0.5 text-xs font-semibold text-[#CE1126] ring-1 ring-red-200 tabular-nums dark:bg-red-500/15 dark:text-[#F87171] dark:ring-red-500/25">
                  {errorCount} Needs Fix (skipped)
                </span>
              )}
            </div>
          </div>

          {/* Preview Table */}
          {parsedRows.length > 0 && (
            <div className="mt-3 overflow-x-auto rounded-xl border border-slate-200/60 dark:border-white/[0.06]">
              <table className="min-w-full divide-y divide-slate-200/60 text-left text-sm dark:divide-white/[0.05]">
                <thead className="bg-[#F8FAFC] text-xs font-semibold uppercase tracking-wide text-slate-600 dark:bg-white/[0.03] dark:text-[#A1A1AA]">
                  <tr>
                    <th className="px-3 py-2.5">#</th>
                    <th className="px-3 py-2.5">Last Name</th>
                    <th className="px-3 py-2.5">First Name</th>
                    <th className="px-3 py-2.5">M.I.</th>
                    <th className="px-3 py-2.5">Gender</th>
                    <th className="px-3 py-2.5">LRN (12-digit)</th>
                    <th className="px-3 py-2.5">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/60 bg-white dark:divide-white/[0.05] dark:bg-[#18181B]/95">
                  {parsedRows.map((row) => (
                    <tr
                      key={`${row.rowNumber}-${row.rawLine}`}
                      className={
                        row.error
                          ? 'bg-[#FEF2F2]/60 dark:bg-red-500/10'
                          : 'hover:bg-slate-50 dark:hover:bg-white/[0.03]'
                      }
                    >
                      <td className="px-3 py-2 text-xs text-slate-500 tabular-nums dark:text-[#A1A1AA]">
                        {row.rowNumber}
                      </td>
                      <td className="px-3 py-2 font-medium text-slate-900 dark:text-[#F4F4F5]">
                        {row.lastName || <span className="text-slate-400 dark:text-zinc-600">—</span>}
                      </td>
                      <td className="px-3 py-2 text-slate-800 dark:text-zinc-200">
                        {row.firstName || <span className="text-slate-400 dark:text-zinc-600">—</span>}
                      </td>
                      <td className="px-3 py-2 text-slate-600 dark:text-[#A1A1AA]">
                        {row.middleInitial || <span className="text-slate-400 dark:text-zinc-600">—</span>}
                      </td>
                      <td className="px-3 py-2">
                        {row.gender ? (
                          <span
                            className={`inline-flex rounded-md px-2 py-0.5 text-xs font-bold ${
                              row.gender === 'M'
                                ? 'bg-blue-50 text-[#0038A8] dark:bg-[#38BDF8]/15 dark:text-[#38BDF8]'
                                : 'bg-amber-50 text-amber-800 dark:bg-amber-500/15 dark:text-[#F59E0B]'
                            }`}
                          >
                            {row.gender}
                          </span>
                        ) : (
                          <span className="text-xs font-semibold text-[#CE1126] dark:text-[#F87171]">
                            Missing
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2 font-mono text-xs text-slate-700 tabular-nums dark:text-zinc-300">
                        {row.lrn ? (
                          <span
                            className={
                              isValidLrn(row.lrn)
                                ? 'text-slate-700 dark:text-zinc-300'
                                : 'text-amber-700 dark:text-[#F59E0B]'
                            }
                          >
                            {row.lrn}
                          </span>
                        ) : (
                          <span className="text-slate-400 dark:text-zinc-600">—</span>
                        )}
                      </td>
                      <td className="px-3 py-2 text-xs">
                        {row.error ? (
                          <span className="inline-flex items-center gap-1 font-semibold text-[#CE1126] dark:text-[#F87171]">
                            <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                            {row.error}
                          </span>
                        ) : row.warning ? (
                          <span className="inline-flex items-center gap-1 font-medium text-amber-700 dark:text-[#F59E0B]">
                            <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                            {row.warning}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 font-medium text-[#15803D] dark:text-[#10B981]">
                            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                            Valid
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {submitError && (
            <div className="mt-4 rounded-xl border border-red-200 bg-[#FEF2F2] px-4 py-3 text-sm text-[#CE1126] dark:border-red-500/25 dark:bg-red-500/10 dark:text-[#F87171]">
              {submitError}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="space-y-3 border-t border-slate-200/60 bg-[#F8FAFC] px-5 py-4 sm:px-6 dark:border-white/[0.06] dark:bg-white/[0.03]">
          {siblingClasses.length > 0 && (
            <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-blue-200/80 bg-[#EFF6FF] px-3 py-2 text-xs font-medium text-[#0F2B5B] dark:border-[#38BDF8]/25 dark:bg-[#38BDF8]/10 dark:text-[#38BDF8]">
              <input
                type="checkbox"
                checked={alsoAddToAllSubjects}
                onChange={(e) => setAlsoAddToAllSubjects(e.target.checked)}
                className="h-4 w-4 rounded border-blue-300 text-[#0038A8] focus:ring-[#0038A8]"
              />
              <span>
                Also add these students to{' '}
                <strong>
                  {siblingClasses.length} other{' '}
                  {siblingClasses.length === 1 ? 'subject' : 'subjects'}
                </strong>
                {sectionLabel ? ` in ${sectionLabel}` : ''} (duplicates skipped automatically)
              </span>
            </label>
          )}
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs text-slate-500 dark:text-[#A1A1AA]">
              Imported students will be automatically sorted alphabetically (Male, then Female).
            </p>
            <div className="flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] rounded-xl border border-slate-200/75 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-100 dark:border-white/[0.08] dark:bg-white/[0.04] dark:text-zinc-200 dark:hover:bg-white/[0.08]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={validRows.length === 0 || isImporting}
                onClick={handleImport}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#0038A8] px-5 py-2 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-[#0F2B5B] disabled:cursor-not-allowed disabled:opacity-50 dark:bg-[#009BDE] dark:hover:bg-[#0284C7]"
              >
                <Upload className="h-4 w-4" aria-hidden="true" />
                {isImporting
                  ? 'Importing...'
                  : `Import ${validRows.length > 0 ? validRows.length : ''} Students`.trim()}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default BulkStudentImportModal;
