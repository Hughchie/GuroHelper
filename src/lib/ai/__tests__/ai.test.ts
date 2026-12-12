import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { clearAllLocalData, createDefaultAiSettings, db } from '../../../db/database';
import {
  addStudent,
  createAnswerKey,
  createAssessment,
  createClass,
  enqueueScanItem,
  getOrInitSettings,
  syncScanItemToClassRecord,
  updateSettings,
} from '../../../db/repositories';
import { createBackupPayload } from '../../export';
import { DEFAULT_GRADING_PRESETS } from '../../grading/presets';
import { computeClassInsights } from '../../insights';
import type { AiSettings, AnswerKey, Student } from '../../../types/models';
import {
  AI_PROVIDER_PRESETS,
  AiPrivacyError,
  assertPayloadContainsNoPii,
  buildAnonymizedStudentMetrics,
  callAiProvider,
  generateAiNarrativeRemark,
  getAiDisabledReason,
  isAiReady,
  parseVisionResponseToDetails,
  rehydrateLearnerPlaceholder,
  scanHandwrittenPaperWithVisionAi,
  stripPiiFromText,
  testAiConnection,
} from '../index';

function makeStudent(overrides: Partial<Student> = {}): Student {
  const now = new Date().toISOString();
  return {
    id: 'stu-1',
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
    syncStatus: 'local',
    classId: 'cls-1',
    lrn: '104928374651',
    lastName: 'Magsaysay',
    firstName: 'Clarissa',
    middleInitial: 'R',
    gender: 'F',
    studentNumber: 7,
    notes: 'Needs front seat; parent contact 09171234567',
    ...overrides,
  };
}

function makeAnswerKey(): AnswerKey {
  const now = new Date().toISOString();
  return {
    id: 'ak-1',
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
    syncStatus: 'local',
    classId: 'cls-1',
    assessmentId: null,
    quarter: 1,
    title: 'Q1 Diagnostic Quiz',
    choiceCount: 4,
    totalPoints: 6,
    items: [
      { number: 1, type: 'mcq4', correctAnswer: 'A', points: 1, competencyCode: 'MELC-1' },
      { number: 2, type: 'mcq5', correctAnswer: 'E', points: 1, competencyCode: 'MELC-1' },
      { number: 3, type: 'tf', correctAnswer: 'T', points: 1, competencyCode: 'MELC-2' },
      { number: 4, type: 'mcq4', correctAnswer: 'C', points: 1, competencyCode: 'MELC-2' },
      { number: 5, type: 'mcq4', correctAnswer: 'B', points: 1, competencyCode: 'MELC-3' },
      { number: 6, type: 'short', correctAnswer: 'photosynthesis', points: 1, competencyCode: 'MELC-3' },
    ],
  };
}

function makeReadyAi(overrides: Partial<AiSettings> = {}): AiSettings {
  return {
    ...createDefaultAiSettings(),
    enabled: true,
    consentAcceptedAt: '2026-01-10T00:00:00.000Z',
    provider: 'gemini',
    apiKey: 'AIza-test-secret-key-123',
    model: 'gemini-3.5-flash-lite',
    ...overrides,
  };
}

