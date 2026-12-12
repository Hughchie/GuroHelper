import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { clearAllLocalData, db } from '../../../db/database';
import {
  bulkCreateCompetencies,
  createAssessment,
  createClass,
  createCompetency,
  createLessonPlan,
  duplicateLessonPlan,
  saveSchoolProfile,
  softDeleteCompetency,
  softDeleteLessonPlan,
  updateCompetency,
  updateLessonPlan,
} from '../../../db/repositories';
import { DEFAULT_GRADING_PRESETS } from '../../grading/presets';
import {
  createBackupPayload,
  parseAndValidateBackup,
  restoreBackup,
} from '../../export';
import {
  buildLessonPlanPdfDoc,
  buildLessonPlanPdfFilename,
  getStarterMelcsForClass,
  parseBulkMelcsText,
} from '../index';
import type { Quarter } from '../../../types/models';

describe('Phase 4: Curriculum & Lessons (MELCs, DLL/DLP PDF, Dexie v3, Backup)', () => {
  beforeEach(async () => {
    await clearAllLocalData();
  });

  describe('getStarterMelcsForClass', () => {
    const coreSubjects = [
      'English',
      'Mathematics',
      'Science',
      'Filipino',
      'Araling Panlipunan',
      'EsP',
      'MAPEH',
      'EPP / TLE',
    ];
    const quarters: Quarter[] = [1, 2, 3, 4];

    it('provides 3–4 authentic starter MELCs across Grades 1–10 and Q1–Q4 for all core subjects', () => {
      for (const grade of [1, 4, 7, 10]) {
        for (const subject of coreSubjects) {
          for (const q of quarters) {
            const list = getStarterMelcsForClass(grade, subject, q);
            expect(list.length).toBeGreaterThanOrEqual(3);
            expect(list.length).toBeLessThanOrEqual(4);
            for (const item of list) {
              expect(item.code.trim().length).toBeGreaterThan(2);
              expect(item.title.trim().length).toBeGreaterThan(10);
              expect(item.domain.trim().length).toBeGreaterThan(0);
              expect(item.weekLabel.trim().length).toBeGreaterThan(0);
              // Code includes grade number
              expect(item.code).toContain(String(grade));
            }
          }
        }
      }
    });

    it('adapts codes to grade and quarter and falls back cleanly for custom subjects', () => {
      const g7MathQ2 = getStarterMelcsForClass(7, 'Mathematics', 2);
      expect(g7MathQ2[0].code).toContain('M7');
      expect(g7MathQ2[0].code).toContain('II');

      const custom = getStarterMelcsForClass(8, 'Campus Journalism', 3);
      expect(custom.length).toBe(4);
      expect(custom[0].code).toBe('CAMP8-Q3-01');
      expect(custom[0].title).toContain('Campus Journalism');
    });
  });

  describe('parseBulkMelcsText', () => {
    it('parses pipe-delimited, dash-separated, tab-separated, and plain lines', () => {
      const raw = [
        'M7NS-Ia-1 | Illustrates well-defined sets | Week 1 | Number Sense',
        'M7NS-Ib-1 - Represents absolute value on a number line',
        'M7NS-Ic-1\tPerforms fundamental operations on integers\tWeek 3\tOperations',
        'Solves problems involving real numbers',
        '2. Estimates square roots of whole numbers to the nearest hundredth',
        '',
      ].join('\n');

      const parsed = parseBulkMelcsText(raw, 2);
      expect(parsed).toHaveLength(5);

      expect(parsed[0]).toEqual({
        code: 'M7NS-Ia-1',
        title: 'Illustrates well-defined sets',
        weekLabel: 'Week 1',
        domain: 'Number Sense',
      });
      expect(parsed[1]).toEqual({
        code: 'M7NS-Ib-1',
        title: 'Represents absolute value on a number line',
        weekLabel: '',
        domain: '',
      });
      expect(parsed[2]).toEqual({
        code: 'M7NS-Ic-1',
        title: 'Performs fundamental operations on integers',
        weekLabel: 'Week 3',
        domain: 'Operations',
      });
      expect(parsed[3]).toEqual({
        code: 'MELC-Q2-01',
        title: 'Solves problems involving real numbers',
        weekLabel: '',
        domain: '',
      });
      expect(parsed[4]).toEqual({
        code: 'MELC-Q2-02',
        title: 'Estimates square roots of whole numbers to the nearest hundredth',
        weekLabel: '',
        domain: '',
      });
    });
  });

  describe('lessonPdf (buildLessonPlanPdfDoc & filename)', () => {
    it('builds a valid %PDF- A4 document with multi-page automatic pagination and sanitized filename', async () => {
      const profile = await saveSchoolProfile({
        schoolName: 'Rizal National High School',
        schoolId: '301234',
        region: 'Region IV-A',
        division: 'Rizal',
        schoolYear: '2025-2026',
        teacherName: 'Maria Santos',
      });

      const cls = await createClass({
        gradeLevel: 7,
        section: 'Narra',
        subject: 'Mathematics',
        schoolYear: '2025-2026',
        gradingProfileId: DEFAULT_GRADING_PRESETS[1].id,
      });

      const comp = await createCompetency({
        classId: cls.id,
        quarter: 1,
        code: 'M7NS-Ia-1',
        title: 'Illustrates well-defined sets, subsets, and universal sets.',
        domain: 'Number Sense',
        weekLabel: 'Week 1',
      });

      const longParagraph = Array.from(
        { length: 24 },
        (_, idx) =>
          `Step detail ${idx + 1}: Guide learners through concrete examples using Venn diagrams and set notation while checking misconceptions.`,
      ).join('\n');

      const lesson = await createLessonPlan({
        classId: cls.id,
        quarter: 1,
        planType: 'dll',
        title: 'Introduction to Sets and Venn Diagrams',
        weekLabel: 'Week 1',
        teachingDate: '2025-07-14',
        competencyIds: [comp.id],
        contentStandards: 'The learner demonstrates understanding of key concepts of sets.',
        performanceStandards: 'The learner is able to formulate challenging situations involving sets.',
        learningObjectives: '• Define and illustrate well-defined sets.',
        contentTopic: 'Sets and Set Notation',
        learningResources: 'DepEd Grade 7 Math LM pp. 1–10',
        procedures: {
          review: 'Quick oral review on grouping objects.',
          motivation: 'Sort classroom supplies into categories.',
          presentation: longParagraph,
          discussion: longParagraph,
          application: 'Pair work on Venn diagram stations.',
          generalization: 'Ask learners what makes a set well-defined.',
          evaluation: '5-item formative check.',
          assignment: 'List 3 well-defined sets found at home.',
        },
        remarks: '85% of learners met mastery.',
        reflection: 'Visual manipulatives improved engagement.',
        status: 'ready',
      });

      const filename = buildLessonPlanPdfFilename({
        lessonPlan: lesson,
        classSection: cls,
        schoolProfile: profile,
        competencies: [comp],
      });
      expect(filename).toBe('GuroHelper_DLL_Grade7-Narra_Q1_Week1.pdf');

      const doc = buildLessonPlanPdfDoc({
        lessonPlan: lesson,
        classSection: cls,
        schoolProfile: profile,
        competencies: [comp],
      });

      expect(doc.getNumberOfPages()).toBeGreaterThanOrEqual(2);
      const pdfBytes = new Uint8Array(doc.output('arraybuffer'));
      const header = String.fromCharCode(...pdfBytes.slice(0, 5));
      expect(header).toBe('%PDF-');
    });
  });

  describe('Dexie v3 CRUD & JSON backup/restore round-trip', () => {
    it('supports competency and lessonPlan CRUD, bulkCreate dedupe, duplicate, softDelete, and clearAllLocalData', async () => {
      const cls = await createClass({
        gradeLevel: 8,
        section: 'Molave',
        subject: 'English',
        schoolYear: '2025-2026',
        gradingProfileId: DEFAULT_GRADING_PRESETS[0].id,
      });

      const asm = await createAssessment({
        classId: cls.id,
        quarter: 1,
        categoryId: 'ww',
        title: 'WW #1: Context Clues',
        date: '2025-07-15',
        totalPoints: 20,
      });

      const single = await createCompetency({
        classId: cls.id,
        quarter: 1,
        code: 'EN8V-If-6',
        title: 'Determine the meaning of words and expressions that reflect local culture',
        domain: 'Vocabulary',
        weekLabel: 'Week 1',
      });
      expect(single.status).toBe('planned');
      expect(single.orderIndex).toBe(0);

      // bulkCreate with skipDuplicateCodes
      const bulk = await bulkCreateCompetencies(
        cls.id,
        1,
        [
          { code: 'en8v-if-6', title: 'Duplicate code in different case' },
          {
            code: 'EN8G-Ia-7',
            title: 'Use parallel structures',
            domain: 'Grammar',
            weekLabel: 'Week 2',
          },
        ],
        { skipDuplicateCodes: true },
      );
      expect(bulk).toHaveLength(1);
      expect(bulk[0].code).toBe('EN8G-Ia-7');
      expect(bulk[0].orderIndex).toBe(1);

      const updatedComp = await updateCompetency(single.id, {
        status: 'assessed',
        linkedAssessmentIds: [asm.id],
      });
      expect(updatedComp.status).toBe('assessed');
      expect(updatedComp.linkedAssessmentIds).toEqual([asm.id]);

      const plan = await createLessonPlan({
        classId: cls.id,
        quarter: 1,
        planType: 'dlp',
        title: 'Context Clues Lesson',
        competencyIds: [single.id],
        status: 'ready',
      });
      expect(plan.planType).toBe('dlp');

      const updatedPlan = await updateLessonPlan(plan.id, {
        remarks: 'Completed on schedule',
        procedures: { ...plan.procedures, evaluation: '10-item quiz' },
      });
      expect(updatedPlan.remarks).toBe('Completed on schedule');
      expect(updatedPlan.procedures.evaluation).toBe('10-item quiz');

      const copy = await duplicateLessonPlan(plan.id);
      expect(copy.id).not.toBe(plan.id);
      expect(copy.title).toBe('Context Clues Lesson (Copy)');
      expect(copy.status).toBe('draft');

      await softDeleteCompetency(bulk[0].id);
      await softDeleteLessonPlan(copy.id);

      const activeComps = await db.competencies
        .filter((c) => c.deletedAt === null)
        .toArray();
      const activePlans = await db.lessonPlans
        .filter((lp) => lp.deletedAt === null)
        .toArray();
      expect(activeComps).toHaveLength(1);
      expect(activePlans).toHaveLength(1);

      await clearAllLocalData();
      expect(await db.competencies.count()).toBe(0);
      expect(await db.lessonPlans.count()).toBe(0);
    });

    it('round-trips competencies & lessonPlans in JSON backup (merge & replace) and accepts v1 backups without them', async () => {
      const cls = await createClass({
        gradeLevel: 9,
        section: 'Acacia',
        subject: 'Science',
        schoolYear: '2025-2026',
        gradingProfileId: DEFAULT_GRADING_PRESETS[1].id,
      });

      const comp = await createCompetency({
        classId: cls.id,
        quarter: 1,
        code: 'S9LT-Ia-b-26',
        title: 'Explain how the respiratory and circulatory systems work together',
      });

      const plan = await createLessonPlan({
        classId: cls.id,
        quarter: 1,
        planType: 'dll',
        title: 'Respiratory & Circulatory Systems',
        competencyIds: [comp.id],
      });

      const backup = await createBackupPayload();
      const validation = parseAndValidateBackup(JSON.stringify(backup));
      expect(validation.ok).toBe(true);
      if (!validation.ok) return;

      expect(validation.summary.competencies).toBe(1);
      expect(validation.summary.lessonPlans).toBe(1);

      // Replace mode on fresh DB
      await clearAllLocalData();
      const replaceRes = await restoreBackup(validation.backup, 'replace');
      expect(replaceRes.competencies).toBe(1);
      expect(replaceRes.lessonPlans).toBe(1);
      expect((await db.competencies.get(comp.id))?.code).toBe('S9LT-Ia-b-26');
      expect((await db.lessonPlans.get(plan.id))?.title).toBe(
        'Respiratory & Circulatory Systems',
      );

      // Merge mode with an extra record
      const extraComp = await createCompetency({
        classId: cls.id,
        quarter: 2,
        code: 'S9MT-IIa-13',
        title: 'Explain the formation of ionic and covalent bonds',
      });
      const mergeRes = await restoreBackup(validation.backup, 'merge');
      expect(mergeRes.competencies).toBe(2);
      expect(mergeRes.lessonPlans).toBe(1);
      expect(await db.competencies.get(extraComp.id)).toBeDefined();

      // Older v1 backup compatibility (no competencies or lessonPlans properties)
      const legacyJson = JSON.stringify({
        app: backup.app,
        schemaVersion: backup.schemaVersion,
        exportedAt: backup.exportedAt,
        data: {
          schoolProfiles: backup.data.schoolProfiles,
          appSettings: backup.data.appSettings,
          gradingProfiles: backup.data.gradingProfiles,
          classes: backup.data.classes,
          students: backup.data.students,
          assessments: backup.data.assessments,
          submissions: backup.data.submissions,
        },
      });
      const legacyParsed = parseAndValidateBackup(legacyJson);
      expect(legacyParsed.ok).toBe(true);
      if (!legacyParsed.ok) return;
      expect(legacyParsed.summary.competencies).toBe(0);
      expect(legacyParsed.summary.lessonPlans).toBe(0);

      const legacyRestore = await restoreBackup(legacyParsed.backup, 'replace');
      expect(legacyRestore.competencies).toBe(0);
      expect(legacyRestore.lessonPlans).toBe(0);
      expect(await db.competencies.count()).toBe(0);
      expect(await db.lessonPlans.count()).toBe(0);
    });
  });
});
