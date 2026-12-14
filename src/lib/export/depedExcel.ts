import type ExcelJS from 'exceljs';
import { NON_AFFILIATION_DISCLAIMER } from '../../content/legal';
import { db } from '../../db/database';
import { updateSettings } from '../../db/repositories';
import {
  computeStudentFinalSummary,
  computeStudentQuarterGrade,
  DEPED_TRANSMUTATION_TABLE,
  getGradeDescriptor,
} from '../grading';
import { saveOrShareFile, type SaveOrShareStatus } from './fileDownload';
import type {
  Assessment,
  ClassSection,
  GradingCategory,
  GradingProfile,
  Quarter,
  SchoolProfile,
  Student,
  Submission,
} from '../../types/models';

export interface DepEdExportData {
  schoolProfile: SchoolProfile | null;
  classSection: ClassSection;
  gradingProfile: GradingProfile;
  students: Student[];
  assessments: Assessment[];
  submissions: Submission[];
}

interface CategoryColumnLayout {
  category: GradingCategory;
  assessments: Assessment[];
  startCol: number;
  endCol: number;
  startColLetter: string;
  endColLetter: string;
  totalCol: number;
  totalColLetter: string;
  psCol: number;
  psColLetter: string;
  wsCol: number;
  wsColLetter: string;
  hasRealAssessments: boolean;
}

export interface QuarterSheetMeta {
  quarterlyGradeColLetter: string;
  studentRowMap: Map<string, number>;
}

const QUARTERS: Quarter[] = [1, 2, 3];

export const COLORS = {
  navy: 'FF0F2B5B',
  royalBlue: 'FF0038A8',
  iceBlue: 'FFEFF6FF',
  amberLight: 'FFFEF3C7',
  amberExcused: 'FFFEF3C7',
  amberText: 'FF92400E',
  slateHeader: 'FFF1F5F9',
  slateSubtle: 'FFF8FAFC',
  border: 'FFCBD5E1',
  borderDark: 'FF94A3B8',
  redBg: 'FFFEF2F2',
  redText: 'FFCE1126',
  greenBg: 'FFECFDF5',
  greenText: 'FF15803D',
  white: 'FFFFFFFF',
  textDark: 'FF0F172A',
  textMuted: 'FF475569',
};

export const THIN_BORDER: Partial<ExcelJS.Borders> = {
  top: { style: 'thin', color: { argb: COLORS.border } },
  left: { style: 'thin', color: { argb: COLORS.border } },
  bottom: { style: 'thin', color: { argb: COLORS.border } },
  right: { style: 'thin', color: { argb: COLORS.border } },
};

function roundToTwoDecimals(value: number): number {
  return Math.round((value + 1e-9) * 100) / 100;
}

/**
 * Converts a 1-based Excel column index to its column letter (e.g., 1 -> "A", 27 -> "AA").
 */
export function colIndexToLetter(col: number): string {
  if (!Number.isInteger(col) || col < 1) {
    throw new Error(`Invalid 1-based column index: ${col}`);
  }
  let n = col;
  let result = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    result = String.fromCharCode(65 + rem) + result;
    n = Math.floor((n - 1) / 26);
  }
  return result;
}

/**
 * Converts a custom formula expression into an Excel formula body by replacing
 * category code identifiers (case-insensitive) with `IF(ISNUMBER(ref),ref,0)`.
 */
export function convertFormulaExpressionToExcel(
  expr: string,
  codeToRef: Record<string, string>,
): string {
  const upperMap = new Map<string, string>();
  for (const [code, ref] of Object.entries(codeToRef)) {
    upperMap.set(code.trim().toUpperCase(), ref);
  }

  let out = '';
  let i = 0;

  while (i < expr.length) {
    const ch = expr[i];

    if (/\s/.test(ch)) {
      out += ch;
      i++;
      continue;
    }

    if (ch === '(' || ch === ')' || ch === '+' || ch === '-' || ch === '*' || ch === '/') {
      out += ch;
      i++;
      continue;
    }

    if (/[0-9.]/.test(ch)) {
      const start = i;
      while (i < expr.length && /[0-9.]/.test(expr[i])) {
        i++;
      }
      out += expr.slice(start, i);
      continue;
    }

    if (/[A-Za-z_]/.test(ch)) {
      const start = i;
      while (i < expr.length && /[A-Za-z0-9_]/.test(expr[i])) {
        i++;
      }
      const ident = expr.slice(start, i);
      const ref = upperMap.get(ident.toUpperCase());
      if (!ref) {
        throw new Error(`Unknown category code "${ident}" in formula expression`);
      }
      out += `IF(ISNUMBER(${ref}),${ref},0)`;
      continue;
    }

    throw new Error(`Unexpected character "${ch}" in formula expression`);
  }

  return out;
}