describe('Phase 5 Optional BYOK AI Module', () => {
  beforeEach(async () => {
    await clearAllLocalData();
  });

  it('enforces explicit opt-in consent, enabled flag, and localhost key rules', () => {
    const base = createDefaultAiSettings();
    expect(isAiReady(undefined)).toBe(false);
    expect(isAiReady(base)).toBe(false);
    expect(getAiDisabledReason(base)).toContain('consent');

    const consentedButOff: AiSettings = {
      ...base,
      consentAcceptedAt: '2026-01-10T00:00:00.000Z',
      enabled: false,
      apiKey: 'AIza-123',
    };
    expect(isAiReady(consentedButOff)).toBe(false);
    expect(getAiDisabledReason(consentedButOff)).toContain('turned off');

    const readyGemini = makeReadyAi();
    expect(isAiReady(readyGemini)).toBe(true);
    expect(getAiDisabledReason(readyGemini)).toBeNull();

    const remoteCompatibleNoKey = makeReadyAi({
      provider: 'openai_compatible',
      customBaseUrl: 'https://openrouter.ai/api/v1',
      apiKey: '',
    });
    expect(isAiReady(remoteCompatibleNoKey)).toBe(false);

    const localOllamaNoKey = makeReadyAi({
      provider: 'openai_compatible',
      customBaseUrl: 'http://localhost:11434/v1/',
      apiKey: '',
      model: 'llama3.2-vision',
    });
    expect(isAiReady(localOllamaNoKey)).toBe(true);
  });

  it('strips student names, LRNs, emails, and phones cleanly and blocks PII leaks', () => {
    const student = makeStudent();
    const cleaned = stripPiiFromText(
      'Clarissa Magsaysay (LRN: 104928374651) emailed clarissa@school.ph or texted 09171234567.',
      [student.firstName, student.lastName, student.lrn],
    );

    expect(cleaned).not.toContain('Clarissa');
    expect(cleaned).not.toContain('Magsaysay');
    expect(cleaned).not.toContain('104928374651');
    expect(cleaned).not.toContain('clarissa@school.ph');
    expect(cleaned).not.toContain('09171234567');
    expect(cleaned).toContain('[REDACTED_EMAIL]');
    expect(cleaned).toContain('[REDACTED_PHONE]');

    expect(() =>
      assertPayloadContainsNoPii('Learner LRN 104928374651 achieved 85', student),
    ).toThrow(AiPrivacyError);
    expect(() =>
      assertPayloadContainsNoPii('Student Clarissa performed well in Math.', student),
    ).toThrow(AiPrivacyError);
    expect(() =>
      assertPayloadContainsNoPii('[LEARNER] performed well in Math (#07).', student),
    ).not.toThrow();

    expect(
      rehydrateLearnerPlaceholder('[LEARNER] showed steady progress this quarter.', 'Clarissa'),
    ).toBe('Clarissa showed steady progress this quarter.');
  });

  it('anonymizes student metrics with zero PII in serialized output', () => {
    const student = makeStudent();
    const profile = DEFAULT_GRADING_PRESETS[0];
    const now = new Date().toISOString();
    const insights = computeClassInsights({
      students: [student],
      assessments: [
        {
          id: 'asm-1',
          createdAt: now,
          updatedAt: now,
          deletedAt: null,
          syncStatus: 'local',
          classId: 'cls-1',
          quarter: 1,
          categoryId: 'ww',
          title: 'Clarissa Make-up Quiz',
          date: '2026-01-05',
          totalPoints: 20,
          orderIndex: 0,
        },
      ],
      submissions: [
        {
          id: 'sub-1',
          createdAt: now,
          updatedAt: now,
          deletedAt: null,
          syncStatus: 'local',
          assessmentId: 'asm-1',
          studentId: student.id,
          score: 18,
          status: 'graded',
          scanMethod: 'manual',
        },
      ],
      profile,
      quarter: 1,
    });

    const metrics = buildAnonymizedStudentMetrics({
      row: insights.rows[0],
      gradeLevel: 7,
      subject: 'Science',
      quarter: 1,
      passingGrade: 75,
    });

    const serialized = JSON.stringify(metrics);
    expect(metrics.learnerAlias).toBe('Learner #07');
    expect(serialized).not.toContain('Clarissa');
    expect(serialized).not.toContain('Magsaysay');
    expect(serialized).not.toContain('104928374651');
    expect(serialized).not.toContain('09171234567');
  });

  it('calls Gemini and OpenAI/Compatible endpoints via native fetch and maps error codes', async () => {
    const geminiFetch = vi.fn(async () => {
      return new Response(
        JSON.stringify({
          candidates: [{ content: { parts: [{ text: 'OK' }] } }],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    });

    const geminiResult = await testAiConnection(makeReadyAi(), geminiFetch as unknown as typeof fetch);
    expect(geminiResult.ok).toBe(true);
    expect(geminiFetch).toHaveBeenCalledTimes(1);
    const [geminiUrl, geminiInit] = geminiFetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(geminiUrl).toContain('generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent');
    expect((geminiInit.headers as Record<string, string>)['x-goog-api-key']).toBe(
      'AIza-test-secret-key-123',
    );

    const openAiFetch = vi.fn(async () => {
      return new Response(
        JSON.stringify({
          choices: [{ message: { content: 'OK' } }],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    });

    const compatAi = makeReadyAi({
      provider: 'openai_compatible',
      apiKey: 'sk-or-test',
      model: 'openai/gpt-4o-mini',
      customBaseUrl: 'https://openrouter.ai/api/v1///',
    });
    const compatResult = await callAiProvider(
      compatAi,
      { userPrompt: 'Say OK' },
      openAiFetch as unknown as typeof fetch,
    );
    expect(compatResult.text).toBe('OK');
    const [compatUrl, compatInit] = openAiFetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(compatUrl).toBe('https://openrouter.ai/api/v1/chat/completions');
    expect((compatInit.headers as Record<string, string>).Authorization).toBe('Bearer sk-or-test');

    const error429Fetch = vi.fn(async () => {
      return new Response(JSON.stringify({ error: { message: 'Quota exhausted' } }), {
        status: 429,
      });
    });
    await expect(
      callAiProvider(
        makeReadyAi({ provider: 'openai', model: AI_PROVIDER_PRESETS.openai.defaultModel }),
        { userPrompt: 'Hi' },
        error429Fetch as unknown as typeof fetch,
      ),
    ).rejects.toThrow(/429/);
  });

  it('parses Vision AI JSON responses and grades handwritten papers strictly locally', async () => {
    const key = makeAnswerKey();
    const rawFenced = [
      '```json',
      JSON.stringify({
        items: [
          { number: 1, answer: 'a', confidence: 0.96, status: 'ok' },
          { number: 2, answer: 'E', confidence: 0.62, status: 'ok' }, // faint (<0.75)
          { number: 3, answer: 'True', confidence: 0.91, status: 'ok' },
          { number: 4, answer: 'C', confidence: 0.85, status: 'crossed_out' },
          { number: 5, answer: null, confidence: 0.9, status: 'blank' },
          { number: 6, answer: 'photosynthesis', confidence: 0.94, status: 'ok' },
        ],
        notes: 'Item 4 had a crossed-out letter.',
      }),
      '```',
    ].join('\n');

    const parsed = parseVisionResponseToDetails(rawFenced, key);
    expect(parsed.totalScore).toBe(5); // items 1,2,3,4,6 match correct answers (6 is exact match)
    expect(parsed.maxScore).toBe(6);
    expect(parsed.flaggedCount).toBe(4); // item 2 (faint), 4 (crossed_out), 5 (blank), 6 (short_answer)
    expect(parsed.answers.find((a) => a.itemNumber === 2)?.flagReason).toBe('faint');
    expect(parsed.answers.find((a) => a.itemNumber === 3)?.selectedAnswer).toBe('T');
    expect(parsed.answers.find((a) => a.itemNumber === 4)?.flagReason).toBe('crossed_out');
    expect(parsed.answers.find((a) => a.itemNumber === 5)?.flagReason).toBe('blank');
    expect(parsed.answers.find((a) => a.itemNumber === 6)?.flagReason).toBe('short_answer');

    const visionFetch = vi.fn(async () => {
      return new Response(
        JSON.stringify({
          candidates: [{ content: { parts: [{ text: rawFenced }] } }],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    });

    const scanResult = await scanHandwrittenPaperWithVisionAi({
      imageDataUrl: 'data:image/png;base64,iVBORw0KGgo=',
      answerKey: key,
      aiSettings: makeReadyAi(),
      fetchFn: visionFetch as unknown as typeof fetch,
    });
    expect(scanResult.totalScore).toBe(5);
    expect(scanResult.notes).toBe('Item 4 had a crossed-out letter.');
    // Confirm Answer Key correct answers were NOT leaked in prompt
    const [, init] = visionFetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(String(init.body)).not.toContain('photosynthesis');
  });

  it('drafts narrative SF9 remarks with zero student PII transmitted over the network', async () => {
    const student = makeStudent();
    const profile = DEFAULT_GRADING_PRESETS[0];
    const now = new Date().toISOString();
    const insights = computeClassInsights({
      students: [student],
      assessments: [
        {
          id: 'asm-2',
          createdAt: now,
          updatedAt: now,
          deletedAt: null,
          syncStatus: 'local',
          classId: 'cls-1',
          quarter: 1,
          categoryId: 'pt',
          title: 'Lab Activity',
          date: '2026-01-10',
          totalPoints: 50,
          orderIndex: 0,
        },
      ],
      submissions: [
        {
          id: 'sub-2',
          createdAt: now,
          updatedAt: now,
          deletedAt: null,
          syncStatus: 'local',
          assessmentId: 'asm-2',
          studentId: student.id,
          score: 45,
          status: 'graded',
          scanMethod: 'manual',
        },
      ],
      profile,
      quarter: 1,
    });

    const mockFetch = vi.fn(async () => {
      return new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: 'Mahusay ang ipinakitang sipag ni [LEARNER] sa Science ngayong markahan!',
                  },
                ],
              },
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    });

    const res = await generateAiNarrativeRemark({
      row: insights.rows[0],
      gradeLevel: 7,
      subject: 'Science',
      quarter: 1,
      passingGrade: 75,
      tone: 'encouraging',
      language: 'fil',
      aiSettings: makeReadyAi(),
      fetchFn: mockFetch as unknown as typeof fetch,
    });

    expect(mockFetch).toHaveBeenCalledTimes(1);
    const [, reqInit] = mockFetch.mock.calls[0] as unknown as [string, RequestInit];
    const outboundBody = String(reqInit.body);
    expect(outboundBody).not.toContain('Clarissa');
    expect(outboundBody).not.toContain('Magsaysay');
    expect(outboundBody).not.toContain('104928374651');
    expect(res.rawTemplate).toContain('[LEARNER]');
    expect(res.remark).toBe(
      'Mahusay ang ipinakitang sipag ni Clarissa sa Science ngayong markahan!',
    );
  });

  it('strips API keys from JSON backups, syncs vision_ai as scanMethod ai, and wipes keys on reset', async () => {
    await updateSettings({
      ai: makeReadyAi({
        apiKey: 'AIza-very-secret-key',
      }),
    });

    const backup = await createBackupPayload();
    expect(backup.data.appSettings[0].ai?.apiKey).toBe('');
    expect(backup.data.appSettings[0].ai?.enabled).toBe(false);
    expect(backup.data.appSettings[0].ai?.consentAcceptedAt).toBeNull();

    const presets = await db.gradingProfiles.toArray();
    const cls = await createClass({
      gradeLevel: 7,
      section: 'Rizal',
      subject: 'English',
      schoolYear: '2025-2026',
      gradingProfileId: presets[0].id,
      currentQuarter: 1,
    });
    const student = await addStudent({
      classId: cls.id,
      lastName: 'Santos',
      firstName: 'Mateo',
      gender: 'M',
    });
    const assessment = await createAssessment({
      classId: cls.id,
      quarter: 1,
      categoryId: 'ww',
      title: 'Essay & Quiz #1',
      date: '2026-01-12',
      totalPoints: 10,
    });
    const ak = await createAnswerKey({
      classId: cls.id,
      quarter: 1,
      title: 'Essay & Quiz #1 Key',
      items: [{ number: 1, type: 'mcq4', correctAnswer: 'A', points: 10 }],
    });

    const queued = await enqueueScanItem({
      classId: cls.id,
      answerKeyId: ak.id,
      entryMode: 'vision_ai',
      aiNotes: 'Clean handwriting',
      imageDataUrl: 'data:image/png;base64,iVBORw0KGgo=',
      answers: [
        {
          itemNumber: 1,
          detectedAnswer: 'A',
          selectedAnswer: 'A',
          confidence: 0.95,
          flagged: false,
          isCorrect: true,
          pointsEarned: 10,
          maxPoints: 10,
        },
      ],
      totalScore: 10,
      maxScore: 10,
      flaggedCount: 0,
    });

    const synced = await syncScanItemToClassRecord(queued.id, student.id, assessment.id);
    expect(synced.submission.scanMethod).toBe('ai');
    expect(synced.scanItem.status).toBe('synced');
    expect(synced.scanItem.aiNotes).toBe('Clean handwriting');

    await clearAllLocalData();
    const resetSettings = await getOrInitSettings();
    expect(resetSettings.ai?.enabled).toBe(false);
    expect(resetSettings.ai?.apiKey).toBe('');
  });
});
