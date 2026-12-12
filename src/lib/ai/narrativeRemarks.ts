import type { AiSettings, Quarter } from '../../types/models';
import type {
  CompetencyMasteryRow,
  RemarkLanguage,
  RemarkTone,
  StudentInsightRow,
} from '../insights';
import { callAiProvider, getAiDisabledReason } from './client';
import {
  assertPayloadContainsNoPii,
  buildAnonymizedStudentMetrics,
  rehydrateLearnerPlaceholder,
  type AnonymizedStudentMetrics,
} from './privacy';
import type { AiNarrativeRemarkResult } from './types';

function describeTone(tone: RemarkTone): string {
  switch (tone) {
    case 'encouraging':
      return 'warm, supportive, and motivating while staying honest about next steps';
    case 'formal':
      return 'professional, objective, and suitable for official Philippine DepEd SF9 report cards';
    case 'concise':
      return 'brief, clear, and direct (1 to 2 crisp sentences)';
  }
}

export function buildNarrativeRemarkPrompts(
  metrics: AnonymizedStudentMetrics,
  tone: RemarkTone,
  language: RemarkLanguage,
): { systemPrompt: string; userPrompt: string } {
  const langLabel = language === 'fil' ? 'Filipino (Tagalog)' : 'English';
  const toneDesc = describeTone(tone);

  const systemPrompt = [
    'You are assisting a Philippine Grade 1–10 teacher in writing an SF9 quarterly report card remark.',
    'Write ONLY 2–3 natural sentences (or 1–2 sentences if concise). Do not use bullet points or headings.',
    'Use the exact literal token [LEARNER] wherever you refer to the learner by name (never invent a name).',
    'Base every claim strictly on the supplied anonymized metrics; do not fabricate scores or events.',
  ].join(' ');

  const userPrompt = [
    `Language: ${langLabel}`,
    `Tone: ${toneDesc}`,
    '',
    'Anonymized Quarter Metrics (JSON):',
    JSON.stringify(metrics, null, 2),
    '',
    'Return only the final remark text with [LEARNER] preserved where a name belongs.',
  ].join('\n');

  return { systemPrompt, userPrompt };
}

export async function generateAiNarrativeRemark(params: {
  row: StudentInsightRow;
  gradeLevel: number;
  subject: string;
  quarter: Quarter;
  passingGrade: number;
  tone: RemarkTone;
  language: RemarkLanguage;
  aiSettings: AiSettings;
  competencyMasteryRows?: CompetencyMasteryRow[];
  fetchFn?: typeof fetch;
  signal?: AbortSignal;
}): Promise<AiNarrativeRemarkResult> {
  const {
    row,
    gradeLevel,
    subject,
    quarter,
    passingGrade,
    tone,
    language,
    aiSettings,
    competencyMasteryRows,
    fetchFn,
    signal,
  } = params;

  const disabledReason = getAiDisabledReason(aiSettings);
  if (disabledReason) {
    throw new Error(disabledReason);
  }
  if (!aiSettings.narrativeCommentsEnabled) {
    throw new Error(
      'AI Narrative SF9 Remarks are turned off in Grading & Settings > Optional AI.',
    );
  }

  const anonymizedMetrics = buildAnonymizedStudentMetrics({
    row,
    gradeLevel,
    subject,
    quarter,
    passingGrade,
    competencyMasteryRows,
  });

  const { systemPrompt, userPrompt } = buildNarrativeRemarkPrompts(
    anonymizedMetrics,
    tone,
    language,
  );

  // Critical RA 10173 privacy guard before any external request leaves the device
  assertPayloadContainsNoPii(`${systemPrompt}\n${userPrompt}`, row.student);

  const aiResult = await callAiProvider(
    aiSettings,
    {
      systemPrompt,
      userPrompt,
      temperature: 0.45,
      maxTokens: 220,
      timeoutMs: 25000,
      signal,
    },
    fetchFn,
  );

  const rawTemplate = aiResult.text.trim();
  const remark = rehydrateLearnerPlaceholder(rawTemplate, row.student.firstName);

  return {
    remark,
    rawTemplate,
    anonymizedMetrics,
    provider: aiResult.provider,
    model: aiResult.model,
  };
}
