import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { clearAllLocalData, db } from '../../../db/database';
import {
  addStudent,
  createAnswerKey,
  createAssessment,
  createClass,
  enqueueScanItem,
  softDeleteAnswerKey,
  softDeleteScanItem,
  syncScanItemToClassRecord,
  updateAnswerKey,
  updateScanItem,
  upsertSubmission,
} from '../../../db/repositories';
import { DEFAULT_GRADING_PRESETS } from '../../grading/presets';
import {
  BACKUP_APP_ID,
  BACKUP_SCHEMA_VERSION,
  createBackupPayload,
  parseAndValidateBackup,
  restoreBackup,
} from '../../export/backup';
import type { AnswerKey, AnswerKeyItem, ScannedAnswerDetail } from '../../../types/models';
import {
  INVALID_OMR_ANSWER,
  OMR_PAGE_HEIGHT_MM,
  OMR_PAGE_WIDTH_MM,
  analyzeOmrImageData,
  buildEmptyManualAnswers,
  computeItemRowCropRect,
  computeOmrLayout,
  generateOmrPdfBytes,
  gradeScannedAnswers,
  parseManualAnswerString,
  renderSyntheticOmrBuffer,
} from '../index';

function makeAnswerKey(
  items: AnswerKeyItem[],
  overrides: Partial<AnswerKey> = {},
): AnswerKey {
  const now = '2026-01-01T00:00:00.000Z';
  const totalPoints = items.reduce((sum, item) => sum + item.points, 0);
  return {
    id: overrides.id ?? 'ak-test-1',
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
    syncStatus: 'local',
    classId: overrides.classId ?? 'cls-1',
    assessmentId: overrides.assessmentId ?? null,
    quarter: overrides.quarter ?? 1,
    title: overrides.title ?? 'Quarter 1 Quiz',
    choiceCount: overrides.choiceCount ?? (items.some((i) => i.type === 'mcq5') ? 5 : 4),
    items,
    totalPoints,
    ...overrides,
  };
}

function buildMixedItems(count: number): AnswerKeyItem[] {
  const mcq4Choices = ['A', 'B', 'C', 'D'];
  const mcq5Choices = ['A', 'B', 'C', 'D', 'E'];
  const items: AnswerKeyItem[] = [];
  for (let i = 1; i <= count; i++) {
    if (i % 7 === 0) {
      items.push({
        number: i,
        type: 'short',
        correctAnswer: 'Photosynthesis',
        points: 2,
        competencyCode: 'S7LT-Ia-1',
      });
    } else if (i % 5 === 0) {
      items.push({
        number: i,
        type: 'tf',
        correctAnswer: i % 2 === 0 ? 'T' : 'F',
        points: 1,
      });
    } else if (i % 3 === 0) {
      items.push({
        number: i,
        type: 'mcq5',
        correctAnswer: mcq5Choices[i % 5],
        points: 1,
      });
    } else {
      items.push({
        number: i,
        type: 'mcq4',
        correctAnswer: mcq4Choices[i % 4],
        points: 1,
      });
    }
  }
  return items;
}

function shiftRgbaBuffer(
  src: Uint8ClampedArray,
  width: number,
  height: number,
  dx: number,
  dy: number,
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < out.length; i += 4) {
    out[i] = 248;
    out[i + 1] = 248;
    out[i + 2] = 246;
    out[i + 3] = 255;
  }

  for (let y = 0; y < height; y++) {
    const sy = y - dy;
    if (sy < 0 || sy >= height) continue;
    for (let x = 0; x < width; x++) {
      const sx = x - dx;
      if (sx < 0 || sx >= width) continue;
      const srcIdx = (sy * width + sx) * 4;
      const dstIdx = (y * width + x) * 4;
      out[dstIdx] = src[srcIdx];
      out[dstIdx + 1] = src[srcIdx + 1];
      out[dstIdx + 2] = src[srcIdx + 2];
      out[dstIdx + 3] = src[srcIdx + 3];
    }
  }
  return out;
}

