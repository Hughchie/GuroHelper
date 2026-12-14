import type ExcelJS from 'exceljs';
import JSZip from 'jszip';
import { NON_AFFILIATION_DISCLAIMER } from '../../content/legal';
import { db } from '../../db/database';
import { updateSettings } from '../../db/repositories';
import {
  computeStudentFinalSummary,
  computeStudentQuarterGrade,
  getGradeDescriptor,
} from '../grading';
import {
  applyHeaderBlock,
  buildQuarterSheet,
  buildTransmutationSheet,
  colIndexToLetter,
  COLORS,
  formatStudentDisplayName,
  getExcelJS,
  sanitizeFilenamePart,
  sortStudentsAlphabetically,
  THIN_BORDER,
  type DepEdExportData,
  type ExportWorkbookResult,
  type QuarterSheetMeta,
} from './depedExcel';
import { saveOrShareFile } from './fileDownload';
import type {
  Assessment,
  ClassSection,
  GradingProfile,
  Quarter,
  SchoolProfile,
  Student,
  Submission,
} from '../../types/models';

const QUARTERS: Quarter[] = [1, 2, 3];
const XLSX_MIME =
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const ZIP_MIME = 'application/zip';

export interface SectionSubjectExportData {
  classSection: ClassSection;
  gradingProfile: GradingProfile;
  students: Student[];
  assessments: Assessment[];
  submissions: Submission[];
  sheetName: string;
}

export interface SectionExportData {
  schoolProfile: SchoolProfile | null;
  gradeLevel: number;
  section: string;
  schoolYear: string;
  masterStudents: Student[];
  /** Maps `${subjectClassId}:${studentIdentityKey}` -> subject-specific Student.id */
  subjectStudentIdMap: Map<string, string>;
  subjects: SectionSubjectExportData[];
}

export function getStudentIdentityKey(student: Student): string {
  const lrn = student.lrn.trim().toLowerCase();
  if (lrn.length > 0) {
    return `lrn:${lrn}`;
  }
  const ln = student.lastName.trim().toLowerCase();
  const fn = student.firstName.trim().toLowerCase();
  const mi = student.middleInitial.trim().toLowerCase().replace(/\.$/, '');
  return `name:${ln}|${fn}|${mi}`;
}

export function sanitizeExcelSheetName(
  rawName: string,
  usedNames: Set<string>,
): string {
  const cleaned = rawName
    .trim()
    .toUpperCase()
    .replace(/[\\/?*[\]:']/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const base = (cleaned || 'SUBJECT').slice(0, 31).trim();

  if (!usedNames.has(base)) {
    usedNames.add(base);
    return base;
  }

  let counter = 2;
  while (true) {
    const suffix = ` (${counter})`;
    const candidate = `${base.slice(0, 31 - suffix.length).trim()}${suffix}`;
    if (!usedNames.has(candidate)) {
      usedNames.add(candidate);
      return candidate;
    }
    counter++;
  }
}

function escapeSheetRef(sheetName: string): string {
  return `'${sheetName.replace(/'/g, "''")}'`;
}

export function buildSectionTermFilename(
  data: Pick<SectionExportData, 'gradeLevel' | 'section' | 'schoolYear'>,
  term: Quarter,
): string {
  const gradeSection = sanitizeFilenamePart(
    `Grade${data.gradeLevel}-${data.section}`,
  );
  const sy = sanitizeFilenamePart(data.schoolYear || 'SY');
  return `GuroHelper_${gradeSection}_Term${term}_${sy}.xlsx`;
}

export function buildSectionFinalSummaryFilename(
  data: Pick<SectionExportData, 'gradeLevel' | 'section' | 'schoolYear'>,
): string {
  const gradeSection = sanitizeFilenamePart(
    `Grade${data.gradeLevel}-${data.section}`,
  );
  const sy = sanitizeFilenamePart(data.schoolYear || 'SY');
  return `GuroHelper_${gradeSection}_Final_Summary_T1-T3_${sy}.xlsx`;
}

export function buildSectionAllZipFilename(
  data: Pick<SectionExportData, 'gradeLevel' | 'section' | 'schoolYear'>,
): string {
  const gradeSection = sanitizeFilenamePart(
    `Grade${data.gradeLevel}-${data.section}`,
  );
  const sy = sanitizeFilenamePart(data.schoolYear || 'SY');
  return `GuroHelper_${gradeSection}_All_Grades_${sy}.zip`;
}

/**
 * Loads all subjects, students, assessments, and submissions for the entire section
 * matching the given classId's gradeLevel, section, and schoolYear.
 */
export async function loadSectionExportData(
  classId: string,
): Promise<SectionExportData> {
  const anchorClass = await db.classes.get(classId);
  if (!anchorClass || anchorClass.deletedAt !== null) {
    throw new Error(`Class "${classId}" was not found or has been deleted.`);
  }

  const [schoolProfile, allProfiles, allClasses] = await Promise.all([
    db.schoolProfiles.filter((p) => p.deletedAt === null).first(),
    db.gradingProfiles.filter((p) => p.deletedAt === null).toArray(),
    db.classes.filter((c) => c.deletedAt === null).toArray(),
  ]);

  const normSection = anchorClass.section.trim().toLowerCase();
  const normSy = anchorClass.schoolYear.trim().toLowerCase();

  const sectionClasses = allClasses
    .filter(
      (c) =>
        c.gradeLevel === anchorClass.gradeLevel &&
        c.section.trim().toLowerCase() === normSection &&
        c.schoolYear.trim().toLowerCase() === normSy,
    )
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));

  const targetClasses = sectionClasses.length > 0 ? sectionClasses : [anchorClass];
  const classIds = targetClasses.map((c) => c.id);

  const [allStudents, allAssessments] = await Promise.all([
    db.students
      .where('classId')
      .anyOf(classIds)
      .filter((s) => s.deletedAt === null)
      .toArray(),
    db.assessments
      .where('classId')
      .anyOf(classIds)
      .filter((a) => a.deletedAt === null)
      .toArray(),
  ]);

  const assessmentIds = allAssessments.map((a) => a.id);
  const allSubmissions =
    assessmentIds.length > 0
      ? await db.submissions
          .where('assessmentId')
          .anyOf(assessmentIds)
          .filter((s) => s.deletedAt === null)
          .toArray()
      : [];

  const masterByKey = new Map<string, Student>();
  const subjectStudentIdMap = new Map<string, string>();

  for (const stu of allStudents) {
    const key = getStudentIdentityKey(stu);
    if (!masterByKey.has(key)) {
      masterByKey.set(key, stu);
    } else {
      const existing = masterByKey.get(key)!;
      if (!existing.lrn && stu.lrn) {
        masterByKey.set(key, { ...existing, lrn: stu.lrn });
      }
    }
    subjectStudentIdMap.set(`${stu.classId}:${key}`, stu.id);
  }

  const masterStudents = sortStudentsAlphabetically(Array.from(masterByKey.values()));

  const usedSheetNames = new Set<string>([
    'INPUT DATA',
    'SUMMARY OF TERM GRADES',
    'FINAL SUMMARY',
    'HELPER',
  ]);

  const subjects: SectionSubjectExportData[] = targetClasses.map((cls) => {
    const profile =
      allProfiles.find((p) => p.id === cls.gradingProfileId) ?? allProfiles[0];
    if (!profile) {
      throw new Error(`No grading profile available for subject "${cls.subject}".`);
    }
    const clsAssessments = allAssessments.filter((a) => a.classId === cls.id);
    const clsAssessmentIds = new Set(clsAssessments.map((a) => a.id));
    const clsSubmissions = allSubmissions.filter((sub) =>
      clsAssessmentIds.has(sub.assessmentId),
    );
    const clsStudents = allStudents.filter((s) => s.classId === cls.id);
    const sheetName = sanitizeExcelSheetName(
      cls.subject || cls.name,
      usedSheetNames,
    );

    return {
      classSection: cls,
      gradingProfile: profile,
      students: clsStudents,
      assessments: clsAssessments,
      submissions: clsSubmissions,
      sheetName,
    };
  });

  return {
    schoolProfile: schoolProfile ?? null,
    gradeLevel: anchorClass.gradeLevel,
    section: anchorClass.section,
    schoolYear: anchorClass.schoolYear,
    masterStudents,
    subjectStudentIdMap,
    subjects,
  };
}

