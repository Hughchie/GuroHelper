import 'fake-indexeddb/auto';
import ExcelJS from 'exceljs';
import { beforeEach, describe, expect, it } from 'vitest';
import { clearAllLocalData, db } from '../../../db/database';
import {
  addStudent,
  createAssessment,
  createClass,
  createGradingProfile,
  getOrInitSettings,
  saveSchoolProfile,
  updateSettings,
  upsertSubmission,
} from '../../../db/repositories';
import { computeStudentFinalSummary, computeStudentQuarterGrade } from '../../grading';
import { DEFAULT_GRADING_PRESETS } from '../../grading/presets';
import JSZip from 'jszip';
import {
  buildDepEdWorkbook,
  buildExportFilename,
  buildSectionAllZipFilename,
  buildSectionFinalSummaryFilename,
  buildSectionFinalSummaryWorkbook,
  buildSectionTermFilename,
  buildSectionTermWorkbook,
  colIndexToLetter,
  convertFormulaExpressionToExcel,
  createBackupPayload,
  generateDepEdXlsxBuffer,
  generateSectionAllGradesZipBlob,
  loadClassExportData,
  loadSectionExportData,
  parseAndValidateBackup,
  restoreBackup,
} from '../index';
import type { Quarter } from '../../../types/models';

function getFormulaValue(cell: ExcelJS.Cell): { formula: string; result: unknown } {
  const val = cell.value as { formula?: string; result?: unknown } | null;
  return {
    formula: val?.formula ?? '',
    result: val?.result,
  };
}