describe('Phase 3: OMR Layout, Scanner, PDF, Dexie v2 & Backup', () => {
  beforeEach(async () => {
    await clearAllLocalData();
  });

  describe('computeOmrLayout coordinate geometry', () => {
    it('computes 4 corner fiducials, student # grid, and 10-item mixed layout (mcq4/mcq5/tf/short)', () => {
      const items = buildMixedItems(10);
      const ak = makeAnswerKey(items, { choiceCount: 5 });
      const layout = computeOmrLayout(ak);

      expect(layout.pageWidthMm).toBe(OMR_PAGE_WIDTH_MM);
      expect(layout.pageHeightMm).toBe(OMR_PAGE_HEIGHT_MM);
      expect(layout.fiducials).toHaveLength(4);
      expect(layout.fiducials.map((f) => [f.corner, f.centerXMm, f.centerYMm, f.nx, f.ny])).toEqual([
        ['tl', 15, 15, 0, 0],
        ['tr', 195, 15, 1, 0],
        ['bl', 15, 282, 0, 1],
        ['br', 195, 282, 1, 1],
      ]);

      expect(layout.studentNumberGrid.tens).toHaveLength(10);
      expect(layout.studentNumberGrid.ones).toHaveLength(10);
      for (const b of [...layout.studentNumberGrid.tens, ...layout.studentNumberGrid.ones]) {
        expect(b.nx).toBeGreaterThan(0);
        expect(b.nx).toBeLessThan(1);
        expect(b.ny).toBeGreaterThan(0);
        expect(b.ny).toBeLessThan(1);
      }

      expect(layout.columnCount).toBe(2);
      expect(layout.rowsPerColumn).toBe(10);
      expect(layout.columnHeaders).toHaveLength(1);
      expect(layout.items).toHaveLength(10);

      // Verify bubble counts and writeInBox per question type
      const mcq4Item = layout.items.find((i) => i.type === 'mcq4')!;
      expect(mcq4Item.bubbles.map((b) => b.label)).toEqual(['A', 'B', 'C', 'D']);
      expect(mcq4Item.writeInBox).toBeNull();

      const mcq5Item = layout.items.find((i) => i.type === 'mcq5')!;
      expect(mcq5Item.bubbles.map((b) => b.label)).toEqual(['A', 'B', 'C', 'D', 'E']);
      expect(mcq5Item.writeInBox).toBeNull();

      const tfItem = layout.items.find((i) => i.type === 'tf')!;
      expect(tfItem.bubbles.map((b) => b.label)).toEqual(['T', 'F']);
      expect(tfItem.writeInBox).toBeNull();

      const shortItem = layout.items.find((i) => i.type === 'short')!;
      expect(shortItem.bubbles).toHaveLength(0);
      expect(shortItem.writeInBox).not.toBeNull();
      expect(shortItem.writeInBox!.widthMm).toBeGreaterThan(10);
      expect(shortItem.writeInBox!.heightMm).toBeGreaterThan(3);
    });

    it('uses 2 columns for 25 items and keeps all coordinates within A4 bounds without row overlap', () => {
      const items = buildMixedItems(25);
      const layout = computeOmrLayout(makeAnswerKey(items));

      expect(layout.columnCount).toBe(2);
      expect(layout.rowsPerColumn).toBe(13);
      expect(layout.columnHeaders).toHaveLength(2);
      expect(layout.items[0].column).toBe(0);
      expect(layout.items[12].column).toBe(0);
      expect(layout.items[13].column).toBe(1);
      expect(layout.items[24].column).toBe(1);

      for (const item of layout.items) {
        expect(item.rowYMm).toBeGreaterThan(75);
        expect(item.rowYMm).toBeLessThan(275);
        for (const b of item.bubbles) {
          expect(b.xMm).toBeGreaterThan(15);
          expect(b.xMm).toBeLessThan(195);
          expect(b.nx).toBeGreaterThan(0);
          expect(b.nx).toBeLessThan(1);
          expect(b.ny).toBeGreaterThan(0);
          expect(b.ny).toBeLessThan(1);
        }
      }
    });

    it('switches to 3 columns for 50 and 60 items while keeping bubbles separated and in bounds', () => {
      for (const count of [50, 60]) {
        const items: AnswerKeyItem[] = Array.from({ length: count }, (_, idx) => ({
          number: idx + 1,
          type: 'mcq5',
          correctAnswer: ['A', 'B', 'C', 'D', 'E'][idx % 5],
          points: 1,
        }));

        const layout = computeOmrLayout(makeAnswerKey(items, { choiceCount: 5 }));
        expect(layout.columnCount).toBe(3);
        expect(layout.rowsPerColumn).toBe(20);
        expect(layout.columnHeaders).toHaveLength(3);
        expect(layout.items).toHaveLength(count);
        expect(layout.items[0].column).toBe(0);
        expect(layout.items[20].column).toBe(1);
        expect(layout.items[40].column).toBe(2);

        for (const item of layout.items) {
          expect(item.rowYMm).toBeGreaterThan(75);
          expect(item.rowYMm).toBeLessThan(275);
          for (let i = 1; i < item.bubbles.length; i++) {
            expect(item.bubbles[i].xMm - item.bubbles[i - 1].xMm).toBeGreaterThan(
              item.bubbles[i].rMm * 2,
            );
          }
          for (const b of item.bubbles) {
            expect(b.xMm).toBeGreaterThan(15);
            expect(b.xMm).toBeLessThan(195);
          }
        }
      }
    });
  });

  describe('Synthetic OMR rendering & scanning end-to-end', () => {
    it('accurately detects shaded bubbles, blank items, multi-marked items, short items, and Student #', () => {
      const items: AnswerKeyItem[] = [
        { number: 1, type: 'mcq4', correctAnswer: 'A', points: 1 },
        { number: 2, type: 'mcq4', correctAnswer: 'C', points: 2 },
        { number: 3, type: 'mcq5', correctAnswer: 'E', points: 1 },
        { number: 4, type: 'tf', correctAnswer: 'T', points: 1 },
        { number: 5, type: 'tf', correctAnswer: 'F', points: 1 },
        { number: 6, type: 'mcq4', correctAnswer: 'B', points: 1 }, // left blank
        { number: 7, type: 'mcq4', correctAnswer: 'D', points: 1 }, // double-marked
        { number: 8, type: 'short', correctAnswer: 'Manila', points: 2 }, // write-in
        { number: 9, type: 'mcq5', correctAnswer: 'B', points: 1 }, // wrong answer D
        { number: 10, type: 'mcq4', correctAnswer: 'A', points: 1 }, // faint mark
      ];
      const ak = makeAnswerKey(items, { choiceCount: 5 });

      const filled: Record<number, string | string[] | null> = {
        1: 'A',
        2: 'C',
        3: 'E',
        4: 'T',
        5: 'F',
        6: null,
        7: ['A', 'D'],
        8: null,
        9: 'D',
        10: 'A',
      };

      const { data, width, height } = renderSyntheticOmrBuffer(ak, filled, {
        studentNumber: 27,
        faintItems: [10],
      });

      const analysis = analyzeOmrImageData(data, width, height, ak);
      expect(analysis.fiducialsFound).toBe(true);
      expect(analysis.detectedFiducialCount).toBe(4);
      expect(analysis.detectedStudentNumber).toBe(27);
      expect(analysis.status).toBe('needs_review');

      const byNum = new Map(analysis.answers.map((a) => [a.itemNumber, a]));
      expect(byNum.get(1)).toMatchObject({ selectedAnswer: 'A', isCorrect: true, flagged: false, pointsEarned: 1 });
      expect(byNum.get(2)).toMatchObject({ selectedAnswer: 'C', isCorrect: true, flagged: false, pointsEarned: 2 });
      expect(byNum.get(3)).toMatchObject({ selectedAnswer: 'E', isCorrect: true, flagged: false, pointsEarned: 1 });
      expect(byNum.get(4)).toMatchObject({ selectedAnswer: 'T', isCorrect: true, flagged: false, pointsEarned: 1 });
      expect(byNum.get(5)).toMatchObject({ selectedAnswer: 'F', isCorrect: true, flagged: false, pointsEarned: 1 });

      // Blank
      expect(byNum.get(6)).toMatchObject({
        detectedAnswer: null,
        selectedAnswer: null,
        flagged: true,
        isCorrect: false,
        pointsEarned: 0,
      });

      // Multiple shaded bubbles -> MULTI
      expect(byNum.get(7)).toMatchObject({
        detectedAnswer: 'MULTI',
        selectedAnswer: null,
        flagged: true,
        isCorrect: false,
        pointsEarned: 0,
      });

      // Short answer always flagged for manual review
      expect(byNum.get(8)).toMatchObject({
        detectedAnswer: null,
        selectedAnswer: null,
        flagged: true,
        isCorrect: false,
      });

      // Wrong answer
      expect(byNum.get(9)).toMatchObject({
        detectedAnswer: 'D',
        selectedAnswer: 'D',
        flagged: false,
        isCorrect: false,
        pointsEarned: 0,
      });

      // Faint mark should be flagged
      expect(byNum.get(10)?.flagged).toBe(true);
    });

    it('remains accurate under tilted (+2.5 deg) and pixel-shifted sheets and 50-item 3-col sheets', () => {
      const items50: AnswerKeyItem[] = Array.from({ length: 50 }, (_, idx) => ({
        number: idx + 1,
        type: idx % 5 === 4 ? 'tf' : 'mcq5',
        correctAnswer: idx % 5 === 4 ? (idx % 2 === 0 ? 'T' : 'F') : ['A', 'B', 'C', 'D', 'E'][idx % 5],
        points: 1,
      }));
      const ak50 = makeAnswerKey(items50, { choiceCount: 5 });
      const filled: Record<number, string> = {};
      for (const item of items50) {
        filled[item.number] = item.correctAnswer;
      }

      // Tilted 50-item sheet
      const tilted = renderSyntheticOmrBuffer(ak50, filled, {
        studentNumber: 42,
        tiltDeg: 2.5,
        width: 900,
      });
      const tiltedAnalysis = analyzeOmrImageData(tilted.data, tilted.width, tilted.height, ak50);
      expect(tiltedAnalysis.fiducialsFound).toBe(true);
      expect(tiltedAnalysis.detectedStudentNumber).toBe(42);
      expect(tiltedAnalysis.totalScore).toBe(50);
      expect(tiltedAnalysis.maxScore).toBe(50);
      expect(tiltedAnalysis.flaggedCount).toBe(0);
      expect(tiltedAnalysis.status).toBe('graded');

      // Shifted 25-item sheet (+18px X, +14px Y)
      const items25 = buildMixedItems(25).map((item) =>
        item.type === 'short' ? { ...item, type: 'mcq4' as const, correctAnswer: 'B' } : item,
      );
      const ak25 = makeAnswerKey(items25, { choiceCount: 5 });
      const filled25 = Object.fromEntries(items25.map((i) => [i.number, i.correctAnswer]));
      const base25 = renderSyntheticOmrBuffer(ak25, filled25, { studentNumber: 8, tiltDeg: -1.8 });
      const shiftedData = shiftRgbaBuffer(base25.data, base25.width, base25.height, 18, 14);

      const shiftedAnalysis = analyzeOmrImageData(shiftedData, base25.width, base25.height, ak25);
      expect(shiftedAnalysis.fiducialsFound).toBe(true);
      expect(shiftedAnalysis.detectedStudentNumber).toBe(8);
      expect(shiftedAnalysis.totalScore).toBe(ak25.totalPoints);
      expect(shiftedAnalysis.flaggedCount).toBe(0);
    });

    it('recalculates scores and flaggedCount on gradeScannedAnswers teacher overrides', () => {
      const items: AnswerKeyItem[] = [
        { number: 1, type: 'mcq4', correctAnswer: 'A', points: 1 },
        { number: 2, type: 'mcq4', correctAnswer: 'B', points: 2 },
        { number: 3, type: 'short', correctAnswer: 'Photosynthesis', points: 3 },
      ];
      const ak = makeAnswerKey(items);

      const initialDetails: ScannedAnswerDetail[] = [
        {
          itemNumber: 1,
          detectedAnswer: 'A',
          selectedAnswer: 'A',
          confidence: 0.95,
          flagged: false,
          isCorrect: true,
          pointsEarned: 1,
          maxPoints: 1,
        },
        {
          itemNumber: 2,
          detectedAnswer: 'MULTI',
          selectedAnswer: null,
          confidence: 0.1,
          flagged: true,
          isCorrect: false,
          pointsEarned: 0,
          maxPoints: 2,
        },
        {
          itemNumber: 3,
          detectedAnswer: null,
          selectedAnswer: null,
          confidence: 1,
          flagged: true,
          isCorrect: false,
          pointsEarned: 0,
          maxPoints: 3,
        },
      ];

      const beforeOverride = gradeScannedAnswers(initialDetails, ak);
      expect(beforeOverride.totalScore).toBe(1);
      expect(beforeOverride.maxScore).toBe(6);
      expect(beforeOverride.flaggedCount).toBe(2);

      // Override item 2 -> 'B' (unflagged) and item 3 -> 'photosynthesis' (case-insensitive, unflagged)
      const overridden: ScannedAnswerDetail[] = initialDetails.map((d) => {
        if (d.itemNumber === 2) return { ...d, selectedAnswer: 'B', flagged: false };
        if (d.itemNumber === 3) return { ...d, selectedAnswer: 'photosynthesis', flagged: false };
        return d;
      });

      const afterOverride = gradeScannedAnswers(overridden, ak);
      expect(afterOverride.totalScore).toBe(6);
      expect(afterOverride.maxScore).toBe(6);
      expect(afterOverride.flaggedCount).toBe(0);
      expect(afterOverride.answers.every((a) => a.isCorrect)).toBe(true);
    });
  });

  describe('generateOmrPdfBytes', () => {
    it('generates valid non-empty PDF bytes with %PDF- header for 2-col and 3-col sheets', async () => {
      const ak25 = makeAnswerKey(buildMixedItems(25), { title: 'Math Q1 Quiz', choiceCount: 5 });
      const pdf25 = await generateOmrPdfBytes({
        answerKey: ak25,
        classSection: {
          name: 'Grade 7 - Narra',
          gradeLevel: 7,
          section: 'Narra',
          subject: 'Mathematics',
          schoolYear: '2025-2026',
        },
        schoolProfile: {
          schoolName: 'Rizal National High School',
          schoolId: '301234',
          region: 'Region IV-A',
          division: 'Rizal',
          teacherName: 'Maria Santos',
          schoolYear: '2025-2026',
        },
        includeStudentNumberGrid: true,
      });

      expect(pdf25).toBeInstanceOf(Uint8Array);
      expect(pdf25.length).toBeGreaterThan(1500);
      expect(new TextDecoder().decode(pdf25.slice(0, 5))).toBe('%PDF-');

      const ak50 = makeAnswerKey(buildMixedItems(50), { title: 'Long Exam 50', choiceCount: 5 });
      const pdf50 = await generateOmrPdfBytes({
        answerKey: ak50,
        includeStudentNumberGrid: false,
      });
      expect(pdf50.length).toBeGreaterThan(1500);
      expect(new TextDecoder().decode(pdf50.slice(0, 5))).toBe('%PDF-');
    });
  });

  describe('Dexie v2 CRUD, syncScanItemToClassRecord & Backup Round-Trip', () => {
    it('performs AnswerKey & ScanQueue CRUD and syncs OMR scan item into Class Record submissions', async () => {
      const preset = DEFAULT_GRADING_PRESETS[0];
      const cls = await createClass({
        gradeLevel: 8,
        section: 'Molave',
        subject: 'Science',
        schoolYear: '2025-2026',
        gradingProfileId: preset.id,
        currentQuarter: 1,
      });

      const student = await addStudent({
        classId: cls.id,
        lastName: 'Reyes',
        firstName: 'Juan',
        gender: 'M',
        studentNumber: 12,
      });

      const assessment = await createAssessment({
        classId: cls.id,
        quarter: 1,
        categoryId: preset.categories[0].id,
        title: 'Long Quiz 1',
        date: '2026-06-15',
        totalPoints: 5,
      });

      const ak = await createAnswerKey({
        classId: cls.id,
        assessmentId: assessment.id,
        quarter: 1,
        title: 'Long Quiz 1 Key',
        items: [
          { number: 1, type: 'mcq4', correctAnswer: 'A', points: 1 },
          { number: 2, type: 'mcq4', correctAnswer: 'B', points: 2 },
          { number: 3, type: 'mcq5', correctAnswer: 'E', points: 2 },
        ],
      });
      expect(ak.choiceCount).toBe(5);
      expect(ak.totalPoints).toBe(5);

      const updatedAk = await updateAnswerKey(ak.id, {
        title: 'Long Quiz 1 Key (Revised)',
        items: [
          { number: 1, type: 'mcq4', correctAnswer: 'A', points: 1 },
          { number: 2, type: 'mcq4', correctAnswer: 'B', points: 3 },
          { number: 3, type: 'mcq5', correctAnswer: 'E', points: 2 },
        ],
      });
      expect(updatedAk.title).toBe('Long Quiz 1 Key (Revised)');
      expect(updatedAk.totalPoints).toBe(6);

      // Enqueue scan item
      const scanItem = await enqueueScanItem({
        classId: cls.id,
        answerKeyId: ak.id,
        assessmentId: assessment.id,
        studentId: student.id,
        detectedStudentNumber: 12,
        imageDataUrl: 'data:image/png;base64,iVBORw0KGgo=',
        answers: [
          {
            itemNumber: 1,
            detectedAnswer: 'A',
            selectedAnswer: 'A',
            confidence: 0.95,
            flagged: false,
            isCorrect: true,
            pointsEarned: 1,
            maxPoints: 1,
          },
        ],
        totalScore: 5,
        maxScore: 6,
        flaggedCount: 0,
      });
      expect(scanItem.status).toBe('graded');

      const patchedScan = await updateScanItem(scanItem.id, { totalScore: 6 });
      expect(patchedScan.totalScore).toBe(6);

      // Existing manual submission should be cleanly updated with scanMethod: 'omr'
      await upsertSubmission({
        assessmentId: assessment.id,
        studentId: student.id,
        score: 2,
        status: 'graded',
        scanMethod: 'manual',
      });

      const { scanItem: syncedScan, submission } = await syncScanItemToClassRecord(
        scanItem.id,
        student.id,
        assessment.id,
      );

      expect(syncedScan.status).toBe('synced');
      expect(syncedScan.syncedAt).not.toBeNull();
      expect(submission.score).toBe(6);
      expect(submission.status).toBe('graded');
      expect(submission.scanMethod).toBe('omr');

      const allSubs = await db.submissions
        .where('[assessmentId+studentId]')
        .equals([assessment.id, student.id])
        .toArray();
      expect(allSubs).toHaveLength(1);

      // Soft delete checks
      await softDeleteScanItem(scanItem.id);
      await softDeleteAnswerKey(ak.id);
      expect((await db.scanQueue.get(scanItem.id))?.deletedAt).not.toBeNull();
      expect((await db.answerKeys.get(ak.id))?.deletedAt).not.toBeNull();
    });

    it('preserves answerKeys & scanQueue in JSON backup/restore round-trip and supports v1 backups', async () => {
      const preset = DEFAULT_GRADING_PRESETS[0];
      const cls = await createClass({
        gradeLevel: 9,
        section: 'Acacia',
        subject: 'English',
        schoolYear: '2025-2026',
        gradingProfileId: preset.id,
        currentQuarter: 2,
      });

      const ak = await createAnswerKey({
        classId: cls.id,
        quarter: 2,
        title: 'Q2 Summative Key',
        items: [{ number: 1, type: 'mcq4', correctAnswer: 'C', points: 2 }],
      });

      const scan = await enqueueScanItem({
        classId: cls.id,
        answerKeyId: ak.id,
        imageDataUrl: 'data:image/png;base64,AA==',
        answers: [
          {
            itemNumber: 1,
            detectedAnswer: 'C',
            selectedAnswer: 'C',
            confidence: 0.9,
            flagged: false,
            isCorrect: true,
            pointsEarned: 2,
            maxPoints: 2,
          },
        ],
        totalScore: 2,
        maxScore: 2,
        flaggedCount: 0,
      });

      const payload = await createBackupPayload();
      const rawJson = JSON.stringify(payload);
      const validated = parseAndValidateBackup(rawJson);
      expect(validated.ok).toBe(true);
      if (!validated.ok) return;

      expect(validated.summary.answerKeys).toBe(1);
      expect(validated.summary.scanQueue).toBe(1);

      await clearAllLocalData();
      expect(await db.answerKeys.count()).toBe(0);
      expect(await db.scanQueue.count()).toBe(0);

      const restored = await restoreBackup(validated.backup, 'replace');
      expect(restored.answerKeys).toBe(1);
      expect(restored.scanQueue).toBe(1);
      expect((await db.answerKeys.get(ak.id))?.title).toBe('Q2 Summative Key');
      expect((await db.scanQueue.get(scan.id))?.totalScore).toBe(2);

      // v1 compatibility: backup JSON without answerKeys / scanQueue fields
      const v1BackupRaw = JSON.stringify({
        app: BACKUP_APP_ID,
        schemaVersion: BACKUP_SCHEMA_VERSION,
        exportedAt: new Date().toISOString(),
        data: {
          schoolProfiles: [],
          appSettings: [],
          gradingProfiles: [],
          classes: [cls],
          students: [],
          assessments: [],
          submissions: [],
        },
      });
      const v1Validated = parseAndValidateBackup(v1BackupRaw);
      expect(v1Validated.ok).toBe(true);
      if (!v1Validated.ok) return;
      expect(v1Validated.summary.answerKeys).toBe(0);
      expect(v1Validated.summary.scanQueue).toBe(0);

      const v1Restored = await restoreBackup(v1Validated.backup, 'replace');
      expect(v1Restored.classes).toBe(1);
      expect(v1Restored.answerKeys).toBe(0);
      expect(v1Restored.scanQueue).toBe(0);
    });
  });

  describe('Multi-shaded, Crossed-out, Invalid Grading & Row Crop Geometry', () => {
    it('detects 2-shaded, 3-shaded, crossed-out + replacement, and crossed-out without replacement', () => {
      const items: AnswerKeyItem[] = [
        { number: 1, type: 'mcq4', correctAnswer: 'A', points: 1 }, // 2 shaded: A, B
        { number: 2, type: 'mcq4', correctAnswer: 'C', points: 2 }, // 3 shaded: A, C, D
        { number: 3, type: 'mcq4', correctAnswer: 'B', points: 2 }, // crossed-out A + clean shade B
        { number: 4, type: 'mcq4', correctAnswer: 'D', points: 1 }, // crossed-out A only (no replacement)
        { number: 5, type: 'short', correctAnswer: 'Manila', points: 2 }, // short answer for crop rect check
      ];
      const ak = makeAnswerKey(items);

      const filled: Record<number, string | string[] | null> = {
        1: ['A', 'B'],
        2: ['A', 'C', 'D'],
        3: ['A', 'B'],
        4: ['A'],
        5: null,
      };

      const { data, width, height } = renderSyntheticOmrBuffer(ak, filled, {
        studentNumber: 14,
        crossedOutMarks: {
          3: 'A',
          4: 'A',
        },
      });

      const analysis = analyzeOmrImageData(data, width, height, ak);
      expect(analysis.fiducialsFound).toBe(true);
      expect(analysis.detectedStudentNumber).toBe(14);
      expect(analysis.status).toBe('needs_review');
      expect(analysis.totalScore).toBe(0);
      expect(analysis.flaggedCount).toBe(5);

      const byNum = new Map(analysis.answers.map((a) => [a.itemNumber, a]));

      // 2 shaded (['A', 'B'])
      expect(byNum.get(1)).toMatchObject({
        flagReason: 'multi_shaded',
        shadedAnswers: ['A', 'B'],
        selectedAnswer: null,
        flagged: true,
        isCorrect: false,
        pointsEarned: 0,
      });

      // 3 shaded (['A', 'C', 'D'])
      expect(byNum.get(2)).toMatchObject({
        flagReason: 'multi_shaded',
        shadedAnswers: ['A', 'C', 'D'],
        selectedAnswer: null,
        flagged: true,
        isCorrect: false,
        pointsEarned: 0,
      });

      // Crossed-out (X on A + clean shade on B) -> 0 pts until teacher confirms suggestion
      expect(byNum.get(3)).toMatchObject({
        flagReason: 'crossed_out',
        crossedOutAnswers: ['A'],
        suggestedAnswer: 'B',
        selectedAnswer: null,
        flagged: true,
        isCorrect: false,
        pointsEarned: 0,
      });

      // Crossed-out with no replacement (X on A only)
      expect(byNum.get(4)).toMatchObject({
        flagReason: 'crossed_out',
        crossedOutAnswers: ['A'],
        suggestedAnswer: null,
        selectedAnswer: null,
        flagged: true,
        isCorrect: false,
        pointsEarned: 0,
      });

      // computeItemRowCropRect returns valid in-bounds { sx, sy, sw, sh }
      const layout = computeOmrLayout(ak);
      const targetW = 1200;
      const targetH = 1697;
      for (const itemLayout of layout.items) {
        const rect = computeItemRowCropRect(
          itemLayout,
          analysis.detectedQuad,
          targetW,
          targetH,
        );
        expect(rect.sx).toBeGreaterThanOrEqual(0);
        expect(rect.sy).toBeGreaterThanOrEqual(0);
        expect(rect.sw).toBeGreaterThanOrEqual(1);
        expect(rect.sh).toBeGreaterThanOrEqual(1);
        expect(rect.sx + rect.sw).toBeLessThanOrEqual(targetW);
        expect(rect.sy + rect.sh).toBeLessThanOrEqual(targetH);
      }
    });

    it('treats INVALID_OMR_ANSWER as unflagged, incorrect, and 0 points in gradeScannedAnswers', () => {
      const items: AnswerKeyItem[] = [
        { number: 1, type: 'mcq4', correctAnswer: 'A', points: 2 },
        { number: 2, type: 'short', correctAnswer: INVALID_OMR_ANSWER, points: 3 },
      ];
      const ak = makeAnswerKey(items);

      const details: ScannedAnswerDetail[] = [
        {
          itemNumber: 1,
          detectedAnswer: 'MULTI',
          selectedAnswer: INVALID_OMR_ANSWER,
          confidence: 1,
          flagged: false,
          isCorrect: false,
          pointsEarned: 0,
          maxPoints: 2,
        },
        {
          itemNumber: 2,
          detectedAnswer: null,
          selectedAnswer: INVALID_OMR_ANSWER,
          confidence: 1,
          flagged: false,
          isCorrect: false,
          pointsEarned: 0,
          maxPoints: 3,
        },
      ];

      const graded = gradeScannedAnswers(details, ak);
      expect(graded.totalScore).toBe(0);
      expect(graded.maxScore).toBe(5);
      expect(graded.flaggedCount).toBe(0);
      for (const ans of graded.answers) {
        expect(ans.selectedAnswer).toBe(INVALID_OMR_ANSWER);
        expect(ans.isCorrect).toBe(false);
        expect(ans.pointsEarned).toBe(0);
        expect(ans.flagged).toBe(false);
      }
    });
  });

  describe('Manual Letter Entry & Manual Queue Sync', () => {
    it('builds empty unflagged manual answers sorted by item number', () => {
      const ak = makeAnswerKey([
        { number: 3, type: 'tf', correctAnswer: 'T', points: 2 },
        { number: 1, type: 'mcq4', correctAnswer: 'A', points: 1 },
        { number: 2, type: 'short', correctAnswer: 'Manila', points: 3 },
      ]);

      const empty = buildEmptyManualAnswers(ak);
      expect(empty).toEqual([
        {
          itemNumber: 1,
          detectedAnswer: null,
          selectedAnswer: null,
          confidence: 1,
          flagged: false,
          isCorrect: false,
          pointsEarned: 0,
          maxPoints: 1,
        },
        {
          itemNumber: 2,
          detectedAnswer: null,
          selectedAnswer: null,
          confidence: 1,
          flagged: false,
          isCorrect: false,
          pointsEarned: 0,
          maxPoints: 3,
        },
        {
          itemNumber: 3,
          detectedAnswer: null,
          selectedAnswer: null,
          confidence: 1,
          flagged: false,
          isCorrect: false,
          pointsEarned: 0,
          maxPoints: 2,
        },
      ]);
    });

    it('parses compact, numbered, and delimited mixed/short manual answer strings accurately', () => {
      // Compact "ABCD-X"
      const akCompact = makeAnswerKey([
        { number: 1, type: 'mcq4', correctAnswer: 'A', points: 1 },
        { number: 2, type: 'mcq4', correctAnswer: 'B', points: 1 },
        { number: 3, type: 'mcq4', correctAnswer: 'C', points: 1 },
        { number: 4, type: 'mcq4', correctAnswer: 'D', points: 1 },
        { number: 5, type: 'mcq4', correctAnswer: 'A', points: 1 },
        { number: 6, type: 'mcq4', correctAnswer: 'B', points: 1 },
      ]);
      const compactParsed = parseManualAnswerString('ABCD-X', akCompact);
      expect(compactParsed.map((a) => a.selectedAnswer)).toEqual([
        'A',
        'B',
        'C',
        'D',
        null,
        INVALID_OMR_ANSWER,
      ]);
      expect(compactParsed.every((a) => !a.flagged)).toBe(true);
      expect(compactParsed.map((a) => a.pointsEarned)).toEqual([1, 1, 1, 1, 0, 0]);

      // Numbered "1. A 2. B 3. T" (with omitted item 4 left null & unflagged)
      const akNumbered = makeAnswerKey([
        { number: 1, type: 'mcq4', correctAnswer: 'A', points: 1 },
        { number: 2, type: 'mcq4', correctAnswer: 'B', points: 1 },
        { number: 3, type: 'tf', correctAnswer: 'T', points: 2 },
        { number: 4, type: 'mcq4', correctAnswer: 'C', points: 1 },
      ]);
      const numberedParsed = parseManualAnswerString('1. A 2. B 3. T', akNumbered);
      expect(numberedParsed.map((a) => a.selectedAnswer)).toEqual(['A', 'B', 'T', null]);
      expect(numberedParsed.every((a) => !a.flagged)).toBe(true);
      expect(numberedParsed.reduce((sum, a) => sum + a.pointsEarned, 0)).toBe(4);

      // Delimited mixed/short answers (comma/semicolon/newline with multi-word short answer)
      const akMixed = makeAnswerKey(
        [
          { number: 1, type: 'mcq5', correctAnswer: 'E', points: 1 },
          { number: 2, type: 'tf', correctAnswer: 'F', points: 1 },
          { number: 3, type: 'short', correctAnswer: 'Carbon Dioxide', points: 3 },
          { number: 4, type: 'mcq4', correctAnswer: 'B', points: 1 },
          { number: 5, type: 'mcq4', correctAnswer: 'C', points: 1 },
        ],
        { choiceCount: 5 },
      );
      const mixedParsed = parseManualAnswerString(
        'e; false, carbon dioxide\n-, X',
        akMixed,
      );
      expect(mixedParsed.map((a) => a.selectedAnswer)).toEqual([
        'E',
        'F',
        'carbon dioxide',
        null,
        INVALID_OMR_ANSWER,
      ]);
      expect(mixedParsed.every((a) => !a.flagged)).toBe(true);
      expect(mixedParsed.map((a) => a.isCorrect)).toEqual([true, true, true, false, false]);
      expect(mixedParsed.reduce((sum, a) => sum + a.pointsEarned, 0)).toBe(5);
    });

    it('enqueues manual scan items with empty imageDataUrl and syncs scanMethod: "manual" to Class Record', async () => {
      const preset = DEFAULT_GRADING_PRESETS[0];
      const cls = await createClass({
        gradeLevel: 10,
        section: 'Rizal',
        subject: 'Mathematics',
        schoolYear: '2025-2026',
        gradingProfileId: preset.id,
        currentQuarter: 1,
      });

      const student = await addStudent({
        classId: cls.id,
        lastName: 'Santos',
        firstName: 'Ana',
        gender: 'F',
        studentNumber: 3,
      });

      const assessment = await createAssessment({
        classId: cls.id,
        quarter: 1,
        categoryId: preset.categories[0].id,
        title: 'Manual Entry Quiz',
        date: '2026-07-01',
        totalPoints: 4,
      });

      const ak = await createAnswerKey({
        classId: cls.id,
        assessmentId: assessment.id,
        quarter: 1,
        title: 'Manual Quiz Key',
        items: [
          { number: 1, type: 'mcq4', correctAnswer: 'A', points: 1 },
          { number: 2, type: 'mcq4', correctAnswer: 'B', points: 1 },
          { number: 3, type: 'tf', correctAnswer: 'T', points: 2 },
        ],
      });

      const parsedAnswers = parseManualAnswerString('ABT', ak);
      const graded = gradeScannedAnswers(parsedAnswers, ak);

      const manualQueueItem = await enqueueScanItem({
        classId: cls.id,
        answerKeyId: ak.id,
        assessmentId: assessment.id,
        studentId: student.id,
        detectedStudentNumber: student.studentNumber,
        entryMode: 'manual',
        imageDataUrl: '',
        answers: graded.answers,
        totalScore: graded.totalScore,
        maxScore: graded.maxScore,
        flaggedCount: graded.flaggedCount,
      });

      expect(manualQueueItem.entryMode).toBe('manual');
      expect(manualQueueItem.imageDataUrl).toBe('');
      expect(manualQueueItem.status).toBe('graded');
      expect(manualQueueItem.totalScore).toBe(4);

      const { scanItem: syncedScan, submission } = await syncScanItemToClassRecord(
        manualQueueItem.id,
        student.id,
        assessment.id,
      );

      expect(syncedScan.status).toBe('synced');
      expect(syncedScan.syncedAt).not.toBeNull();
      expect(submission.score).toBe(4);
      expect(submission.status).toBe('graded');
      expect(submission.scanMethod).toBe('manual');

      const storedSub = await db.submissions
        .where('[assessmentId+studentId]')
        .equals([assessment.id, student.id])
        .first();
      expect(storedSub?.scanMethod).toBe('manual');
    });
  });
});