function getSectionHeaderData(data: SectionExportData): DepEdExportData {
  const firstSubject = data.subjects[0];
  return {
    schoolProfile: data.schoolProfile,
    classSection: {
      ...firstSubject.classSection,
      subject: `All Subjects (${data.subjects.length})`,
    },
    gradingProfile: firstSubject.gradingProfile,
    students: data.masterStudents,
    assessments: [],
    submissions: [],
  };
}

function buildInputDataSheet(
  workbook: ExcelJS.Workbook,
  data: SectionExportData,
  termLabel: string,
  maleStudents: Student[],
  femaleStudents: Student[],
): void {
  const sheet = workbook.addWorksheet('INPUT DATA');
  const totalCols = 5;

  sheet.getColumn(1).width = 6;
  sheet.getColumn(2).width = 32;
  sheet.getColumn(3).width = 18;
  sheet.getColumn(4).width = 12;
  sheet.getColumn(5).width = 32;

  applyHeaderBlock(
    sheet,
    totalCols,
    `INPUT DATA SHEET — ${termLabel}`,
    getSectionHeaderData(data),
  );

  const headers = ['No.', "LEARNERS' NAMES", 'LRN', 'GENDER', 'INCLUDED SUBJECTS'];
  sheet.getRow(7).height = 24;
  headers.forEach((h, idx) => {
    const cell = sheet.getCell(7, idx + 1);
    cell.value = h;
    cell.font = { bold: true, size: 10, color: { argb: COLORS.white } };
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: COLORS.navy },
    };
    cell.alignment = { vertical: 'middle', horizontal: 'center' };
    cell.border = THIN_BORDER;
  });

  sheet.views = [{ state: 'frozen', xSplit: 2, ySplit: 7 }];

  let currentRow = 8;
  const groups = [
    { label: 'MALE', list: maleStudents },
    { label: 'FEMALE', list: femaleStudents },
  ];

  const subjectsSummary = data.subjects
    .map((s) => s.classSection.subject)
    .join(', ');

  for (const group of groups) {
    if (group.list.length === 0) continue;

    sheet.mergeCells(currentRow, 1, currentRow, totalCols);
    const divCell = sheet.getCell(currentRow, 1);
    divCell.value = `${group.label} (${group.list.length})`;
    divCell.font = { bold: true, size: 9, color: { argb: COLORS.navy } };
    divCell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: COLORS.slateHeader },
    };
    divCell.alignment = { vertical: 'middle', horizontal: 'left' };
    sheet.getRow(currentRow).height = 19;
    for (let c = 1; c <= totalCols; c++) {
      sheet.getCell(currentRow, c).border = THIN_BORDER;
    }
    currentRow++;

    group.list.forEach((student, idx) => {
      const r = currentRow;
      sheet.getRow(r).height = 20;

      const noCell = sheet.getCell(r, 1);
      noCell.value = idx + 1;
      noCell.alignment = { vertical: 'middle', horizontal: 'center' };
      noCell.border = THIN_BORDER;

      const nameCell = sheet.getCell(r, 2);
      nameCell.value = formatStudentDisplayName(student);
      nameCell.font = { bold: true, size: 10, color: { argb: COLORS.textDark } };
      nameCell.alignment = { vertical: 'middle', horizontal: 'left' };
      nameCell.border = THIN_BORDER;

      const lrnCell = sheet.getCell(r, 3);
      lrnCell.value = student.lrn || '';
      lrnCell.numFmt = '@';
      lrnCell.alignment = { vertical: 'middle', horizontal: 'center' };
      lrnCell.border = THIN_BORDER;

      const genderCell = sheet.getCell(r, 4);
      genderCell.value = student.gender;
      genderCell.alignment = { vertical: 'middle', horizontal: 'center' };
      genderCell.border = THIN_BORDER;

      const subjCell = sheet.getCell(r, 5);
      subjCell.value = r === 8 ? subjectsSummary : '';
      subjCell.font = { size: 9, color: { argb: COLORS.textMuted } };
      subjCell.alignment = { vertical: 'middle', horizontal: 'left' };
      subjCell.border = THIN_BORDER;

      currentRow++;
    });
  }

  const footerRow = currentRow + 1;
  sheet.mergeCells(footerRow, 1, footerRow, totalCols);
  const footerCell = sheet.getCell(footerRow, 1);
  footerCell.value = NON_AFFILIATION_DISCLAIMER;
  footerCell.font = { italic: true, size: 9, color: { argb: COLORS.textMuted } };
  footerCell.alignment = { vertical: 'middle', horizontal: 'left' };
}