describe('Phase 2: DepEd .xlsx Exporter & JSON Backup/Restore', () => {
  beforeEach(async () => {
    await clearAllLocalData();
  });

  it('converts column indices and formula expressions accurately', () => {
    expect(colIndexToLetter(1)).toBe('A');
    expect(colIndexToLetter(26)).toBe('Z');
    expect(colIndexToLetter(27)).toBe('AA');
    expect(colIndexToLetter(52)).toBe('AZ');

    const converted = convertFormulaExpressionToExcel('(WW * 0.3) + (pt * 0.5) + (QA * 0.2)', {
      WW: 'F12',
      PT: 'K12',
      QA: 'O12',
    });
    expect(converted).toBe(
      '(IF(ISNUMBER(F12),F12,0) * 0.3) + (IF(ISNUMBER(K12),K12,0) * 0.5) + (IF(ISNUMBER(O12),O12,0) * 0.2)',
    );
  });

  it('builds a full DepEd .xlsx workbook with Q1-Q4, Summary, Transmutation, Male/Female sorting, and live formulas', async () => {
    await saveSchoolProfile({
      region: 'Region IV-A (CALABARZON)',
      division: 'Division of Laguna',
      schoolName: 'San Jose National High School',
      schoolId: '301234',
      schoolYear: '2025-2026',
      teacherName: 'Maria Clara Santos',
    });

    const preset = DEFAULT_GRADING_PRESETS[0]; // 30/50/20
    const cls = await createClass({
      gradeLevel: 7,
      section: 'Narra',
      subject: 'English',
      schoolYear: '2025-2026',
      gradingProfileId: preset.id,
      currentQuarter: 1,
    });

    expect(buildExportFilename(cls)).toBe('GuroHelper_Grade7-Narra_English_2025-2026.xlsx');

    // Add out of alphabetical order to verify sorting
    const mZebra = await addStudent({
      classId: cls.id,
      lastName: 'Zuniga',
      firstName: 'Carlos',
      middleInitial: 'B',
      gender: 'M',
      lrn: '100000000002',
    });
    const mAlpha = await addStudent({
      classId: cls.id,
      lastName: 'Alvarez',
      firstName: 'Mateo',
      middleInitial: 'A',
      gender: 'M',
      lrn: '100000000001',
    });
    const fFemale = await addStudent({
      classId: cls.id,
      lastName: 'Bautista',
      firstName: 'Elena',
      middleInitial: 'C',
      gender: 'F',
      lrn: '100000000003',
    });

    // Q1 has 2 WW, 1 PT, 1 QA; Q2-Q4 have 1 WW, 1 PT, 1 QA (testing dynamic column letters across quarters)
    const q1Ww1 = await createAssessment({
      classId: cls.id,
      quarter: 1,
      categoryId: 'ww',
      title: 'WW #1',
      date: '2025-07-10',
      totalPoints: 20,
    });
    const q1Ww2 = await createAssessment({
      classId: cls.id,
      quarter: 1,
      categoryId: 'ww',
      title: 'WW #2',
      date: '2025-07-15',
      totalPoints: 30,
    });
    const q1Pt1 = await createAssessment({
      classId: cls.id,
      quarter: 1,
      categoryId: 'pt',
      title: 'PT #1',
      date: '2025-07-20',
      totalPoints: 50,
    });
    const q1Qa1 = await createAssessment({
      classId: cls.id,
      quarter: 1,
      categoryId: 'qa',
      title: 'QA #1',
      date: '2025-07-30',
      totalPoints: 50,
    });

    // Alvarez: perfect/high passing, WW2 excused (EX)
    await upsertSubmission({ assessmentId: q1Ww1.id, studentId: mAlpha.id, score: 18, status: 'graded' });
    await upsertSubmission({ assessmentId: q1Ww2.id, studentId: mAlpha.id, score: null, status: 'excused' });
    await upsertSubmission({ assessmentId: q1Pt1.id, studentId: mAlpha.id, score: 45, status: 'graded' });
    await upsertSubmission({ assessmentId: q1Qa1.id, studentId: mAlpha.id, score: 45, status: 'graded' });

    // Zuniga: failing scores
    await upsertSubmission({ assessmentId: q1Ww1.id, studentId: mZebra.id, score: 5, status: 'graded' });
    await upsertSubmission({ assessmentId: q1Ww2.id, studentId: mZebra.id, score: 8, status: 'graded' });
    await upsertSubmission({ assessmentId: q1Pt1.id, studentId: mZebra.id, score: 15, status: 'graded' });
    await upsertSubmission({ assessmentId: q1Qa1.id, studentId: mZebra.id, score: 15, status: 'graded' });

    // Bautista: complete Q1-Q4 to verify Final Grade & PASSED remark
    await upsertSubmission({ assessmentId: q1Ww1.id, studentId: fFemale.id, score: 16, status: 'graded' });
    await upsertSubmission({ assessmentId: q1Ww2.id, studentId: fFemale.id, score: 24, status: 'graded' });
    await upsertSubmission({ assessmentId: q1Pt1.id, studentId: fFemale.id, score: 40, status: 'graded' });
    await upsertSubmission({ assessmentId: q1Qa1.id, studentId: fFemale.id, score: 40, status: 'graded' });

    for (const q of [2, 3, 4] as Quarter[]) {
      const ww = await createAssessment({
        classId: cls.id,
        quarter: q,
        categoryId: 'ww',
        title: `Q${q} WW`,
        date: `2025-0${q + 6}-10`,
        totalPoints: 20,
      });
      const pt = await createAssessment({
        classId: cls.id,
        quarter: q,
        categoryId: 'pt',
        title: `Q${q} PT`,
        date: `2025-0${q + 6}-15`,
        totalPoints: 40,
      });
      const qa = await createAssessment({
        classId: cls.id,
        quarter: q,
        categoryId: 'qa',
        title: `Q${q} QA`,
        date: `2025-0${q + 6}-25`,
        totalPoints: 50,
      });

      await upsertSubmission({ assessmentId: ww.id, studentId: fFemale.id, score: 18, status: 'graded' });
      await upsertSubmission({ assessmentId: pt.id, studentId: fFemale.id, score: 36, status: 'graded' });
      await upsertSubmission({ assessmentId: qa.id, studentId: fFemale.id, score: 45, status: 'graded' });
    }

    const exportData = await loadClassExportData(cls.id);
    const workbook = await buildDepEdWorkbook(exportData);

    expect(workbook.worksheets.map((s) => s.name)).toEqual([
      'TERM 1',
      'TERM 2',
      'TERM 3',
      'FINAL GRADES',
      'HELPER',
    ]);

    // HELPER sheet: ascending 41 2026 rows (Row 3 = 0..4.67 -> 60, Row 43 = 99.50..100 -> 100)
    const transSheet = workbook.getWorksheet('HELPER')!;
    expect(transSheet.getCell('A3').value).toBe(0);
    expect(transSheet.getCell('C3').value).toBe(60);
    expect(transSheet.getCell('A43').value).toBe(99.5);
    expect(transSheet.getCell('C43').value).toBe(100);

    // Verify TERM 1 header & Male/Female alphabetical sorting
    const q1Sheet = workbook.getWorksheet('TERM 1')!;
    expect(q1Sheet.getCell('B4').value).toBe('San Jose National High School');
    expect(q1Sheet.getCell('B11').value).toBe('MALE (2)');
    expect(q1Sheet.getCell('B12').value).toBe('Alvarez, Mateo A.');
    expect(q1Sheet.getCell('C12').value).toBe('100000000001');
    expect(q1Sheet.getCell('B13').value).toBe('Zuniga, Carlos B.');
    expect(q1Sheet.getCell('B14').value).toBe('FEMALE (1)');
    expect(q1Sheet.getCell('B15').value).toBe('Bautista, Elena C.');

    // Alvarez WW2 is EX; WW Total=18, PS=90.00
    expect(q1Sheet.getCell('E12').value).toBe('EX');
    const alphaWwTotal = getFormulaValue(q1Sheet.getCell('F12'));
    expect(alphaWwTotal.formula).toContain('SUM(D12:E12)');
    expect(alphaWwTotal.result).toBe(18);

    const alphaWwPs = getFormulaValue(q1Sheet.getCell('G12'));
    expect(alphaWwPs.formula).toContain('SUMIF(D12:E12,">=0",D$10:E$10)');
    expect(alphaWwPs.result).toBe(90);

    // Q1 has 3 fixed + 5 WW + 4 PT + 4 QA = 16 cols => Col 17 (Q) Initial, Col 18 (R) Quarterly
    const q1AlphaQg = getFormulaValue(q1Sheet.getCell('R12'));
    expect(q1AlphaQg.formula).toContain('VLOOKUP(');
    expect(q1AlphaQg.formula).toContain('HELPER!$A$3:$C$43');

    const expectedAlphaQ1 = computeStudentQuarterGrade(
      mAlpha.id,
      exportData.assessments.filter((a) => a.quarter === 1),
      exportData.submissions,
      preset,
    );
    expect(q1AlphaQg.result).toBe(expectedAlphaQ1.transmutedGrade);

    // FINAL GRADES sheet references 'TERM 1'!R15 and 'TERM 2'!Q15 accurately!
    const summarySheet = workbook.getWorksheet('FINAL GRADES')!;
    expect(summarySheet.getCell('B12').value).toBe('Bautista, Elena C.');
    expect(getFormulaValue(summarySheet.getCell('D12')).formula).toBe(
      `IF('TERM 1'!R15="","",ROUND('TERM 1'!R15,0))`,
    );
    expect(getFormulaValue(summarySheet.getCell('E12')).formula).toBe(
      `IF('TERM 2'!Q15="","",ROUND('TERM 2'!Q15,0))`,
    );

    const finalCell = getFormulaValue(summarySheet.getCell('G12'));
    expect(finalCell.formula).toBe(
      'IF(COUNT(D12:F12)=3,ROUND((ROUND(D12,0)+ROUND(E12,0)+ROUND(F12,0))/3,0),"")',
    );

    const remarksCell = getFormulaValue(summarySheet.getCell('I12'));
    expect(remarksCell.formula).toBe('IF(G12="","IN PROGRESS",IF(G12>=75,"PASSED","FAILED"))');
    expect(remarksCell.result).toBe('PASSED');

    // Alvarez only has Term 1 -> IN PROGRESS
    expect(getFormulaValue(summarySheet.getCell('I9')).result).toBe('IN PROGRESS');

    // Verify binary .xlsx round-trip
    const buffer = await generateDepEdXlsxBuffer(exportData);
    expect(buffer.byteLength).toBeGreaterThan(5000);
    const reloaded = new ExcelJS.Workbook();
    await reloaded.xlsx.load(buffer);
    expect(reloaded.worksheets.map((s) => s.name)).toEqual([
      'TERM 1',
      'TERM 2',
      'TERM 3',
      'FINAL GRADES',
      'HELPER',
    ]);
  });

  it('supports custom expression and points grading profiles with custom or direct transmutation', async () => {
    const customExprProfile = await createGradingProfile({
      name: 'Custom 4-Cat Expression',
      mode: 'expression',
      categories: [
        { id: 'qz', code: 'QZ', name: 'Quizzes', weight: 25, color: '#0038A8' },
        { id: 'lb', code: 'LB', name: 'Lab Work', weight: 25, color: '#0D9488' },
        { id: 'pr', code: 'PR', name: 'Project', weight: 25, color: '#D97706' },
        { id: 'ex', code: 'EX', name: 'Exam', weight: 25, color: '#7C3AED' },
      ],
      formulaExpression: '(QZ * 0.2) + (LB * 0.3) + (PR * 0.25) + (EX * 0.25)',
      transmutationMode: 'custom',
      customBrackets: [
        { minScore: 90, transmutedGrade: 95 },
        { minScore: 75, transmutedGrade: 85 },
        { minScore: 0, transmutedGrade: 70 },
      ],
      passingGrade: 80,
    });

    const cls = await createClass({
      gradeLevel: 10,
      section: 'Rizal',
      subject: 'ICT',
      schoolYear: '2025-2026',
      gradingProfileId: customExprProfile.id,
      currentQuarter: 1,
    });

    const student = await addStudent({
      classId: cls.id,
      lastName: 'Reyes',
      firstName: 'Sofia',
      gender: 'F',
    });

    const aQz = await createAssessment({
      classId: cls.id,
      quarter: 1,
      categoryId: 'qz',
      title: 'Quiz 1',
      date: '2025-07-05',
      totalPoints: 20,
    });
    const aLb = await createAssessment({
      classId: cls.id,
      quarter: 1,
      categoryId: 'lb',
      title: 'Lab 1',
      date: '2025-07-06',
      totalPoints: 20,
    });
    const aPr = await createAssessment({
      classId: cls.id,
      quarter: 1,
      categoryId: 'pr',
      title: 'Project 1',
      date: '2025-07-07',
      totalPoints: 20,
    });
    const aEx = await createAssessment({
      classId: cls.id,
      quarter: 1,
      categoryId: 'ex',
      title: 'Exam 1',
      date: '2025-07-08',
      totalPoints: 20,
    });

    await upsertSubmission({ assessmentId: aQz.id, studentId: student.id, score: 18, status: 'graded' }); // 90%
    await upsertSubmission({ assessmentId: aLb.id, studentId: student.id, score: 16, status: 'graded' }); // 80%
    await upsertSubmission({ assessmentId: aPr.id, studentId: student.id, score: 16, status: 'graded' }); // 80%
    await upsertSubmission({ assessmentId: aEx.id, studentId: student.id, score: 16, status: 'graded' }); // 80%

    const exportData = await loadClassExportData(cls.id);
    const workbook = await buildDepEdWorkbook(exportData);

    const transSheet = workbook.getWorksheet('HELPER')!;
    expect(transSheet.getCell('E3').value).toBe(0);
    expect(transSheet.getCell('F3').value).toBe(70);
    expect(transSheet.getCell('E5').value).toBe(90);
    expect(transSheet.getCell('F5').value).toBe(95);

    const q1 = workbook.getWorksheet('TERM 1')!;
    // 3 fixed + 4*(1 item + 3 summary) = 19 cols => Initial Grade = col 20 (T), Quarterly Grade = col 21 (U)
    const ig = getFormulaValue(q1.getCell('T12'));
    expect(ig.formula).toContain('IFERROR(ROUND(');
    expect(ig.result).toBe(82); // 90*0.2 + 80*0.3 + 80*0.25 + 80*0.25 = 82

    const qg = getFormulaValue(q1.getCell('U12'));
    expect(qg.formula).toContain('HELPER!$E$3:$F$5');
    expect(qg.result).toBe(85);

    // Also test points + direct transmutation mode
    const pointsProfile = await createGradingProfile({
      name: 'Points Direct',
      mode: 'points',
      categories: [
        { id: 'cw', code: 'CW', name: 'Classwork', weight: 50, color: '#0038A8' },
        { id: 'ex', code: 'EX', name: 'Exam', weight: 50, color: '#D97706' },
      ],
      transmutationMode: 'none',
      passingGrade: 75,
    });
    const pointsExport = {
      ...exportData,
      gradingProfile: pointsProfile,
      assessments: [
        { ...aQz, categoryId: 'cw', totalPoints: 20 },
        { ...aEx, categoryId: 'ex', totalPoints: 80 },
      ],
    };
    const pointsWb = await buildDepEdWorkbook(pointsExport);
    const pointsQ1 = pointsWb.getWorksheet('TERM 1')!;
    // 3 fixed + 2*(1+3) = 11 cols => Col 12 (L) Initial Grade, Col 13 (M) Quarterly Grade
    const pointsQg = getFormulaValue(pointsQ1.getCell('M12'));
    expect(pointsQg.formula).toBe('IF(L12="","",ROUND(L12,2))');
    expect(pointsQg.result).toBe(34);
  });

  it('validates JSON backups and restores identically in replace and merge modes', async () => {
    await saveSchoolProfile({
      region: 'Region VII',
      division: 'Cebu',
      schoolName: 'Mabini Elementary School',
      schoolId: '101010',
      schoolYear: '2025-2026',
      teacherName: 'Jose Rizal',
    });
    await updateSettings({ theme: 'dark', largeText: true });

    const cls1 = await createClass({
      gradeLevel: 4,
      section: 'Mabini',
      subject: 'Math',
      schoolYear: '2025-2026',
      gradingProfileId: DEFAULT_GRADING_PRESETS[1].id,
      currentQuarter: 1,
    });
    const stu1 = await addStudent({
      classId: cls1.id,
      lastName: 'Santos',
      firstName: 'Lia',
      gender: 'F',
    });
    const asm1 = await createAssessment({
      classId: cls1.id,
      quarter: 1,
      categoryId: 'ww',
      title: 'Quiz 1',
      date: '2025-07-12',
      totalPoints: 25,
    });
    await upsertSubmission({
      assessmentId: asm1.id,
      studentId: stu1.id,
      score: 22,
      status: 'graded',
    });

    const backup = await createBackupPayload();
    const rawJson = JSON.stringify(backup);

    const valid = parseAndValidateBackup(rawJson);
    expect(valid.ok).toBe(true);
    if (valid.ok) {
      expect(valid.summary.classes).toBe(1);
      expect(valid.summary.students).toBe(1);
      expect(valid.summary.assessments).toBe(1);
      expect(valid.summary.submissions).toBe(1);
      expect(valid.summary.schoolProfiles).toBe(1);
    }

    // Rejection cases
    expect(parseAndValidateBackup('{not json').ok).toBe(false);
    expect(parseAndValidateBackup(JSON.stringify({ ...backup, app: 'OtherApp' })).ok).toBe(false);
    expect(parseAndValidateBackup(JSON.stringify({ ...backup, schemaVersion: 99 })).ok).toBe(false);
    expect(
      parseAndValidateBackup(
        JSON.stringify({ ...backup, data: { ...backup.data, students: 'bad' } }),
      ).ok,
    ).toBe(false);

    // Clear all local data, then Replace-restore
    await clearAllLocalData();
    expect(await db.classes.count()).toBe(0);

    const replaceResult = await restoreBackup(backup, 'replace');
    expect(replaceResult.classes).toBe(1);
    expect(replaceResult.students).toBe(1);
    expect(replaceResult.assessments).toBe(1);
    expect(replaceResult.submissions).toBe(1);
    expect(replaceResult.restoredSettings.theme).toBe('dark');
    expect(replaceResult.restoredSettings.largeText).toBe(true);
    expect((await getOrInitSettings()).theme).toBe('dark');

    // Merge mode: clear, create a brand-new class, then merge backup -> both classes coexist
    await clearAllLocalData();
    const cls2 = await createClass({
      gradeLevel: 6,
      section: 'Bonifacio',
      subject: 'Science',
      schoolYear: '2025-2026',
      gradingProfileId: DEFAULT_GRADING_PRESETS[1].id,
      currentQuarter: 1,
    });

    const mergeResult = await restoreBackup(backup, 'merge');
    expect(mergeResult.classes).toBe(2);
    const allClasses = await db.classes.filter((c) => c.deletedAt === null).toArray();
    expect(allClasses.map((c) => c.id)).toContain(cls1.id);
    expect(allClasses.map((c) => c.id)).toContain(cls2.id);

    // Sanity check computeStudentFinalSummary import usage
    const finalSum = computeStudentFinalSummary(stu1.id, { 1: 90, 2: null, 3: null }, 75);
    expect(finalSum.remark).toBe('IN PROGRESS');
  });

  it('builds per-term multi-subject section workbooks, final summary workbook, and ZIP bundle', async () => {
    await saveSchoolProfile({
      region: 'Region V',
      division: 'Camarines Sur',
      schoolName: 'Pili Central School',
      schoolId: '112233',
      schoolYear: '2026-2027',
      teacherName: 'Juan Dela Cruz',
    });

    const corePreset = DEFAULT_GRADING_PRESETS[0];
    const gmrcPreset = DEFAULT_GRADING_PRESETS[2];

    const clsFil = await createClass({
      gradeLevel: 2,
      section: 'Hawk',
      subject: 'Filipino',
      schoolYear: '2026-2027',
      gradingProfileId: corePreset.id,
      currentQuarter: 1,
    });
    const clsGmrc = await createClass({
      gradeLevel: 2,
      section: 'Hawk',
      subject: 'GMRC',
      schoolYear: '2026-2027',
      gradingProfileId: gmrcPreset.id,
      currentQuarter: 1,
    });

    const stuFil = await addStudent({
      classId: clsFil.id,
      lastName: 'Santos',
      firstName: 'Ana',
      gender: 'F',
      lrn: '123456789012',
    });
    const stuGmrc = await addStudent({
      classId: clsGmrc.id,
      lastName: 'Santos',
      firstName: 'Ana',
      gender: 'F',
      lrn: '123456789012',
    });

    for (const q of [1, 2, 3] as Quarter[]) {
      const aFil = await createAssessment({
        classId: clsFil.id,
        quarter: q,
        categoryId: 'ww',
        title: `WW${q}`,
        date: '2026-07-10',
        totalPoints: 20,
      });
      await upsertSubmission({
        assessmentId: aFil.id,
        studentId: stuFil.id,
        score: 18,
        status: 'graded',
      });

      const aGmrc = await createAssessment({
        classId: clsGmrc.id,
        quarter: q,
        categoryId: 'ww_cog',
        title: `WW${q}`,
        date: '2026-07-10',
        totalPoints: 10,
      });
      await upsertSubmission({
        assessmentId: aGmrc.id,
        studentId: stuGmrc.id,
        score: 9,
        status: 'graded',
      });
    }

    const sectionData = await loadSectionExportData(clsFil.id);
    expect(sectionData.subjects).toHaveLength(2);
    expect(sectionData.masterStudents).toHaveLength(1);

    const t1Wb = await buildSectionTermWorkbook(sectionData, 1);
    expect(t1Wb.worksheets.map((s) => s.name)).toEqual([
      'INPUT DATA',
      'FILIPINO',
      'GMRC',
      'SUMMARY OF TERM GRADES',
      'HELPER',
    ]);
    expect(t1Wb.getWorksheet('HELPER')!.state).toBe('veryHidden');

    // Dynamic conditional formatting on subject Term Grade & summary sheets (no static red/green fill)
    const filSheet = t1Wb.getWorksheet('FILIPINO')!;
    const qgCell = filSheet.getCell('Q12');
    expect(qgCell.fill).toBeUndefined();
    const filCf = (filSheet as unknown as { conditionalFormattings?: Array<{ rules: Array<{ type: string }> }> }).conditionalFormattings;
    expect(filCf?.length).toBeGreaterThanOrEqual(1);
    expect(filCf?.[0].rules).toHaveLength(2);

    const termSummary = t1Wb.getWorksheet('SUMMARY OF TERM GRADES')!;
    expect(getFormulaValue(termSummary.getCell('D9')).formula).toContain("'FILIPINO'!");
    expect(getFormulaValue(termSummary.getCell('E9')).formula).toContain("'GMRC'!");
    expect(getFormulaValue(termSummary.getCell('F9')).formula).toContain('ROUND(AVERAGE(D9:E9),0)');

    const finalWb = await buildSectionFinalSummaryWorkbook(sectionData);
    expect(finalWb.worksheets.map((s) => s.name)).toEqual([
      'FINAL SUMMARY',
      'FILIPINO',
      'GMRC',
    ]);
    const filFinalSheet = finalWb.getWorksheet('FILIPINO')!;
    expect(getFormulaValue(filFinalSheet.getCell('G9')).formula).toBe(
      'IF(COUNT(D9:F9)=3,ROUND((ROUND(D9,0)+ROUND(E9,0)+ROUND(F9,0))/3,0),"")',
    );

    const zipBlob = await generateSectionAllGradesZipBlob(sectionData);
    const loadedZip = await JSZip.loadAsync(await zipBlob.arrayBuffer());
    const fileNames = Object.keys(loadedZip.files).sort();
    expect(fileNames).toEqual([
      buildSectionFinalSummaryFilename(sectionData),
      buildSectionTermFilename(sectionData, 1),
      buildSectionTermFilename(sectionData, 2),
      buildSectionTermFilename(sectionData, 3),
    ].sort());
    expect(buildSectionAllZipFilename(sectionData)).toBe(
      'GuroHelper_Grade2-Hawk_All_Grades_2026-2027.zip',
    );
  });
});