export function sanitizeFilenamePart(value: string): string {
  return value
    .trim()
    .replace(/[<>:"/\\|?*]+/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

/**
 * Generates a clean DepEd class record filename for a given ClassSection.
 */
export function buildExportFilename(classSection: ClassSection): string {
  const gradeSection = sanitizeFilenamePart(
    `Grade${classSection.gradeLevel}-${classSection.section}`,
  );
  const subject = sanitizeFilenamePart(classSection.subject || 'Subject');
  const sy = sanitizeFilenamePart(classSection.schoolYear || 'SY');
  return `GuroHelper_${gradeSection}_${subject}_${sy}.xlsx`;
}

export function sortStudentsAlphabetically(list: Student[]): Student[] {
  return [...list].sort((a, b) => {
    const lastCmp = a.lastName.localeCompare(b.lastName, undefined, {
      sensitivity: 'base',
    });
    if (lastCmp !== 0) return lastCmp;
    return a.firstName.localeCompare(b.firstName, undefined, {
      sensitivity: 'base',
    });
  });
}

export function formatStudentDisplayName(student: Student): string {
  const mi = student.middleInitial.trim()
    ? ` ${student.middleInitial.trim().replace(/\.$/, '')}.`
    : '';
  return `${student.lastName}, ${student.firstName}${mi}`;
}

export async function getExcelJS(): Promise<typeof ExcelJS> {
  const mod = await import('exceljs');
  const resolved = (mod as unknown as { default?: typeof ExcelJS }).default ?? mod;
  return resolved;
}

/**
 * Loads all active Dexie records needed to export a class to DepEd .xlsx.
 */
export async function loadClassExportData(classId: string): Promise<DepEdExportData> {
  const classSection = await db.classes.get(classId);
  if (!classSection || classSection.deletedAt !== null) {
    throw new Error(`Class "${classId}" was not found or has been deleted.`);
  }

  const [schoolProfile, allProfiles, students, assessments] = await Promise.all([
    db.schoolProfiles.filter((p) => p.deletedAt === null).first(),
    db.gradingProfiles.filter((p) => p.deletedAt === null).toArray(),
    db.students
      .where('classId')
      .equals(classId)
      .filter((s) => s.deletedAt === null)
      .toArray(),
    db.assessments
      .where('classId')
      .equals(classId)
      .filter((a) => a.deletedAt === null)
      .toArray(),
  ]);

  const gradingProfile =
    allProfiles.find((p) => p.id === classSection.gradingProfileId) ?? allProfiles[0];
  if (!gradingProfile) {
    throw new Error('No grading profile is available for this class.');
  }

  const assessmentIds = assessments.map((a) => a.id);
  const submissions =
    assessmentIds.length > 0
      ? await db.submissions
          .where('assessmentId')
          .anyOf(assessmentIds)
          .filter((s) => s.deletedAt === null)
          .toArray()
      : [];

  return {
    schoolProfile: schoolProfile ?? null,
    classSection,
    gradingProfile,
    students,
    assessments,
    submissions,
  };
}

export function applyHeaderBlock(
  sheet: ExcelJS.Worksheet,
  totalCols: number,
  title: string,
  data: DepEdExportData,
): void {
  const lastColLetter = colIndexToLetter(totalCols);
  const { schoolProfile, classSection, gradingProfile } = data;
  const schoolYear = classSection.schoolYear || schoolProfile?.schoolYear || '—';

  sheet.mergeCells(`A1:${lastColLetter}1`);
  const titleCell = sheet.getCell('A1');
  titleCell.value = title;
  titleCell.font = { name: 'Calibri', size: 14, bold: true, color: { argb: COLORS.white } };
  titleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.navy } };
  titleCell.alignment = { vertical: 'middle', horizontal: 'center' };
  sheet.getRow(1).height = 28;

  sheet.mergeCells(`A2:${lastColLetter}2`);
  const subCell = sheet.getCell('A2');
  subCell.value =
    'Compatible with 2026 Revised K-12 Trimester E-Class Record (2026_v1.0) | Generated by GuroHelper (Independent Teacher Tool)';
  subCell.font = { name: 'Calibri', size: 9, italic: true, color: { argb: COLORS.navy } };
  subCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.iceBlue } };
  subCell.alignment = { vertical: 'middle', horizontal: 'center' };
  sheet.getRow(2).height = 18;

  const metaColRightLabel = Math.min(totalCols - 1, Math.max(6, Math.floor(totalCols * 0.65)));
  const metaRows: Array<{
    row: number;
    leftLabel: string;
    leftVal: string;
    midLabel: string;
    midVal: string;
    rightLabel: string;
    rightVal: string;
  }> = [
    {
      row: 3,
      leftLabel: 'REGION',
      leftVal: schoolProfile?.region?.trim() || '—',
      midLabel: 'DIVISION',
      midVal: schoolProfile?.division?.trim() || '—',
      rightLabel: 'SCHOOL YEAR',
      rightVal: schoolYear,
    },
    {
      row: 4,
      leftLabel: 'SCHOOL NAME',
      leftVal: schoolProfile?.schoolName?.trim() || '—',
      midLabel: 'SCHOOL ID',
      midVal: schoolProfile?.schoolId?.trim() || '—',
      rightLabel: 'GRADING FORMULA',
      rightVal: gradingProfile.name,
    },
    {
      row: 5,
      leftLabel: 'GRADE & SECTION',
      leftVal: `Grade ${classSection.gradeLevel} - ${classSection.section}`,
      midLabel: 'SUBJECT',
      midVal: classSection.subject,
      rightLabel: 'TEACHER',
      rightVal: schoolProfile?.teacherName?.trim() || '—',
    },
  ];

  for (const m of metaRows) {
    const r = sheet.getRow(m.row);
    r.height = 19;

    sheet.getCell(m.row, 1).value = m.leftLabel;
    sheet.getCell(m.row, 1).font = { size: 9, bold: true, color: { argb: COLORS.textMuted } };
    sheet.getCell(m.row, 2).value = m.leftVal;
    sheet.getCell(m.row, 2).font = { size: 10, bold: true, color: { argb: COLORS.textDark } };

    sheet.getCell(m.row, 3).value = m.midLabel;
    sheet.getCell(m.row, 3).font = { size: 9, bold: true, color: { argb: COLORS.textMuted } };
    if (metaColRightLabel > 4) {
      sheet.mergeCells(m.row, 4, m.row, metaColRightLabel - 1);
    }
    sheet.getCell(m.row, 4).value = m.midVal;
    sheet.getCell(m.row, 4).font = { size: 10, bold: true, color: { argb: COLORS.textDark } };

    sheet.getCell(m.row, metaColRightLabel).value = m.rightLabel;
    sheet.getCell(m.row, metaColRightLabel).font = {
      size: 9,
      bold: true,
      color: { argb: COLORS.textMuted },
    };
    if (totalCols > metaColRightLabel + 1) {
      sheet.mergeCells(m.row, metaColRightLabel + 1, m.row, totalCols);
    }
    sheet.getCell(m.row, metaColRightLabel + 1).value = m.rightVal;
    sheet.getCell(m.row, metaColRightLabel + 1).font = {
      size: 10,
      bold: true,
      color: { argb: COLORS.textDark },
    };

    for (let c = 1; c <= totalCols; c++) {
      const cell = sheet.getCell(m.row, c);
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.slateSubtle } };
      cell.border = THIN_BORDER;
      cell.alignment = { vertical: 'middle', horizontal: 'left' };
    }
  }

  sheet.getRow(6).height = 8;
}