/**
 * Builds a per-term multi-subject workbook modeled after DepEd's Automated MPS class record
 * (`INPUT DATA`, one sheet per subject, `SUMMARY OF TERM GRADES`, and hidden `HELPER`).
 */
export async function buildSectionTermWorkbook(
  data: SectionExportData,
  term: Quarter,
): Promise<ExcelJS.Workbook> {
  if (data.subjects.length === 0) {
    throw new Error('No subjects found for this section.');
  }

  const ExcelJSModule = await getExcelJS();
  const workbook = new ExcelJSModule.Workbook();
  workbook.creator = 'GuroHelper';
  workbook.created = new Date();
  workbook.modified = new Date();
  workbook.calcProperties.fullCalcOnLoad = true;

  const maleMaster = sortStudentsAlphabetically(
    data.masterStudents.filter((s) => s.gender === 'M'),
  );
  const femaleMaster = sortStudentsAlphabetically(
    data.masterStudents.filter((s) => s.gender === 'F'),
  );

  // 1. INPUT DATA
  buildInputDataSheet(workbook, data, `TERM ${term}`, maleMaster, femaleMaster);

  // 2. Determine custom brackets if any subject uses custom transmutation
  const customProfile =
    data.subjects.find((s) => s.gradingProfile.transmutationMode === 'custom')
      ?.gradingProfile ?? data.subjects[0].gradingProfile;
  const customBracketsCount =
    customProfile.transmutationMode === 'custom'
      ? (customProfile.customBrackets?.length ?? 0)
      : 0;
  const customLastRow = customBracketsCount > 0 ? 2 + customBracketsCount : 2;

  // 3. Build one worksheet per subject for this Term
  const subjectMetas: Array<{
    subject: SectionSubjectExportData;
    meta: QuarterSheetMeta;
    alignedStudents: Student[];
  }> = [];

  for (const subject of data.subjects) {
    const mapStudentForSubject = (master: Student): Student => {
      const key = getStudentIdentityKey(master);
      const subjStuId =
        data.subjectStudentIdMap.get(`${subject.classSection.id}:${key}`) ??
        master.id;
      return { ...master, id: subjStuId };
    };

    const subjMale = maleMaster.map(mapStudentForSubject);
    const subjFemale = femaleMaster.map(mapStudentForSubject);

    const submissionLookup = new Map<string, Submission>();
    for (const sub of subject.submissions) {
      if (sub.deletedAt === null) {
        submissionLookup.set(`${sub.assessmentId}:${sub.studentId}`, sub);
      }
    }

    const subjExportData: DepEdExportData = {
      schoolProfile: data.schoolProfile,
      classSection: subject.classSection,
      gradingProfile: subject.gradingProfile,
      students: [...subjMale, ...subjFemale],
      assessments: subject.assessments,
      submissions: subject.submissions,
    };

    const meta = buildQuarterSheet(
      workbook,
      term,
      subjExportData,
      subjMale,
      subjFemale,
      submissionLookup,
      customLastRow,
      subject.sheetName,
    );

    subjectMetas.push({
      subject,
      meta,
      alignedStudents: [...subjMale, ...subjFemale],
    });
  }

  // 4. SUMMARY OF TERM GRADES (all subjects side-by-side)
  const summarySheet = workbook.addWorksheet('SUMMARY OF TERM GRADES');
  const firstSubjCol = 4;
  const lastSubjCol = firstSubjCol + data.subjects.length - 1;
  const avgCol = lastSubjCol + 1;
  const descCol = avgCol + 1;
  const remCol = descCol + 1;
  const totalCols = remCol;

  summarySheet.getColumn(1).width = 6;
  summarySheet.getColumn(2).width = 30;
  summarySheet.getColumn(3).width = 16;
  for (let c = firstSubjCol; c <= lastSubjCol; c++) {
    summarySheet.getColumn(c).width = 15;
  }
  summarySheet.getColumn(avgCol).width = 16;
  summarySheet.getColumn(descCol).width = 16;
  summarySheet.getColumn(remCol).width = 14;

  applyHeaderBlock(
    summarySheet,
    totalCols,
    `SUMMARY OF TERM ${term} GRADES`,
    getSectionHeaderData(data),
  );

  const summaryHeaders = [
    'No.',
    "LEARNERS' NAMES",
    'LRN',
    ...data.subjects.map((s) => s.classSection.subject.toUpperCase()),
    'GENERAL AVERAGE',
    'DESCRIPTOR',
    'REMARKS',
  ];

  summarySheet.getRow(7).height = 26;
  summaryHeaders.forEach((h, idx) => {
    const cell = summarySheet.getCell(7, idx + 1);
    cell.value = h;
    cell.font = { bold: true, size: 10, color: { argb: COLORS.white } };
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: idx + 1 >= avgCol ? COLORS.royalBlue : COLORS.navy },
    };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.border = THIN_BORDER;
  });

  summarySheet.views = [{ state: 'frozen', xSplit: 3, ySplit: 7 }];

  const firstSubjColLetter = colIndexToLetter(firstSubjCol);
  const lastSubjColLetter = colIndexToLetter(lastSubjCol);
  const avgColLetter = colIndexToLetter(avgCol);

  let currentRow = 8;
  const groups = [
    { label: 'MALE', list: maleMaster },
    { label: 'FEMALE', list: femaleMaster },
  ];

  for (const group of groups) {
    if (group.list.length === 0) continue;

    summarySheet.mergeCells(currentRow, 1, currentRow, totalCols);
    const divCell = summarySheet.getCell(currentRow, 1);
    divCell.value = `${group.label} (${group.list.length})`;
    divCell.font = { bold: true, size: 9, color: { argb: COLORS.navy } };
    divCell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: COLORS.slateHeader },
    };
    divCell.alignment = { vertical: 'middle', horizontal: 'left' };
    summarySheet.getRow(currentRow).height = 19;
    for (let c = 1; c <= totalCols; c++) {
      summarySheet.getCell(currentRow, c).border = THIN_BORDER;
    }
    currentRow++;

    group.list.forEach((masterStu, idx) => {
      const r = currentRow;
      summarySheet.getRow(r).height = 20;
      const stuKey = getStudentIdentityKey(masterStu);

      const noCell = summarySheet.getCell(r, 1);
      noCell.value = idx + 1;
      noCell.alignment = { vertical: 'middle', horizontal: 'center' };
      noCell.border = THIN_BORDER;

      const nameCell = summarySheet.getCell(r, 2);
      nameCell.value = formatStudentDisplayName(masterStu);
      nameCell.font = { bold: true, size: 10, color: { argb: COLORS.textDark } };
      nameCell.alignment = { vertical: 'middle', horizontal: 'left' };
      nameCell.border = THIN_BORDER;

      const lrnCell = summarySheet.getCell(r, 3);
      lrnCell.value = masterStu.lrn || '';
      lrnCell.numFmt = '@';
      lrnCell.alignment = { vertical: 'middle', horizontal: 'center' };
      lrnCell.border = THIN_BORDER;

      let sumRounded = 0;
      let gradedSubjects = 0;

      subjectMetas.forEach((entry, sIdx) => {
        const col = firstSubjCol + sIdx;
        const subjStuId =
          data.subjectStudentIdMap.get(
            `${entry.subject.classSection.id}:${stuKey}`,
          ) ?? masterStu.id;
        const termAssessments = entry.subject.assessments.filter(
          (a) => a.deletedAt === null && a.quarter === term,
        );
        const qRes = computeStudentQuarterGrade(
          subjStuId,
          termAssessments,
          entry.subject.submissions,
          entry.subject.gradingProfile,
        );
        const roundedTerm =
          qRes.transmutedGrade === null ? null : Math.round(qRes.transmutedGrade);
        if (roundedTerm !== null) {
          sumRounded += roundedTerm;
          gradedSubjects++;
        }

        const qRow = entry.meta.studentRowMap.get(subjStuId);
        const qCol = entry.meta.quarterlyGradeColLetter;
        const sheetRef = escapeSheetRef(entry.subject.sheetName);

        const sCell = summarySheet.getCell(r, col);
        if (qRow !== undefined) {
          sCell.value = {
            formula: `IF(${sheetRef}!${qCol}${qRow}="","",ROUND(${sheetRef}!${qCol}${qRow},0))`,
            result: roundedTerm ?? '',
          };
        } else {
          sCell.value = '';
        }
        sCell.numFmt = '0';
        sCell.alignment = { vertical: 'middle', horizontal: 'center' };
        sCell.border = THIN_BORDER;

        if (
          roundedTerm !== null &&
          roundedTerm < entry.subject.gradingProfile.passingGrade
        ) {
          sCell.fill = {
            type: 'pattern',
            pattern: 'solid',
            fgColor: { argb: COLORS.redBg },
          };
          sCell.font = { bold: true, color: { argb: COLORS.redText } };
        }
      });

      const genAvg =
        gradedSubjects > 0 ? Math.round(sumRounded / gradedSubjects) : null;
      const avgCell = summarySheet.getCell(r, avgCol);
      avgCell.value = {
        formula: `IF(COUNT(${firstSubjColLetter}${r}:${lastSubjColLetter}${r})>0,ROUND(AVERAGE(${firstSubjColLetter}${r}:${lastSubjColLetter}${r}),0),"")`,
        result: genAvg ?? '',
      };
      avgCell.numFmt = '0';
      avgCell.alignment = { vertical: 'middle', horizontal: 'center' };
      avgCell.border = THIN_BORDER;
      if (genAvg !== null && genAvg < 75) {
        avgCell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: COLORS.redBg },
        };
        avgCell.font = { bold: true, size: 11, color: { argb: COLORS.redText } };
      } else if (genAvg !== null) {
        avgCell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: COLORS.greenBg },
        };
        avgCell.font = { bold: true, size: 11, color: { argb: COLORS.greenText } };
      }

      const dCell = summarySheet.getCell(r, descCol);
      dCell.value = {
        formula: `IF(${avgColLetter}${r}="","",IF(${avgColLetter}${r}>=90,"Advancing",IF(${avgColLetter}${r}>=80,"Benchmarking",IF(${avgColLetter}${r}>=75,"Connecting",IF(${avgColLetter}${r}>=65,"Developing","Emerging")))))`,
        result: genAvg !== null ? getGradeDescriptor(genAvg) : '',
      };
      dCell.alignment = { vertical: 'middle', horizontal: 'center' };
      dCell.font = { size: 9, color: { argb: COLORS.textDark } };
      dCell.border = THIN_BORDER;

      const remark =
        genAvg === null ? 'IN PROGRESS' : genAvg >= 75 ? 'PASSED' : 'FAILED';
      const rCell = summarySheet.getCell(r, remCol);
      rCell.value = {
        formula: `IF(${avgColLetter}${r}="","IN PROGRESS",IF(${avgColLetter}${r}>=75,"PASSED","FAILED"))`,
        result: remark,
      };
      rCell.alignment = { vertical: 'middle', horizontal: 'center' };
      rCell.border = THIN_BORDER;
      if (remark === 'FAILED') {
        rCell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: COLORS.redBg },
        };
        rCell.font = { bold: true, size: 10, color: { argb: COLORS.redText } };
      } else if (remark === 'PASSED') {
        rCell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: COLORS.greenBg },
        };
        rCell.font = { bold: true, size: 10, color: { argb: COLORS.greenText } };
      } else {
        rCell.font = { size: 9, color: { argb: COLORS.textMuted } };
      }

      currentRow++;
    });
  }

  const footerRow = currentRow + 1;
  summarySheet.mergeCells(footerRow, 1, footerRow, totalCols);
  const footerCell = summarySheet.getCell(footerRow, 1);
  footerCell.value = NON_AFFILIATION_DISCLAIMER;
  footerCell.font = { italic: true, size: 9, color: { argb: COLORS.textMuted } };
  footerCell.alignment = { vertical: 'middle', horizontal: 'left' };

  // 5. Hidden HELPER Transmutation Sheet
  buildTransmutationSheet(workbook, customProfile);
  const helperSheet = workbook.getWorksheet('HELPER');
  if (helperSheet) {
    helperSheet.state = 'veryHidden';
  }

  return workbook;
}

