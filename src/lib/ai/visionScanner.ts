import type {
  AiSettings,
  AnswerKey,
  AnswerKeyItem,
  ScanFlagReason,
  ScannedAnswerDetail,
} from '../../types/models';
import { getQuestionOptions, gradeScannedAnswers } from '../omr';
import { callAiProvider, getAiDisabledReason } from './client';
import type { VisionScanResult } from './types';

function clampMaskPercent(value: number): number {
  if (!Number.isFinite(value)) return 14;
  return Math.max(0, Math.min(40, value));
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not decode paper image for privacy masking.'));
    img.src = src;
  });
}

/**
 * Downscales large phone camera images and paints an opaque privacy bar over
 * the top `maskTopPercent` of the sheet so learner names and LRNs written in
 * standard paper headers are covered before sending to Vision AI.
 */
export async function maskImageHeaderDataUrl(
  imageDataUrl: string,
  maskTopPercent = 14,
  maxDimension = 1600,
): Promise<string> {
  if (typeof document === 'undefined' || typeof Image === 'undefined') {
    return imageDataUrl;
  }

  const clampedPercent = clampMaskPercent(maskTopPercent);
  const img = await loadImage(imageDataUrl);
  const srcWidth = img.naturalWidth || img.width;
  const srcHeight = img.naturalHeight || img.height;

  if (srcWidth <= 0 || srcHeight <= 0) {
    return imageDataUrl;
  }

  const scale = Math.min(1, maxDimension / Math.max(srcWidth, srcHeight));
  const targetWidth = Math.max(1, Math.round(srcWidth * scale));
  const targetHeight = Math.max(1, Math.round(srcHeight * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return imageDataUrl;
  }

  ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

  if (clampedPercent > 0) {
    const maskHeight = Math.round((targetHeight * clampedPercent) / 100);
    ctx.fillStyle = '#0F172A';
    ctx.fillRect(0, 0, targetWidth, maskHeight);

    if (maskHeight >= 24) {
      const fontSize = Math.max(11, Math.min(22, Math.round(maskHeight * 0.34)));
      ctx.fillStyle = '#FFFFFF';
      ctx.font = `700 ${fontSize}px system-ui, -apple-system, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(
        'NAME / LRN HEADER MASKED FOR PRIVACY',
        targetWidth / 2,
        maskHeight / 2,
      );
    }
  }

  return canvas.toDataURL('image/jpeg', 0.85);
}

/**
 * Builds transcription prompts for Vision AI. Intentionally omits the correct
 * answers from `answerKey` so scoring remains 100% deterministic locally.
 */
export function buildVisionScanPrompts(answerKey: AnswerKey): {
  systemPrompt: string;
  userPrompt: string;
} {
  const sortedItems = [...answerKey.items].sort((a, b) => a.number - b.number);
  const schemaLines = sortedItems.map((item) => {
    if (item.type === 'mcq4') return `Item ${item.number}: MCQ (valid choices: A, B, C, D)`;
    if (item.type === 'mcq5') return `Item ${item.number}: MCQ (valid choices: A, B, C, D, E)`;
    if (item.type === 'tf') return `Item ${item.number}: True/False (valid choices: T, F)`;
    return `Item ${item.number}: Short handwritten answer (transcribe concise text)`;
  });

  const systemPrompt = [
    'You are an accurate educational answer-sheet transcription assistant.',
    'Read ONLY the student answers marked or handwritten on the paper image.',
    'Do NOT attempt to score or guess correct answers.',
    'Never transcribe student names, sections, or LRNs even if partially visible.',
    'Return ONLY valid JSON matching the requested schema.',
  ].join(' ');

  const userPrompt = [
    `Transcribe the student answers from this paper image for "${answerKey.title}" (${sortedItems.length} items).`,
    '',
    'Expected items:',
    ...schemaLines,
    '',
    'Return strictly a JSON object with this exact shape:',
    '{',
    '  "studentNumber": 12 | null,',
    '  "items": [',
    '    {',
    '      "number": 1,',
    '      "answer": "A" | null,',
    '      "confidence": 0.95,',
    '      "status": "ok" | "blank" | "ambiguous" | "crossed_out" | "illegible",',
    '      "note": ""',
    '    }',
    '  ],',
    '  "notes": "short overall observation about legibility or erasures"',
    '}',
    '',
    'Rules:',
    '- If a numeric class/student number (e.g., "No. 5", "#12", "Student #3", "CN 8") is visible on the paper, return it as a positive integer in "studentNumber"; otherwise return null. Never transcribe names or LRNs.',
    '- For MCQ, return uppercase A-D or A-E, or null if blank.',
    '- For True/False, normalize True/Yes/Check -> "T", False/No -> "F".',
    '- If multiple answers are selected or altered without a clear final mark, use status "ambiguous" or "crossed_out".',
    '- If handwriting is hard to read, set confidence below 0.7 and status "illegible".',
  ].join('\n');

  return { systemPrompt, userPrompt };
}

export function extractJsonObject(rawText: string): unknown {
  const trimmed = rawText.trim();
  try {
    return JSON.parse(trimmed);
  } catch {
    // Strip markdown code fence if present
    const fenceMatch = /```(?:json)?\s*([\s\S]*?)```/i.exec(trimmed);
    if (fenceMatch?.[1]) {
      return JSON.parse(fenceMatch[1].trim());
    }

    const firstBrace = trimmed.indexOf('{');
    const lastBrace = trimmed.lastIndexOf('}');
    if (firstBrace >= 0 && lastBrace > firstBrace) {
      return JSON.parse(trimmed.slice(firstBrace, lastBrace + 1));
    }

    throw new Error('Vision AI returned a response that was not valid JSON.');
  }
}

function normalizeAnswerForKeyItem(
  rawAnswer: unknown,
  keyItem: AnswerKeyItem,
): string | null {
  if (rawAnswer === null || rawAnswer === undefined) return null;
  const text = String(rawAnswer).trim();
  if (!text) return null;

  if (keyItem.type === 'mcq4' || keyItem.type === 'mcq5') {
    const upper = text.toUpperCase();
    const validOptions = getQuestionOptions(keyItem.type);
    if (validOptions.includes(upper)) {
      return upper;
    }
    const letterMatch = /^([A-E])(?:[).:\s]|$)/.exec(upper);
    if (letterMatch && validOptions.includes(letterMatch[1])) {
      return letterMatch[1];
    }
    return null;
  }

  if (keyItem.type === 'tf') {
    const upper = text.toUpperCase();
    if (upper === 'T' || upper === 'TRUE' || upper === 'YES' || upper === 'TAMA') {
      return 'T';
    }
    if (upper === 'F' || upper === 'FALSE' || upper === 'NO' || upper === 'MALI') {
      return 'F';
    }
    return null;
  }

  return text;
}

interface RawVisionItem {
  number?: unknown;
  answer?: unknown;
  confidence?: unknown;
  status?: unknown;
}

export function parseVisionResponseToDetails(
  rawText: string,
  answerKey: AnswerKey,
): {
  detectedStudentNumber: number | null;
  answers: ScannedAnswerDetail[];
  totalScore: number;
  maxScore: number;
  flaggedCount: number;
  notes: string;
} {
  const parsed = extractJsonObject(rawText) as {
    studentNumber?: unknown;
    items?: RawVisionItem[];
    notes?: unknown;
  };

  if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.items)) {
    throw new Error('Vision AI JSON response is missing the "items" array.');
  }

  let detectedStudentNumber: number | null = null;
  if (parsed.studentNumber !== null && parsed.studentNumber !== undefined && parsed.studentNumber !== '') {
    const parsedNum = Number.parseInt(String(parsed.studentNumber).replace(/[^\d]/g, ''), 10);
    if (Number.isInteger(parsedNum) && parsedNum > 0 && parsedNum <= 999) {
      detectedStudentNumber = parsedNum;
    }
  }

  const byNumber = new Map<number, RawVisionItem>();
  for (const item of parsed.items) {
    const num = Number(item?.number);
    if (Number.isFinite(num)) {
      byNumber.set(num, item);
    }
  }

  const sortedKeyItems = [...answerKey.items].sort((a, b) => a.number - b.number);
  const rawDetails: ScannedAnswerDetail[] = sortedKeyItems.map((keyItem) => {
    const raw = byNumber.get(keyItem.number);
    const normalizedAnswer = normalizeAnswerForKeyItem(raw?.answer, keyItem);
    const confidenceRaw = Number(raw?.confidence);
    const confidence = Number.isFinite(confidenceRaw)
      ? Math.max(0, Math.min(1, confidenceRaw))
      : normalizedAnswer !== null
        ? 0.85
        : 0.5;
    const rawStatus = typeof raw?.status === 'string' ? raw.status.toLowerCase().trim() : 'ok';

    let flagged = false;
    let flagReason: ScanFlagReason | undefined;

    if (keyItem.type === 'short') {
      flagged = true;
      flagReason = 'short_answer';
    } else if (rawStatus === 'ambiguous') {
      flagged = true;
      flagReason = 'multi_shaded';
    } else if (rawStatus === 'crossed_out') {
      flagged = true;
      flagReason = 'crossed_out';
    } else if (rawStatus === 'blank' || normalizedAnswer === null) {
      flagged = true;
      flagReason = 'blank';
    } else if (rawStatus === 'illegible' || confidence < 0.75) {
      flagged = true;
      flagReason = 'faint';
    }

    return {
      itemNumber: keyItem.number,
      detectedAnswer: normalizedAnswer,
      selectedAnswer: normalizedAnswer,
      confidence,
      flagged,
      ...(flagReason !== undefined ? { flagReason } : {}),
      isCorrect: false,
      pointsEarned: 0,
      maxPoints: Number(keyItem.points) || 0,
    };
  });

  const graded = gradeScannedAnswers(rawDetails, answerKey);
  const notes = typeof parsed.notes === 'string' ? parsed.notes.trim().slice(0, 280) : '';

  return {
    detectedStudentNumber,
    ...graded,
    notes,
  };
}

export async function scanHandwrittenPaperWithVisionAi(params: {
  imageDataUrl: string;
  answerKey: AnswerKey;
  aiSettings: AiSettings;
  maskTopPercent?: number;
  fetchFn?: typeof fetch;
  signal?: AbortSignal;
}): Promise<VisionScanResult> {
  const { imageDataUrl, answerKey, aiSettings, maskTopPercent = 14, fetchFn, signal } = params;

  const disabledReason = getAiDisabledReason(aiSettings);
  if (disabledReason) {
    throw new Error(disabledReason);
  }
  if (!aiSettings.visionScanEnabled) {
    throw new Error('Vision AI paper scanning is turned off in Grading & Settings > Optional AI.');
  }

  const maskedImageDataUrl = await maskImageHeaderDataUrl(imageDataUrl, maskTopPercent);
  const { systemPrompt, userPrompt } = buildVisionScanPrompts(answerKey);

  const aiResult = await callAiProvider(
    aiSettings,
    {
      systemPrompt,
      userPrompt,
      images: [{ dataUrl: maskedImageDataUrl }],
      temperature: 0.1,
      expectJson: true,
      timeoutMs: 45000,
      signal,
    },
    fetchFn,
  );

  const graded = parseVisionResponseToDetails(aiResult.text, answerKey);

  return {
    maskedImageDataUrl,
    ...graded,
    provider: aiResult.provider,
    model: aiResult.model,
  };
}