export function buildTransmutationSheet(
  workbook: ExcelJS.Workbook,
  gradingProfile: GradingProfile,
): { customLastRow: number } {
  const sheet = workbook.addWorksheet('HELPER');

  sheet.mergeCells('A1:C1');
  const titleCell = sheet.getCell('A1');
  titleCell.value = '2026 Revised K-12 Trimester — Transmutation Table (2026_v1.0)';
  titleCell.font = { name: 'Calibri', size: 12, bold: true, color: { argb: COLORS.white } };
  titleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.navy } };
  titleCell.alignment = { vertical: 'middle', horizontal: 'center' };
  sheet.getRow(1).height = 24;

  const headers = ['Min Initial Grade', 'Max Initial Grade', 'Transmuted Grade'];
  headers.forEach((h, idx) => {
    const cell = sheet.getCell(2, idx + 1);
    cell.value = h;
    cell.font = { bold: true, size: 10, color: { argb: COLORS.navy } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.slateHeader } };
    cell.border = THIN_BORDER;
    cell.alignment = { vertical: 'middle', horizontal: 'center' };
  });
  sheet.getRow(2).height = 20;

  // Ascending sort by min is strictly required for Excel VLOOKUP(..., TRUE)
  const ascendingDepEd = [...DEPED_TRANSMUTATION_TABLE].sort((a, b) => a.min - b.min);
  ascendingDepEd.forEach((bracket, idx) => {
    const rowNum = 3 + idx;
    const minCell = sheet.getCell(rowNum, 1);
    const maxCell = sheet.getCell(rowNum, 2);
    const transCell = sheet.getCell(rowNum, 3);

    minCell.value = bracket.min;
    minCell.numFmt = '0.00';
    maxCell.value = bracket.max;
    maxCell.numFmt = '0.00';
    transCell.value = bracket.transmuted;
    transCell.numFmt = '0';

    const failing = bracket.transmuted < 75;
    [minCell, maxCell, transCell].forEach((c) => {
      c.border = THIN_BORDER;
      c.alignment = { vertical: 'middle', horizontal: 'center' };
      if (failing) {
        c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.redBg } };
        c.font = { color: { argb: COLORS.redText }, bold: c === transCell };
      } else {
        c.font = { color: { argb: COLORS.textDark }, bold: c === transCell };
      }
    });
  });

  sheet.getColumn(1).width = 20;
  sheet.getColumn(2).width = 20;
  sheet.getColumn(3).width = 20;

  let customLastRow = 2;
  const customBrackets = gradingProfile.customBrackets ?? [];
  if (gradingProfile.transmutationMode === 'custom' && customBrackets.length > 0) {
    sheet.mergeCells('E1:F1');
    const cTitle = sheet.getCell('E1');
    cTitle.value = 'Custom Transmutation Brackets';
    cTitle.font = { name: 'Calibri', size: 12, bold: true, color: { argb: COLORS.white } };
    cTitle.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.royalBlue } };
    cTitle.alignment = { vertical: 'middle', horizontal: 'center' };

    ['Min Score', 'Transmuted Grade'].forEach((h, idx) => {
      const cell = sheet.getCell(2, 5 + idx);
      cell.value = h;
      cell.font = { bold: true, size: 10, color: { argb: COLORS.navy } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.slateHeader } };
      cell.border = THIN_BORDER;
      cell.alignment = { vertical: 'middle', horizontal: 'center' };
    });

    const ascendingCustom = [...customBrackets].sort((a, b) => a.minScore - b.minScore);
    ascendingCustom.forEach((b, idx) => {
      const rowNum = 3 + idx;
      const minCell = sheet.getCell(rowNum, 5);
      const transCell = sheet.getCell(rowNum, 6);
      minCell.value = b.minScore;
      minCell.numFmt = '0.00';
      transCell.value = b.transmutedGrade;
      transCell.numFmt = '0.00';

      [minCell, transCell].forEach((c) => {
        c.border = THIN_BORDER;
        c.alignment = { vertical: 'middle', horizontal: 'center' };
      });
    });

    customLastRow = 2 + ascendingCustom.length;
    sheet.getColumn(5).width = 18;
    sheet.getColumn(6).width = 20;
  }

  return { customLastRow };
}

