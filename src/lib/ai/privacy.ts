import type { Quarter, Student } from '../../types/models';
import type { CompetencyMasteryRow, StudentInsightRow } from '../insights';

export class AiPrivacyError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AiPrivacyError';
  }
}

export interface AnonymizedCategoryScore {
  code: string;
  name: string;
  percentageScore: number | null;
}

export interface AnonymizedStudentMetrics {
  learnerAlias: string;
  quarter: Quarter;
  gradeLevel: number;
  subject: string;
  transmutedGrade: number | null;
  initialGrade: number | null;
  passingGrade: number;
  riskLevel: StudentInsightRow['riskLevel'];
  missingTaskCount: number;
  categoryScores: AnonymizedCategoryScore[];
  weakestCategoryName: string | null;
  strongestCategoryName: string | null;
  previousQuarterDelta: number | null;
  needsRemediationCompetencies: string[];
}

export interface BuildAnonymizedMetricsInput {
  row: StudentInsightRow;
  gradeLevel: number;
  subject: string;
  quarter: Quarter;
  passingGrade: number;
  competencyMasteryRows?: CompetencyMasteryRow[];
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function roundToOneDecimal(value: number): number {
  return Math.round(value * 10) / 10;
}

/**
 * Strips DepEd 12-digit LRNs, LRN labels, Philippine phone numbers, email addresses,
 * and explicit known student identifiers from text before sending externally.
 */
export function stripPiiFromText(text: string, knownIdentifiers: string[] = []): string {
  if (!text) return '';

  let sanitized = text
    // Email addresses
    .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, '[REDACTED_EMAIL]')
    // LRN with label
    .replace(/\bLRN\s*[:#-]?\s*\d{6,14}\b/gi, '[REDACTED_LRN]')
    // 12-digit standalone DepEd LRNs
    .replace(/\b\d{12}\b/g, '[REDACTED_LRN]')
    // Philippine mobile numbers (+639XXXXXXXXX or 09XXXXXXXXX)
    .replace(/(?:\+63|0)9\d{9}\b/g, '[REDACTED_PHONE]');

  const cleanedIdentifiers = knownIdentifiers
    .map((id) => id.trim())
    .filter((id) => id.length >= 2)
    .sort((a, b) => b.length - a.length);

  for (const identifier of cleanedIdentifiers) {
    const escaped = escapeRegExp(identifier);
    const pattern = new RegExp(`(?<![A-Za-z0-9])${escaped}(?![A-Za-z0-9])`, 'gi');
    sanitized = sanitized.replace(pattern, 'the learner');
  }

  return sanitized;
}

/**
 * Builds a strictly anonymized learner metrics object for external AI drafting.
 * Never includes firstName, lastName, middleInitial, LRN, or free-text teacher notes.
 */
export function buildAnonymizedStudentMetrics({
  row,
  gradeLevel,
  subject,
  quarter,
  passingGrade,
  competencyMasteryRows = [],
}: BuildAnonymizedMetricsInput): AnonymizedStudentMetrics {
  const { student, quarterGrade } = row;
  const paddedNumber = String(student.studentNumber || 0).padStart(2, '0');
  const knownIdentifiers = [student.firstName, student.lastName, student.lrn];

  const categoryScores: AnonymizedCategoryScore[] = Object.values(
    quarterGrade.categories ?? {},
  ).map((cat) => ({
    code: stripPiiFromText(cat.code, knownIdentifiers),
    name: stripPiiFromText(cat.name, knownIdentifiers),
    percentageScore: cat.hps > 0 && cat.gradedCount > 0 ? roundToOneDecimal(cat.ps) : null,
  }));

  const needsRemediationCompetencies = competencyMasteryRows
    .filter((comp) => comp.band === 'needs_remediation')
    .slice(0, 4)
    .map((comp) =>
      stripPiiFromText(`${comp.code}: ${comp.title}`, knownIdentifiers).slice(0, 140),
    );

  return {
    learnerAlias: `Learner #${paddedNumber}`,
    quarter,
    gradeLevel,
    subject: stripPiiFromText(subject.trim() || 'General Subject', knownIdentifiers),
    transmutedGrade: quarterGrade.transmutedGrade,
    initialGrade: quarterGrade.hasAnyScores
      ? roundToOneDecimal(quarterGrade.initialGrade)
      : null,
    passingGrade,
    riskLevel: row.riskLevel,
    missingTaskCount: row.missingAssessments.length,
    categoryScores,
    weakestCategoryName: row.weakestCategory
      ? stripPiiFromText(row.weakestCategory.name, knownIdentifiers)
      : null,
    strongestCategoryName: row.strongestCategory
      ? stripPiiFromText(row.strongestCategory.name, knownIdentifiers)
      : null,
    previousQuarterDelta:
      row.previousQuarterDelta !== null ? roundToOneDecimal(row.previousQuarterDelta) : null,
    needsRemediationCompetencies,
  };
}

/**
 * Runtime privacy assertion invoked immediately prior to network transmission.
 * Throws `AiPrivacyError` if a student's LRN or name appears in the outbound payload.
 */
export function assertPayloadContainsNoPii(
  serializedPayload: string,
  student: Pick<Student, 'firstName' | 'lastName' | 'lrn'>,
): void {
  const lrn = student.lrn.trim();
  if (lrn.length >= 6 && serializedPayload.includes(lrn)) {
    throw new AiPrivacyError('Blocked AI request: learner LRN detected in outbound payload.');
  }

  for (const rawName of [student.firstName, student.lastName]) {
    const trimmed = rawName.trim();
    if (trimmed.length < 2) continue;
    const pattern = new RegExp(`(?<![A-Za-z0-9])${escapeRegExp(trimmed)}(?![A-Za-z0-9])`, 'i');
    if (pattern.test(serializedPayload)) {
      throw new AiPrivacyError(
        'Blocked AI request: learner name detected in outbound payload.',
      );
    }
  }
}

/**
 * Replaces the neutral `[LEARNER]` placeholder returned by an AI provider
 * locally on-device with the student's first name.
 */
export function rehydrateLearnerPlaceholder(text: string, firstName: string): string {
  const replacement = firstName.trim() || 'the learner';
  return text.replace(/\[LEARNER\]/gi, replacement);
}