/**
 * Builds a section-wide Final Summary (T1–T3) workbook with whole-number rounding on
 * each term grade before taking the final mean.
 */
export async function buildSectionFinalSummaryWorkbook(
  data: SectionExportData,
): Promise<ExcelJS.Workbook> {
  if (data.subjects.length === 0) {
    throw new Error('No subjects found for this section.');
  }

  const ExcelJSModule = await getExcelJS();
  const workbook = new ExcelJSModule.Workbook();
  workbook.creator = 'GuroHelper';
  workbook.created = new Date();
  workbook.modified = new Date();
  workbook.calcProperties.fullCalcOnLoad = true;

  const maleMaster = sortStudentsAlphabetically(
    data.masterStudents.filter((s) => s.gender === 'M'),
  );
  const femaleMaster = sortStudentsAlphabetically(
    data.masterStudents.filter((s) => s.gender === 'F'),
  );

  // Create overall FINAL SUMMARY sheet first, then per-subject T1-T3 sheets
  const overallSheet = workbook.addWorksheet('FINAL SUMMARY');
  const firstSubjCol = 4;
  const lastSubjCol = firstSubjCol + data.subjects.length - 1;
  const avgCol = lastSubjCol + 1;
  const descCol = avgCol + 1;
  const remCol = descCol + 1;
  const totalCols = remCol;

  overallSheet.getColumn(1).width = 6;
  overallSheet.getColumn(2).width = 30;
  overallSheet.getColumn(3).width = 16;
  for (let c = firstSubjCol; c <= lastSubjCol; c++) {
    overallSheet.getColumn(c).width = 15;
  }
  overallSheet.getColumn(avgCol).width = 16;
  overallSheet.getColumn(descCol).width = 16;
  overallSheet.getColumn(remCol).width = 14;

  applyHeaderBlock(
    overallSheet,
    totalCols,
    'FINAL GRADE SUMMARY (TERM 1 – TERM 3)',
    getSectionHeaderData(data),
  );

  const overallHeaders = [
    'No.',
    "LEARNERS' NAMES",
    'LRN',
    ...data.subjects.map((s) => s.classSection.subject.toUpperCase()),
    'GENERAL AVERAGE',
    'DESCRIPTOR',
    'REMARKS',
  ];
  overallSheet.getRow(7).height = 26;
  overallHeaders.forEach((h, idx) => {
    const cell = overallSheet.getCell(7, idx + 1);
    cell.value = h;
    cell.font = { bold: true, size: 10, color: { argb: COLORS.white } };
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: idx + 1 >= avgCol ? COLORS.royalBlue : COLORS.navy },
    };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.border = THIN_BORDER;
  });
  overallSheet.views = [{ state: 'frozen', xSplit: 3, ySplit: 7 }];

  const subjectStudentRowMap = new Map<string, Map<string, number>>();

  // Build per-subject T1-T3 sheets
  for (const subject of data.subjects) {
    const sheet = workbook.addWorksheet(subject.sheetName);
    const subjCols = 9;
    sheet.getColumn(1).width = 6;
    sheet.getColumn(2).width = 30;
    sheet.getColumn(3).width = 16;
    sheet.getColumn(4).width = 11;
    sheet.getColumn(5).width = 11;
    sheet.getColumn(6).width = 11;
    sheet.getColumn(7).width = 14;
    sheet.getColumn(8).width = 16;
    sheet.getColumn(9).width = 14;

    applyHeaderBlock(
      sheet,
      subjCols,
      `${subject.classSection.subject.toUpperCase()} — FINAL GRADES (T1–T3)`,
      {
        schoolProfile: data.schoolProfile,
        classSection: subject.classSection,
        gradingProfile: subject.gradingProfile,
        students: data.masterStudents,
        assessments: subject.assessments,
        submissions: subject.submissions,
      },
    );

    const headers = [
      'No.',
      "LEARNERS' NAMES",
      'LRN',
      'TERM 1',
      'TERM 2',
      'TERM 3',
      'FINAL GRADE',
      'DESCRIPTOR',
      'REMARKS',
    ];
    sheet.getRow(7).height = 24;
    headers.forEach((h, idx) => {
      const cell = sheet.getCell(7, idx + 1);
      cell.value = h;
      cell.font = { bold: true, size: 10, color: { argb: COLORS.white } };
      cell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: idx >= 6 ? COLORS.royalBlue : COLORS.navy },
      };
      cell.alignment = { vertical: 'middle', horizontal: 'center' };
      cell.border = THIN_BORDER;
    });
    sheet.views = [{ state: 'frozen', xSplit: 3, ySplit: 7 }];

    const assessmentsByQ: Record<Quarter, Assessment[]> = { 1: [], 2: [], 3: [] };
    for (const a of subject.assessments) {
      if (a.deletedAt === null && (a.quarter === 1 || a.quarter === 2 || a.quarter === 3)) {
        assessmentsByQ[a.quarter].push(a);
      }
    }

    const rowByKey = new Map<string, number>();
    let r = 8;
    const groups = [
      { label: 'MALE', list: maleMaster },
      { label: 'FEMALE', list: femaleMaster },
    ];

    for (const group of groups) {
      if (group.list.length === 0) continue;

      sheet.mergeCells(r, 1, r, subjCols);
      const divCell = sheet.getCell(r, 1);
      divCell.value = `${group.label} (${group.list.length})`;
      divCell.font = { bold: true, size: 9, color: { argb: COLORS.navy } };
      divCell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: COLORS.slateHeader },
      };
      divCell.alignment = { vertical: 'middle', horizontal: 'left' };
      sheet.getRow(r).height = 19;
      for (let c = 1; c <= subjCols; c++) {
        sheet.getCell(r, c).border = THIN_BORDER;
      }
      r++;

      group.list.forEach((masterStu, idx) => {
        const stuKey = getStudentIdentityKey(masterStu);
        const subjStuId =
          data.subjectStudentIdMap.get(`${subject.classSection.id}:${stuKey}`) ??
          masterStu.id;
        rowByKey.set(stuKey, r);
        sheet.getRow(r).height = 20;

        const qGrades: Record<Quarter, number | null> = { 1: null, 2: null, 3: null };
        for (const q of QUARTERS) {
          qGrades[q] = computeStudentQuarterGrade(
            subjStuId,
            assessmentsByQ[q],
            subject.submissions,
            subject.gradingProfile,
          ).transmutedGrade;
        }
        const summary = computeStudentFinalSummary(
          subjStuId,
          qGrades,
          subject.gradingProfile.passingGrade,
        );

        const noCell = sheet.getCell(r, 1);
        noCell.value = idx + 1;
        noCell.alignment = { vertical: 'middle', horizontal: 'center' };
        noCell.border = THIN_BORDER;

        const nameCell = sheet.getCell(r, 2);
        nameCell.value = formatStudentDisplayName(masterStu);
        nameCell.font = { bold: true, size: 10, color: { argb: COLORS.textDark } };
        nameCell.alignment = { vertical: 'middle', horizontal: 'left' };
        nameCell.border = THIN_BORDER;

        const lrnCell = sheet.getCell(r, 3);
        lrnCell.value = masterStu.lrn || '';
        lrnCell.numFmt = '@';
        lrnCell.alignment = { vertical: 'middle', horizontal: 'center' };
        lrnCell.border = THIN_BORDER;

        QUARTERS.forEach((q, qIdx) => {
          const qCell = sheet.getCell(r, 4 + qIdx);
          const val = summary.quarterGrades[q];
          qCell.value = val ?? '';
          qCell.numFmt = '0';
          qCell.alignment = { vertical: 'middle', horizontal: 'center' };
          qCell.border = THIN_BORDER;
          if (val !== null && val < subject.gradingProfile.passingGrade) {
            qCell.fill = {
              type: 'pattern',
              pattern: 'solid',
              fgColor: { argb: COLORS.redBg },
            };
            qCell.font = { bold: true, color: { argb: COLORS.redText } };
          }
        });

        const finalCell = sheet.getCell(r, 7);
        finalCell.value = {
          formula: `IF(COUNT(D${r}:F${r})=3,ROUND((ROUND(D${r},0)+ROUND(E${r},0)+ROUND(F${r},0))/3,0),"")`,
          result: summary.finalGrade ?? '',
        };
        finalCell.numFmt = '0';
        finalCell.alignment = { vertical: 'middle', horizontal: 'center' };
        finalCell.border = THIN_BORDER;
        if (
          summary.finalGrade !== null &&
          summary.finalGrade < subject.gradingProfile.passingGrade
        ) {
          finalCell.fill = {
            type: 'pattern',
            pattern: 'solid',
            fgColor: { argb: COLORS.redBg },
          };
          finalCell.font = { bold: true, size: 11, color: { argb: COLORS.redText } };
        } else if (summary.finalGrade !== null) {
          finalCell.fill = {
            type: 'pattern',
            pattern: 'solid',
            fgColor: { argb: COLORS.greenBg },
          };
          finalCell.font = { bold: true, size: 11, color: { argb: COLORS.greenText } };
        }

        const dCell = sheet.getCell(r, 8);
        dCell.value = {
          formula: `IF(G${r}="","",IF(G${r}>=90,"Advancing",IF(G${r}>=80,"Benchmarking",IF(G${r}>=75,"Connecting",IF(G${r}>=65,"Developing","Emerging")))))`,
          result:
            summary.finalGrade !== null ? getGradeDescriptor(summary.finalGrade) : '',
        };
        dCell.alignment = { vertical: 'middle', horizontal: 'center' };
        dCell.font = { size: 9, color: { argb: COLORS.textDark } };
        dCell.border = THIN_BORDER;

        const rCell = sheet.getCell(r, 9);
        rCell.value = {
          formula: `IF(G${r}="","IN PROGRESS",IF(G${r}>=${subject.gradingProfile.passingGrade},"PASSED","FAILED"))`,
          result: summary.remark,
        };
        rCell.alignment = { vertical: 'middle', horizontal: 'center' };
        rCell.border = THIN_BORDER;
        if (summary.remark === 'FAILED') {
          rCell.fill = {
            type: 'pattern',
            pattern: 'solid',
            fgColor: { argb: COLORS.redBg },
          };
          rCell.font = { bold: true, size: 10, color: { argb: COLORS.redText } };
        } else if (summary.remark === 'PASSED') {
          rCell.fill = {
            type: 'pattern',
            pattern: 'solid',
            fgColor: { argb: COLORS.greenBg },
          };
          rCell.font = { bold: true, size: 10, color: { argb: COLORS.greenText } };
        } else {
          rCell.font = { size: 9, color: { argb: COLORS.textMuted } };
        }

        r++;
      });
    }

    subjectStudentRowMap.set(subject.classSection.id, rowByKey);
  }

  // Populate overall FINAL SUMMARY sheet referencing each subject sheet's Col G
  const firstSubjColLetter = colIndexToLetter(firstSubjCol);
  const lastSubjColLetter = colIndexToLetter(lastSubjCol);
  const avgColLetter = colIndexToLetter(avgCol);

  let overallRow = 8;
  const groups = [
    { label: 'MALE', list: maleMaster },
    { label: 'FEMALE', list: femaleMaster },
  ];

  for (const group of groups) {
    if (group.list.length === 0) continue;

    overallSheet.mergeCells(overallRow, 1, overallRow, totalCols);
    const divCell = overallSheet.getCell(overallRow, 1);
    divCell.value = `${group.label} (${group.list.length})`;
    divCell.font = { bold: true, size: 9, color: { argb: COLORS.navy } };
    divCell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: COLORS.slateHeader },
    };
    divCell.alignment = { vertical: 'middle', horizontal: 'left' };
    overallSheet.getRow(overallRow).height = 19;
    for (let c = 1; c <= totalCols; c++) {
      overallSheet.getCell(overallRow, c).border = THIN_BORDER;
    }
    overallRow++;

    group.list.forEach((masterStu, idx) => {
      const r = overallRow;
      overallSheet.getRow(r).height = 20;
      const stuKey = getStudentIdentityKey(masterStu);

      const noCell = overallSheet.getCell(r, 1);
      noCell.value = idx + 1;
      noCell.alignment = { vertical: 'middle', horizontal: 'center' };
      noCell.border = THIN_BORDER;

      const nameCell = overallSheet.getCell(r, 2);
      nameCell.value = formatStudentDisplayName(masterStu);
      nameCell.font = { bold: true, size: 10, color: { argb: COLORS.textDark } };
      nameCell.alignment = { vertical: 'middle', horizontal: 'left' };
      nameCell.border = THIN_BORDER;

      const lrnCell = overallSheet.getCell(r, 3);
      lrnCell.value = masterStu.lrn || '';
      lrnCell.numFmt = '@';
      lrnCell.alignment = { vertical: 'middle', horizontal: 'center' };
      lrnCell.border = THIN_BORDER;

      let sumFinals = 0;
      let countFinals = 0;

      data.subjects.forEach((subject, sIdx) => {
        const col = firstSubjCol + sIdx;
        const subjStuId =
          data.subjectStudentIdMap.get(`${subject.classSection.id}:${stuKey}`) ??
          masterStu.id;
        const qGrades: Record<Quarter, number | null> = { 1: null, 2: null, 3: null };
        for (const q of QUARTERS) {
          const termAssessments = subject.assessments.filter(
            (a) => a.deletedAt === null && a.quarter === q,
          );
          qGrades[q] = computeStudentQuarterGrade(
            subjStuId,
            termAssessments,
            subject.submissions,
            subject.gradingProfile,
          ).transmutedGrade;
        }
        const summary = computeStudentFinalSummary(
          subjStuId,
          qGrades,
          subject.gradingProfile.passingGrade,
        );
        if (summary.finalGrade !== null) {
          sumFinals += summary.finalGrade;
          countFinals++;
        }

        const subjRow = subjectStudentRowMap
          .get(subject.classSection.id)
          ?.get(stuKey);
        const sRef = escapeSheetRef(subject.sheetName);

        const sCell = overallSheet.getCell(r, col);
        if (subjRow !== undefined) {
          sCell.value = {
            formula: `IF(${sRef}!G${subjRow}="","",ROUND(${sRef}!G${subjRow},0))`,
            result: summary.finalGrade ?? '',
          };
        } else {
          sCell.value = '';
        }
        sCell.numFmt = '0';
        sCell.alignment = { vertical: 'middle', horizontal: 'center' };
        sCell.border = THIN_BORDER;
        if (
          summary.finalGrade !== null &&
          summary.finalGrade < subject.gradingProfile.passingGrade
        ) {
          sCell.fill = {
            type: 'pattern',
            pattern: 'solid',
            fgColor: { argb: COLORS.redBg },
          };
          sCell.font = { bold: true, color: { argb: COLORS.redText } };
        }
      });

      const genAvg =
        countFinals === data.subjects.length && countFinals > 0
          ? Math.round(sumFinals / countFinals)
          : null;

      const avgCell = overallSheet.getCell(r, avgCol);
      avgCell.value = {
        formula: `IF(COUNT(${firstSubjColLetter}${r}:${lastSubjColLetter}${r})=${data.subjects.length},ROUND(AVERAGE(${firstSubjColLetter}${r}:${lastSubjColLetter}${r}),0),"")`,
        result: genAvg ?? '',
      };
      avgCell.numFmt = '0';
      avgCell.alignment = { vertical: 'middle', horizontal: 'center' };
      avgCell.border = THIN_BORDER;
      if (genAvg !== null && genAvg < 75) {
        avgCell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: COLORS.redBg },
        };
        avgCell.font = { bold: true, size: 11, color: { argb: COLORS.redText } };
      } else if (genAvg !== null) {
        avgCell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: COLORS.greenBg },
        };
        avgCell.font = { bold: true, size: 11, color: { argb: COLORS.greenText } };
      }

      const dCell = overallSheet.getCell(r, descCol);
      dCell.value = {
        formula: `IF(${avgColLetter}${r}="","",IF(${avgColLetter}${r}>=90,"Advancing",IF(${avgColLetter}${r}>=80,"Benchmarking",IF(${avgColLetter}${r}>=75,"Connecting",IF(${avgColLetter}${r}>=65,"Developing","Emerging")))))`,
        result: genAvg !== null ? getGradeDescriptor(genAvg) : '',
      };
      dCell.alignment = { vertical: 'middle', horizontal: 'center' };
      dCell.font = { size: 9, color: { argb: COLORS.textDark } };
      dCell.border = THIN_BORDER;

      const remark =
        genAvg === null ? 'IN PROGRESS' : genAvg >= 75 ? 'PASSED' : 'FAILED';
      const rCell = overallSheet.getCell(r, remCol);
      rCell.value = {
        formula: `IF(${avgColLetter}${r}="","IN PROGRESS",IF(${avgColLetter}${r}>=75,"PASSED","FAILED"))`,
        result: remark,
      };
      rCell.alignment = { vertical: 'middle', horizontal: 'center' };
      rCell.border = THIN_BORDER;
      if (remark === 'FAILED') {
        rCell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: COLORS.redBg },
        };
        rCell.font = { bold: true, size: 10, color: { argb: COLORS.redText } };
      } else if (remark === 'PASSED') {
        rCell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: COLORS.greenBg },
        };
        rCell.font = { bold: true, size: 10, color: { argb: COLORS.greenText } };
      } else {
        rCell.font = { size: 9, color: { argb: COLORS.textMuted } };
      }

      overallRow++;
    });
  }

  const footerRow = overallRow + 1;
  overallSheet.mergeCells(footerRow, 1, footerRow, totalCols);
  const footerCell = overallSheet.getCell(footerRow, 1);
  footerCell.value = NON_AFFILIATION_DISCLAIMER;
  footerCell.font = { italic: true, size: 9, color: { argb: COLORS.textMuted } };
  footerCell.alignment = { vertical: 'middle', horizontal: 'left' };

  return workbook;
}