export function buildQuarterSheet(
  workbook: ExcelJS.Workbook,
  quarter: Quarter,
  data: DepEdExportData,
  maleStudents: Student[],
  femaleStudents: Student[],
  submissionLookup: Map<string, Submission>,
  customLastRow: number,
  sheetName?: string,
): QuarterSheetMeta {
  const sheet = workbook.addWorksheet(sheetName ?? `TERM ${quarter}`);
  const { gradingProfile, assessments, submissions } = data;

  const quarterAssessments = assessments
    .filter((a) => a.deletedAt === null && a.quarter === quarter)
    .sort((a, b) => a.orderIndex - b.orderIndex);

  // Build column layout across categories
  const categoryLayouts: CategoryColumnLayout[] = [];
  let currentCol = 4; // Col 1=No., Col 2=Name, Col 3=LRN

  for (const cat of gradingProfile.categories) {
    const catAssessments = quarterAssessments.filter(
      (a) => a.categoryId === cat.id && !(a.domainGroupId && a.totalPoints <= 0),
    );
    const itemCount = Math.max(1, catAssessments.length);
    const startCol = currentCol;
    const endCol = startCol + itemCount - 1;
    const totalCol = endCol + 1;
    const psCol = totalCol + 1;
    const wsCol = psCol + 1;

    categoryLayouts.push({
      category: cat,
      assessments: catAssessments,
      startCol,
      endCol,
      startColLetter: colIndexToLetter(startCol),
      endColLetter: colIndexToLetter(endCol),
      totalCol,
      totalColLetter: colIndexToLetter(totalCol),
      psCol,
      psColLetter: colIndexToLetter(psCol),
      wsCol,
      wsColLetter: colIndexToLetter(wsCol),
      hasRealAssessments: catAssessments.length > 0,
    });

    currentCol = wsCol + 1;
  }

  const initialGradeCol = currentCol;
  const initialGradeColLetter = colIndexToLetter(initialGradeCol);
  const quarterlyGradeCol = initialGradeCol + 1;
  const quarterlyGradeColLetter = colIndexToLetter(quarterlyGradeCol);
  const totalCols = quarterlyGradeCol;

  // Set column widths
  sheet.getColumn(1).width = 6;
  sheet.getColumn(2).width = 30;
  sheet.getColumn(3).width = 16;
  for (const layout of categoryLayouts) {
    for (let c = layout.startCol; c <= layout.endCol; c++) {
      sheet.getColumn(c).width = 12;
    }
    sheet.getColumn(layout.totalCol).width = 9;
    sheet.getColumn(layout.psCol).width = 9;
    sheet.getColumn(layout.wsCol).width = 9;
  }
  sheet.getColumn(initialGradeCol).width = 13;
  sheet.getColumn(quarterlyGradeCol).width = 15;

  // Rows 1-6: School & Class Metadata Header Block
  applyHeaderBlock(sheet, totalCols, `CLASS RECORD — TERM ${quarter}`, data);

  // Rows 7-9: Table Header Rows
  sheet.getRow(7).height = 24;
  sheet.getRow(8).height = 26;
  sheet.getRow(9).height = 18;

  const fixedCols: Array<{ col: number; label: string }> = [
    { col: 1, label: 'No.' },
    { col: 2, label: "LEARNERS' NAMES" },
    { col: 3, label: 'LRN' },
    { col: initialGradeCol, label: 'Initial Grade' },
    { col: quarterlyGradeCol, label: 'Term Grade' },
  ];

  for (const fc of fixedCols) {
    sheet.mergeCells(7, fc.col, 9, fc.col);
    const cell = sheet.getCell(7, fc.col);
    cell.value = fc.label;
    cell.font = { bold: true, size: 10, color: { argb: COLORS.white } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.navy } };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    for (let r = 7; r <= 9; r++) {
      sheet.getCell(r, fc.col).border = THIN_BORDER;
    }
  }

  for (const layout of categoryLayouts) {
    const { category: cat } = layout;
    sheet.mergeCells(7, layout.startCol, 7, layout.wsCol);
    const groupCell = sheet.getCell(7, layout.startCol);
    groupCell.value =
      gradingProfile.mode === 'weighted'
        ? `${cat.name.toUpperCase()} (${cat.code} · ${cat.weight}%)`
        : `${cat.name.toUpperCase()} (${cat.code})`;
    groupCell.font = { bold: true, size: 10, color: { argb: COLORS.white } };
    groupCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.royalBlue } };
    groupCell.alignment = { vertical: 'middle', horizontal: 'center' };
    for (let c = layout.startCol; c <= layout.wsCol; c++) {
      sheet.getCell(7, c).border = THIN_BORDER;
    }

    if (!layout.hasRealAssessments) {
      const noItemCell = sheet.getCell(8, layout.startCol);
      noItemCell.value = 'No items';
      noItemCell.font = { italic: true, size: 9, color: { argb: COLORS.textMuted } };
      noItemCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.slateHeader } };
      noItemCell.alignment = { vertical: 'middle', horizontal: 'center' };
      noItemCell.border = THIN_BORDER;

      const dateCell = sheet.getCell(9, layout.startCol);
      dateCell.value = '—';
      dateCell.font = { size: 8, color: { argb: COLORS.textMuted } };
      dateCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.slateHeader } };
      dateCell.alignment = { vertical: 'middle', horizontal: 'center' };
      dateCell.border = THIN_BORDER;
    } else {
      layout.assessments.forEach((assessment, idx) => {
        const col = layout.startCol + idx;
        const itemCell = sheet.getCell(8, col);
        itemCell.value = `#${idx + 1} ${assessment.title}`;
        itemCell.font = { bold: true, size: 9, color: { argb: COLORS.textDark } };
        itemCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.slateHeader } };
        itemCell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
        itemCell.border = THIN_BORDER;

        const dateCell = sheet.getCell(9, col);
        dateCell.value = assessment.date;
        dateCell.font = { size: 8, color: { argb: COLORS.textMuted } };
        dateCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.slateHeader } };
        dateCell.alignment = { vertical: 'middle', horizontal: 'center' };
        dateCell.border = THIN_BORDER;
      });
    }

    const summaryCols: Array<{ col: number; label: string }> = [
      { col: layout.totalCol, label: 'Total' },
      { col: layout.psCol, label: 'PS' },
      { col: layout.wsCol, label: 'WS' },
    ];
    for (const sc of summaryCols) {
      sheet.mergeCells(8, sc.col, 9, sc.col);
      const cell = sheet.getCell(8, sc.col);
      cell.value = sc.label;
      cell.font = { bold: true, size: 9, color: { argb: COLORS.navy } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.slateHeader } };
      cell.alignment = { vertical: 'middle', horizontal: 'center' };
      sheet.getCell(8, sc.col).border = THIN_BORDER;
      sheet.getCell(9, sc.col).border = THIN_BORDER;
    }
  }

  // Row 10: Highest Possible Score (HPS) row
  sheet.getRow(10).height = 20;
  sheet.getCell(10, 1).value = '';
  sheet.getCell(10, 2).value = 'HIGHEST POSSIBLE SCORE (HPS)';
  sheet.getCell(10, 3).value = '';

  for (const layout of categoryLayouts) {
    let catHps = 0;
    if (!layout.hasRealAssessments) {
      sheet.getCell(10, layout.startCol).value = 0;
      sheet.getCell(10, layout.startCol).numFmt = '0';
    } else {
      layout.assessments.forEach((assessment, idx) => {
        const col = layout.startCol + idx;
        catHps += assessment.totalPoints;
        const c = sheet.getCell(10, col);
        c.value = assessment.totalPoints;
        c.numFmt = '0.##';
      });
    }

    const totalHpsCell = sheet.getCell(10, layout.totalCol);
    totalHpsCell.value = {
      formula: `SUM(${layout.startColLetter}10:${layout.endColLetter}10)`,
      result: catHps,
    };
    totalHpsCell.numFmt = '0.##';

    const psHpsCell = sheet.getCell(10, layout.psCol);
    psHpsCell.value = 100;
    psHpsCell.numFmt = '0.00';

    const wsHpsCell = sheet.getCell(10, layout.wsCol);
    if (gradingProfile.mode === 'weighted') {
      wsHpsCell.value = layout.category.weight / 100;
      wsHpsCell.numFmt = '0.00%';
    } else {
      wsHpsCell.value = '—';
    }
  }

  const igHpsCell = sheet.getCell(10, initialGradeCol);
  igHpsCell.value = 100;
  igHpsCell.numFmt = '0.00';

  const qgHpsCell = sheet.getCell(10, quarterlyGradeCol);
  qgHpsCell.value = 100;
  qgHpsCell.numFmt = '0';

  for (let c = 1; c <= totalCols; c++) {
    const cell = sheet.getCell(10, c);
    cell.font = { bold: true, size: 9, color: { argb: COLORS.amberText } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.amberLight } };
    cell.border = THIN_BORDER;
    if (c !== 2) {
      cell.alignment = { vertical: 'middle', horizontal: 'center' };
    } else {
      cell.alignment = { vertical: 'middle', horizontal: 'left' };
    }
  }

  // Freeze learner names & headers
  sheet.views = [{ state: 'frozen', xSplit: 3, ySplit: 10 }];

  const studentRowMap = new Map<string, number>();
  let currentRow = 11;
  let firstStudentRow: number | null = null;
  let lastStudentRow: number | null = null;

  const groups: Array<{ label: string; list: Student[] }> = [
    { label: 'MALE', list: maleStudents },
    { label: 'FEMALE', list: femaleStudents },
  ];

  // Reusable points-mode denominator across all categories
  const allSumIfHpsParts = categoryLayouts.map(
    (l) =>
      `SUMIF(${l.startColLetter}{ROW}:${l.endColLetter}{ROW},">=0",${l.startColLetter}$10:${l.endColLetter}$10)`,
  );

  for (const group of groups) {
    if (group.list.length === 0) continue;

    // Group divider row
    sheet.mergeCells(currentRow, 1, currentRow, totalCols);
    const dividerCell = sheet.getCell(currentRow, 1);
    dividerCell.value = `${group.label} (${group.list.length})`;
    dividerCell.font = { bold: true, size: 9, color: { argb: COLORS.navy } };
    dividerCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.slateHeader } };
    dividerCell.alignment = { vertical: 'middle', horizontal: 'left' };
    sheet.getRow(currentRow).height = 19;
    for (let c = 1; c <= totalCols; c++) {
      sheet.getCell(currentRow, c).border = THIN_BORDER;
    }
    currentRow++;

    group.list.forEach((student, idx) => {
      const r = currentRow;
      if (firstStudentRow === null) firstStudentRow = r;
      lastStudentRow = r;
      studentRowMap.set(student.id, r);
      sheet.getRow(r).height = 20;

      const gradeRes = computeStudentQuarterGrade(
        student.id,
        quarterAssessments,
        submissions,
        gradingProfile,
      );

      const numCell = sheet.getCell(r, 1);
      numCell.value = idx + 1;
      numCell.alignment = { vertical: 'middle', horizontal: 'center' };
      numCell.border = THIN_BORDER;

      const nameCell = sheet.getCell(r, 2);
      nameCell.value = formatStudentDisplayName(student);
      nameCell.alignment = { vertical: 'middle', horizontal: 'left' };
      nameCell.font = { bold: true, size: 10, color: { argb: COLORS.textDark } };
      nameCell.border = THIN_BORDER;

      const lrnCell = sheet.getCell(r, 3);
      lrnCell.value = student.lrn || '';
      lrnCell.numFmt = '@';
      lrnCell.alignment = { vertical: 'middle', horizontal: 'center' };
      lrnCell.border = THIN_BORDER;

      const allPointsDenomExpr = allSumIfHpsParts
        .map((p) => p.replaceAll('{ROW}', String(r)))
        .join('+');
      const allItemRanges = categoryLayouts.map(
        (l) => `${l.startColLetter}${r}:${l.endColLetter}${r}`,
      );

      for (const layout of categoryLayouts) {
        const catRes = gradeRes.categories[layout.category.id];
        const hasCatScores = (catRes?.gradedCount ?? 0) > 0;

        if (!layout.hasRealAssessments) {
          const emptyCell = sheet.getCell(r, layout.startCol);
          emptyCell.value = null;
          emptyCell.alignment = { vertical: 'middle', horizontal: 'center' };
          emptyCell.border = THIN_BORDER;
        } else {
          layout.assessments.forEach((assessment, aIdx) => {
            const col = layout.startCol + aIdx;
            const cell = sheet.getCell(r, col);
            const sub = submissionLookup.get(`${assessment.id}:${student.id}`);

            if (sub?.status === 'excused') {
              cell.value = 'EX';
              cell.font = { bold: true, size: 9, color: { argb: COLORS.amberText } };
              cell.fill = {
                type: 'pattern',
                pattern: 'solid',
                fgColor: { argb: COLORS.amberExcused },
              };
            } else if (sub && sub.score !== null && sub.score !== undefined) {
              cell.value = sub.score;
              cell.numFmt = '0.##';
            } else {
              cell.value = null;
            }
            cell.alignment = { vertical: 'middle', horizontal: 'center' };
            cell.border = THIN_BORDER;
          });
        }

        const rangeRef = `${layout.startColLetter}${r}:${layout.endColLetter}${r}`;
        const hpsRangeRef = `${layout.startColLetter}$10:${layout.endColLetter}$10`;
        const sumIfDenom = `SUMIF(${rangeRef},">=0",${hpsRangeRef})`;

        // Category Total
        const totalCell = sheet.getCell(r, layout.totalCol);
        totalCell.value = {
          formula: `IF(COUNT(${rangeRef})>0,SUM(${rangeRef}),"")`,
          result: hasCatScores ? catRes.total : '',
        };
        totalCell.numFmt = '0.##';
        totalCell.font = { bold: true, size: 10, color: { argb: COLORS.textDark } };
        totalCell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: COLORS.slateSubtle },
        };
        totalCell.alignment = { vertical: 'middle', horizontal: 'right' };
        totalCell.border = THIN_BORDER;

        // Category PS (supports sub-weighted items like DO 015 Examinations: ST1=30%, ST2=30%, TE=40%)
        const hasSubWeights = layout.assessments.some(
          (a) => typeof a.subWeight === 'number' && a.subWeight > 0,
        );
        let psFormula: string;
        if (hasSubWeights && layout.hasRealAssessments) {
          const numParts: string[] = [];
          const denParts: string[] = [];
          layout.assessments.forEach((assessment, aIdx) => {
            const sw = assessment.subWeight ?? 0;
            if (sw <= 0 || assessment.totalPoints <= 0) return;
            const colLetter = colIndexToLetter(layout.startCol + aIdx);
            const cellRef = `${colLetter}${r}`;
            const hpsRef = `${colLetter}$10`;
            numParts.push(`IF(ISNUMBER(${cellRef}),(${cellRef}/${hpsRef})*100*${sw},0)`);
            denParts.push(`IF(ISNUMBER(${cellRef}),${sw},0)`);
          });
          if (denParts.length > 0) {
            const denExpr = denParts.join('+');
            const numExpr = numParts.join('+');
            psFormula = `IF((${denExpr})>0,(${numExpr})/(${denExpr}),"")`;
          } else {
            psFormula = `IF(${sumIfDenom}>0,(${layout.totalColLetter}${r}/${sumIfDenom})*100,"")`;
          }
        } else {
          psFormula = `IF(${sumIfDenom}>0,(${layout.totalColLetter}${r}/${sumIfDenom})*100,"")`;
        }

        const psCell = sheet.getCell(r, layout.psCol);
        psCell.value = {
          formula: psFormula,
          result: hasCatScores ? roundToTwoDecimals(catRes.ps) : '',
        };
        psCell.numFmt = '0.00';
        psCell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: COLORS.slateSubtle },
        };
        psCell.alignment = { vertical: 'middle', horizontal: 'right' };
        psCell.border = THIN_BORDER;

        // Category WS
        const wsCell = sheet.getCell(r, layout.wsCol);
        let wsFormula: string;
        if (gradingProfile.mode === 'weighted') {
          wsFormula = `IF(${layout.psColLetter}${r}="","",${layout.psColLetter}${r}*${layout.wsColLetter}$10)`;
        } else if (gradingProfile.mode === 'points') {
          wsFormula = `IF((${allPointsDenomExpr})>0,IF(${layout.totalColLetter}${r}="","",(${layout.totalColLetter}${r}/(${allPointsDenomExpr}))*100),"")`;
        } else {
          wsFormula = `IF(${layout.psColLetter}${r}="","",${layout.psColLetter}${r}*${layout.category.weight / 100})`;
        }

        wsCell.value = {
          formula: wsFormula,
          result: hasCatScores ? roundToTwoDecimals(catRes.ws) : '',
        };
        wsCell.numFmt = '0.00';
        wsCell.font = { bold: true, size: 10, color: { argb: COLORS.navy } };
        wsCell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: COLORS.slateHeader },
        };
        wsCell.alignment = { vertical: 'middle', horizontal: 'right' };
        wsCell.border = THIN_BORDER;
      }

      // Initial Grade
      const igCell = sheet.getCell(r, initialGradeCol);
      let igFormula: string;
      if (gradingProfile.mode === 'points') {
        igFormula = `IF((${allPointsDenomExpr})>0,ROUND((SUM(${allItemRanges.join(',')})/(${allPointsDenomExpr}))*100,2),"")`;
      } else if (gradingProfile.mode === 'expression') {
        const codeToRef: Record<string, string> = {};
        for (const layout of categoryLayouts) {
          codeToRef[layout.category.code] = `${layout.psColLetter}${r}`;
        }
        const expr = gradingProfile.formulaExpression?.trim() ?? '';
        if (expr.length > 0) {
          try {
            const excelExpr = convertFormulaExpressionToExcel(expr, codeToRef);
            igFormula = `IF(COUNT(${allItemRanges.join(',')})>0,IFERROR(ROUND(${excelExpr},2),0),"")`;
          } catch {
            igFormula = '0';
          }
        } else {
          igFormula = '0';
        }
      } else {
        // Weighted mode: normalize by active weights so partial quarters stay accurate
        const activeWeightExpr = categoryLayouts
          .map((l) => `IF(ISNUMBER(${l.wsColLetter}${r}),${l.wsColLetter}$10,0)`)
          .join('+');
        const activeWsSumExpr = categoryLayouts
          .map((l) => `IF(ISNUMBER(${l.wsColLetter}${r}),${l.wsColLetter}${r},0)`)
          .join('+');
        igFormula = `IF((${activeWeightExpr})>0,ROUND((${activeWsSumExpr})/(${activeWeightExpr}),2),"")`;
      }

      igCell.value = {
        formula: igFormula,
        result: gradeRes.hasAnyScores ? gradeRes.initialGrade : '',
      };
      igCell.numFmt = '0.00';
      igCell.font = { bold: true, size: 10, color: { argb: COLORS.textDark } };
      igCell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: COLORS.slateSubtle },
      };
      igCell.alignment = { vertical: 'middle', horizontal: 'right' };
      igCell.border = THIN_BORDER;

      // Quarterly (Transmuted) Grade
      const qgCell = sheet.getCell(r, quarterlyGradeCol);
      const igRef = `${initialGradeColLetter}${r}`;
      let qgFormula: string;
      let qgNumFmt = '0';

      if (gradingProfile.transmutationMode === 'deped') {
        qgFormula = `IF(${igRef}="","",VLOOKUP(ROUND(MIN(100,MAX(0,${igRef})),2),HELPER!$A$3:$C$43,3,TRUE))`;
      } else if (gradingProfile.transmutationMode === 'zero_based') {
        qgFormula = `IF(${igRef}="","",MAX(60,ROUND(MIN(100,MAX(0,${igRef})),0)))`;
      } else if (
        gradingProfile.transmutationMode === 'custom' &&
        (gradingProfile.customBrackets?.length ?? 0) > 0 &&
        customLastRow >= 3
      ) {
        qgFormula = `IF(${igRef}="","",IF(ROUND(${igRef},2)<HELPER!$E$3,HELPER!$F$3,VLOOKUP(ROUND(${igRef},2),HELPER!$E$3:$F$${customLastRow},2,TRUE)))`;
      } else {
        qgFormula = `IF(${igRef}="","",ROUND(${igRef},2))`;
        qgNumFmt = '0.00';
      }

      qgCell.value = {
        formula: qgFormula,
        result: gradeRes.transmutedGrade ?? '',
      };
      qgCell.numFmt = qgNumFmt;
      qgCell.alignment = { vertical: 'middle', horizontal: 'center' };
      qgCell.border = THIN_BORDER;

      if (gradeRes.isPassing === false) {
        qgCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.redBg } };
        qgCell.font = { bold: true, size: 11, color: { argb: COLORS.redText } };
      } else if (gradeRes.isPassing === true) {
        qgCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.greenBg } };
        qgCell.font = { bold: true, size: 11, color: { argb: COLORS.greenText } };
      } else {
        qgCell.font = { bold: true, size: 11, color: { argb: COLORS.textMuted } };
      }

      currentRow++;
    });
  }

  // Conditional formatting for live Excel edits below passing grade
  if (firstStudentRow !== null && lastStudentRow !== null) {
    sheet.addConditionalFormatting({
      ref: `${quarterlyGradeColLetter}${firstStudentRow}:${quarterlyGradeColLetter}${lastStudentRow}`,
      rules: [
        {
          type: 'cellIs',
          operator: 'lessThan',
          priority: 1,
          formulae: [gradingProfile.passingGrade],
          style: {
            fill: { type: 'pattern', pattern: 'solid', bgColor: { argb: COLORS.redBg } },
            font: { color: { argb: COLORS.redText }, bold: true },
          },
        },
      ],
    });
  }

  // Disclaimer footer
  const footerRow = currentRow + 1;
  sheet.mergeCells(footerRow, 1, footerRow, totalCols);
  const footerCell = sheet.getCell(footerRow, 1);
  footerCell.value = NON_AFFILIATION_DISCLAIMER;
  footerCell.font = { italic: true, size: 9, color: { argb: COLORS.textMuted } };
  footerCell.alignment = { vertical: 'middle', horizontal: 'left' };

  return {
    quarterlyGradeColLetter,
    studentRowMap,
  };
}

function buildSummarySheet(
  workbook: ExcelJS.Workbook,
  data: DepEdExportData,
  maleStudents: Student[],
  femaleStudents: Student[],
  quarterMetaMap: Record<Quarter, QuarterSheetMeta>,
): void {
  const sheet = workbook.addWorksheet('FINAL GRADES');
  const { gradingProfile, assessments, submissions } = data;
  const totalCols = 9; // No., Name, LRN, Term 1, Term 2, Term 3, Final Grade, Descriptor, Remarks

  sheet.getColumn(1).width = 6;
  sheet.getColumn(2).width = 30;
  sheet.getColumn(3).width = 16;
  sheet.getColumn(4).width = 11;
  sheet.getColumn(5).width = 11;
  sheet.getColumn(6).width = 11;
  sheet.getColumn(7).width = 14;
  sheet.getColumn(8).width = 16;
  sheet.getColumn(9).width = 16;

  applyHeaderBlock(sheet, totalCols, 'SUMMARY OF FINAL GRADES (TRIMESTER)', data);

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

  const assessmentsByQuarter: Record<Quarter, Assessment[]> = {
    1: [],
    2: [],
    3: [],
  };
  for (const a of assessments) {
    if (a.deletedAt === null && (a.quarter === 1 || a.quarter === 2 || a.quarter === 3)) {
      assessmentsByQuarter[a.quarter].push(a);
    }
  }

  let currentRow = 8;
  let firstStudentRow: number | null = null;
  let lastStudentRow: number | null = null;

  const groups: Array<{ label: string; list: Student[] }> = [
    { label: 'MALE', list: maleStudents },
    { label: 'FEMALE', list: femaleStudents },
  ];

  for (const group of groups) {
    if (group.list.length === 0) continue;

    sheet.mergeCells(currentRow, 1, currentRow, totalCols);
    const dividerCell = sheet.getCell(currentRow, 1);
    dividerCell.value = `${group.label} (${group.list.length})`;
    dividerCell.font = { bold: true, size: 9, color: { argb: COLORS.navy } };
    dividerCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.slateHeader } };
    dividerCell.alignment = { vertical: 'middle', horizontal: 'left' };
    sheet.getRow(currentRow).height = 19;
    for (let c = 1; c <= totalCols; c++) {
      sheet.getCell(currentRow, c).border = THIN_BORDER;
    }
    currentRow++;

    group.list.forEach((student, idx) => {
      const r = currentRow;
      if (firstStudentRow === null) firstStudentRow = r;
      lastStudentRow = r;
      sheet.getRow(r).height = 20;

      const qGrades: Record<Quarter, number | null> = {
        1: null,
        2: null,
        3: null,
      };
      for (const q of QUARTERS) {
        qGrades[q] = computeStudentQuarterGrade(
          student.id,
          assessmentsByQuarter[q],
          submissions,
          gradingProfile,
        ).transmutedGrade;
      }
      const summary = computeStudentFinalSummary(
        student.id,
        qGrades,
        gradingProfile.passingGrade,
      );

      const numCell = sheet.getCell(r, 1);
      numCell.value = idx + 1;
      numCell.alignment = { vertical: 'middle', horizontal: 'center' };
      numCell.border = THIN_BORDER;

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

      QUARTERS.forEach((q, qIdx) => {
        const col = 4 + qIdx;
        const meta = quarterMetaMap[q];
        const qRow = meta.studentRowMap.get(student.id);
        const qCol = meta.quarterlyGradeColLetter;
        const qCell = sheet.getCell(r, col);

        if (qRow !== undefined) {
          qCell.value = {
            formula: `IF('TERM ${q}'!${qCol}${qRow}="","",ROUND('TERM ${q}'!${qCol}${qRow},0))`,
            result: summary.quarterGrades[q] ?? '',
          };
        } else {
          qCell.value = '';
        }

        qCell.numFmt = '0';
        qCell.alignment = { vertical: 'middle', horizontal: 'center' };
        qCell.border = THIN_BORDER;

        const val = summary.quarterGrades[q];
        if (val !== null && val < gradingProfile.passingGrade) {
          qCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.redBg } };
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

      if (summary.finalGrade !== null && summary.finalGrade < gradingProfile.passingGrade) {
        finalCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.redBg } };
        finalCell.font = { bold: true, size: 11, color: { argb: COLORS.redText } };
      } else if (summary.finalGrade !== null) {
        finalCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.greenBg } };
        finalCell.font = { bold: true, size: 11, color: { argb: COLORS.greenText } };
      } else {
        finalCell.font = { bold: true, size: 11, color: { argb: COLORS.textMuted } };
      }

      const descriptorCell = sheet.getCell(r, 8);
      descriptorCell.value = {
        formula: `IF(G${r}="","",IF(G${r}>=90,"Advancing",IF(G${r}>=80,"Benchmarking",IF(G${r}>=75,"Connecting",IF(G${r}>=65,"Developing","Emerging")))))`,
        result: summary.finalGrade !== null ? getGradeDescriptor(summary.finalGrade) : '',
      };
      descriptorCell.alignment = { vertical: 'middle', horizontal: 'center' };
      descriptorCell.font = { size: 9, color: { argb: COLORS.textDark } };
      descriptorCell.border = THIN_BORDER;

      const remarksCell = sheet.getCell(r, 9);
      remarksCell.value = {
        formula: `IF(G${r}="","IN PROGRESS",IF(G${r}>=${gradingProfile.passingGrade},"PASSED","FAILED"))`,
        result: summary.remark,
      };
      remarksCell.alignment = { vertical: 'middle', horizontal: 'center' };
      remarksCell.border = THIN_BORDER;

      if (summary.remark === 'FAILED') {
        remarksCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.redBg } };
        remarksCell.font = { bold: true, size: 10, color: { argb: COLORS.redText } };
      } else if (summary.remark === 'PASSED') {
        remarksCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.greenBg } };
        remarksCell.font = { bold: true, size: 10, color: { argb: COLORS.greenText } };
      } else {
        remarksCell.font = { size: 9, color: { argb: COLORS.textMuted } };
      }

      currentRow++;
    });
  }

  if (firstStudentRow !== null && lastStudentRow !== null) {
    sheet.addConditionalFormatting({
      ref: `D${firstStudentRow}:H${lastStudentRow}`,
      rules: [
        {
          type: 'cellIs',
          operator: 'lessThan',
          priority: 1,
          formulae: [gradingProfile.passingGrade],
          style: {
            fill: { type: 'pattern', pattern: 'solid', bgColor: { argb: COLORS.redBg } },
            font: { color: { argb: COLORS.redText }, bold: true },
          },
        },
      ],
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
 * Builds the complete DepEd-compatible E-Class Record ExcelJS workbook with
 * Term 1–3, Summary, and Transmutation worksheets and live Excel formulas.
 */
export async function buildDepEdWorkbook(data: DepEdExportData): Promise<ExcelJS.Workbook> {
  const ExcelJSModule = await getExcelJS();
  const workbook = new ExcelJSModule.Workbook();
  workbook.creator = 'GuroHelper';
  workbook.created = new Date();
  workbook.modified = new Date();
  workbook.calcProperties.fullCalcOnLoad = true;

  const activeStudents = data.students.filter((s) => s.deletedAt === null);
  const maleStudents = sortStudentsAlphabetically(
    activeStudents.filter((s) => s.gender === 'M'),
  );
  const femaleStudents = sortStudentsAlphabetically(
    activeStudents.filter((s) => s.gender === 'F'),
  );

  const submissionLookup = new Map<string, Submission>();
  for (const sub of data.submissions) {
    if (sub.deletedAt === null) {
      submissionLookup.set(`${sub.assessmentId}:${sub.studentId}`, sub);
    }
  }

  // Create worksheets in exact display order: TERM 1, TERM 2, TERM 3, FINAL GRADES, HELPER
  const customBracketsCount =
    data.gradingProfile.transmutationMode === 'custom'
      ? (data.gradingProfile.customBrackets?.length ?? 0)
      : 0;
  const customLastRow = customBracketsCount > 0 ? 2 + customBracketsCount : 2;

  const quarterMetaMap = {} as Record<Quarter, QuarterSheetMeta>;
  for (const q of QUARTERS) {
    quarterMetaMap[q] = buildQuarterSheet(
      workbook,
      q,
      data,
      maleStudents,
      femaleStudents,
      submissionLookup,
      customLastRow,
    );
  }

  buildSummarySheet(workbook, data, maleStudents, femaleStudents, quarterMetaMap);
  buildTransmutationSheet(workbook, data.gradingProfile);

  return workbook;
}

/**
 * Serializes the DepEd workbook into an .xlsx binary ArrayBuffer.
 */
export async function generateDepEdXlsxBuffer(data: DepEdExportData): Promise<ArrayBuffer> {
  const workbook = await buildDepEdWorkbook(data);
  const buffer = await workbook.xlsx.writeBuffer();
  return buffer as ArrayBuffer;
}

export interface ExportWorkbookResult {
  filename: string;
  status: SaveOrShareStatus;
}

/**
 * Generates and triggers browser download (or iOS Share Sheet) of the 2026 Revised K-12 E-Class Record .xlsx workbook.
 */
export async function downloadDepEdWorkbook(data: DepEdExportData): Promise<ExportWorkbookResult> {
  const buffer = await generateDepEdXlsxBuffer(data);
  const filename = buildExportFilename(data.classSection);
  const mimeType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  const blob = new Blob([buffer], { type: mimeType });
  const status = await saveOrShareFile(blob, filename, mimeType);
  return { filename, status };
}

/**
 * Loads class data from Dexie, downloads the DepEd .xlsx workbook, and records
 * `lastExportedAt` in AppSettings so the Home setup checklist marks Step 4 done.
 */
export async function exportClassToXlsx(classId: string): Promise<ExportWorkbookResult> {
  const data = await loadClassExportData(classId);
  const result = await downloadDepEdWorkbook(data);
  if (result.status !== 'cancelled') {
    await updateSettings({ lastExportedAt: new Date().toISOString() });
  }
  return result;
}