export async function generateSectionTermXlsxBuffer(
  data: SectionExportData,
  term: Quarter,
): Promise<ArrayBuffer> {
  const wb = await buildSectionTermWorkbook(data, term);
  const buf = await wb.xlsx.writeBuffer();
  return buf as ArrayBuffer;
}

export async function generateSectionFinalSummaryXlsxBuffer(
  data: SectionExportData,
): Promise<ArrayBuffer> {
  const wb = await buildSectionFinalSummaryWorkbook(data);
  const buf = await wb.xlsx.writeBuffer();
  return buf as ArrayBuffer;
}

export async function generateSectionAllGradesZipBlob(
  data: SectionExportData,
): Promise<Blob> {
  const zip = new JSZip();
  for (const term of QUARTERS) {
    const buf = await generateSectionTermXlsxBuffer(data, term);
    zip.file(buildSectionTermFilename(data, term), buf);
  }
  const finalBuf = await generateSectionFinalSummaryXlsxBuffer(data);
  zip.file(buildSectionFinalSummaryFilename(data), finalBuf);
  return zip.generateAsync({ type: 'blob' });
}

/**
 * Exports a single Term (1, 2, or 3) section-wide multi-subject .xlsx workbook.
 */
export async function exportSectionTermToXlsx(
  classId: string,
  term: Quarter,
): Promise<ExportWorkbookResult> {
  const data = await loadSectionExportData(classId);
  const buffer = await generateSectionTermXlsxBuffer(data, term);
  const filename = buildSectionTermFilename(data, term);
  const blob = new Blob([buffer], { type: XLSX_MIME });
  const status = await saveOrShareFile(blob, filename, XLSX_MIME);
  if (status !== 'cancelled') {
    await updateSettings({ lastExportedAt: new Date().toISOString() });
  }
  return { filename, status };
}

/**
 * Exports Term 1, Term 2, Term 3, and Final Summary (T1–T3) workbooks bundled in a .zip file.
 */
export async function exportSectionAllTermsZip(
  classId: string,
): Promise<ExportWorkbookResult> {
  const data = await loadSectionExportData(classId);
  const zipBlob = await generateSectionAllGradesZipBlob(data);
  const filename = buildSectionAllZipFilename(data);
  const status = await saveOrShareFile(zipBlob, filename, ZIP_MIME);
  if (status !== 'cancelled') {
    await updateSettings({ lastExportedAt: new Date().toISOString() });
  }
  return { filename, status };
}
