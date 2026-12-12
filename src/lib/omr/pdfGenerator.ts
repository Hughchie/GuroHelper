import { NON_AFFILIATION_DISCLAIMER } from '../../content/legal';
import type { AnswerKey, ClassSection, SchoolProfile } from '../../types/models';
import { computeOmrLayout } from './layout';

export interface OmrPdfOptions {
  answerKey: AnswerKey;
  classSection?: Pick<ClassSection, 'name' | 'gradeLevel' | 'section' | 'subject' | 'schoolYear'> | null;
  schoolProfile?: Pick<
    SchoolProfile,
    'schoolName' | 'schoolId' | 'region' | 'division' | 'teacherName' | 'schoolYear'
  > | null;
  assessmentTitle?: string;
  includeStudentNumberGrid?: boolean;
}

export function buildOmrPdfFilename(options: OmrPdfOptions): string {
  const rawTitle = options.assessmentTitle || options.answerKey.title || 'OMR-Sheet';
  const rawClass = options.classSection?.name || '';
  const combined = rawClass ? `${rawClass}_${rawTitle}` : rawTitle;
  const sanitized = combined
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 64);

  return `GuroHelper_OMR_${sanitized || 'Sheet'}.pdf`;
}

/**
 * Generates a crisp black-and-white printer-friendly A4 OMR bubble sheet PDF
 * matching `computeOmrLayout` coordinates. Dynamically imports `jspdf`.
 */
export async function generateOmrPdfBytes(options: OmrPdfOptions): Promise<Uint8Array> {
  const { jsPDF } = await import('jspdf');
  const { answerKey, classSection, schoolProfile, assessmentTitle } = options;
  const includeStudentNumberGrid = options.includeStudentNumberGrid ?? true;
  const layout = computeOmrLayout(answerKey);

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  // 1. Corner Fiducials (10mm x 10mm pure black squares)
  doc.setFillColor(0, 0, 0);
  for (const f of layout.fiducials) {
    doc.rect(f.xMm, f.yMm, f.sizeMm, f.sizeMm, 'F');
  }

  // 2. Top Header Block (kept safely within x: [24..186] away from top fiducials)
  const schoolTitle = schoolProfile?.schoolName?.trim() || 'GUROHELPER PRINTABLE OMR ANSWER SHEET';
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11.5);
  doc.text(schoolTitle, 25, 16);

  const metaParts: string[] = [];
  if (schoolProfile?.division) metaParts.push(schoolProfile.division);
  if (schoolProfile?.region) metaParts.push(schoolProfile.region);
  if (schoolProfile?.teacherName) metaParts.push(`Teacher: ${schoolProfile.teacherName}`);
  if (metaParts.length > 0) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(71, 85, 105);
    doc.text(metaParts.join('  |  '), 25, 21, { maxWidth: 160 });
  }

  // Assessment & Class Info
  const titleText = assessmentTitle?.trim() || answerKey.title;
  doc.setTextColor(0, 0, 0);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.text(titleText, 25, 27.5, { maxWidth: 160 });

  const subParts: string[] = [];
  if (classSection) {
    subParts.push(`${classSection.name} (${classSection.subject})`);
  }
  subParts.push(`Quarter ${answerKey.quarter}`);
  subParts.push(`${answerKey.items.length} Items`);
  subParts.push(`${answerKey.totalPoints} Points`);
  if (classSection?.schoolYear || schoolProfile?.schoolYear) {
    subParts.push(`SY ${classSection?.schoolYear || schoolProfile?.schoolYear}`);
  }
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(51, 65, 85);
  doc.text(subParts.join('   •   '), 25, 32.5, { maxWidth: 160 });

  // Horizontal rule below title block
  doc.setDrawColor(148, 163, 184);
  doc.setLineWidth(0.3);
  doc.line(25, 36, 186, 36);

  // 3. Learner Info Block (Left side, y: 40..67)
  const nameEndX = includeStudentNumberGrid ? 116 : 185;
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text('Name:', 25, 45);
  doc.setDrawColor(71, 85, 105);
  doc.setLineWidth(0.25);
  doc.line(36, 45.5, nameEndX, 45.5);

  doc.text('LRN:', 25, 53.5);
  doc.line(34, 54, Math.min(82, nameEndX), 54);
  if (includeStudentNumberGrid) {
    doc.text('Date:', 85, 53.5);
    doc.line(94, 54, 116, 54);
  } else {
    doc.text('Date:', 120, 53.5);
    doc.line(130, 54, 185, 54);
  }

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.1);
  doc.setTextColor(71, 85, 105);
  doc.text(
    'Instructions: Shade bubbles completely with a dark pen or pencil. Avoid stray marks.',
    25,
    58.5,
    { maxWidth: nameEndX - 25 },
  );
  doc.text(
    'Pen mistake? Draw a clear X over the wrong bubble and shade your final choice (teacher-reviewed).',
    25,
    62.3,
    { maxWidth: nameEndX - 25 },
  );
  doc.text('Do not fold, crumple, or mark the four black corner squares.', 25, 67.8, {
    maxWidth: nameEndX - 25,
  });

  // 4. Optional 2-Digit Student # Bubble Grid (Right side, y: 40..67)
  if (includeStudentNumberGrid) {
    const sg = layout.studentNumberGrid;
    doc.setDrawColor(100, 116, 139);
    doc.setLineWidth(0.3);
    doc.roundedRect(sg.boxMm.x, sg.boxMm.y, sg.boxMm.width, sg.boxMm.height, 1.5, 1.5, 'S');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(15, 23, 42);
    doc.text('STUDENT # (00–99)', sg.boxMm.x + 3, sg.boxMm.y + 4.5);

    doc.setFontSize(6.5);
    doc.setTextColor(71, 85, 105);
    doc.text('TENS', sg.tensLabelXMm, sg.tensYMm + 0.9);
    doc.text('ONES', sg.onesLabelXMm, sg.onesYMm + 0.9);

    for (const bubble of [...sg.tens, ...sg.ones]) {
      doc.setDrawColor(51, 65, 85);
      doc.setLineWidth(0.32);
      doc.circle(bubble.xMm, bubble.yMm, bubble.rMm, 'S');

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.5);
      doc.setTextColor(165, 165, 165);
      doc.text(bubble.label, bubble.xMm, bubble.yMm + 0.85, { align: 'center' });
    }
  }

  // Divider before answer grid
  doc.setDrawColor(15, 23, 42);
  doc.setLineWidth(0.4);
  doc.line(18, 70, 192, 70);

  // 5. Answer Grid Column Headers
  for (const col of layout.columnHeaders) {
    doc.setFillColor(241, 245, 249);
    doc.rect(col.xMm, col.yMm - 3.3, col.widthMm, 4.5, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(30, 41, 59);
    doc.text('#', col.xMm + 5.5, col.yMm, { align: 'right' });
    doc.text('ANSWER', col.xMm + (layout.columnCount === 3 ? 14 : 16), col.yMm);
  }

  // 6. Answer Rows
  for (const item of layout.items) {
    // Subtle alternating row band for readability
    if (item.row % 2 === 1) {
      const colX = layout.columnHeaders[item.column]?.xMm ?? 18;
      const colW = layout.columnHeaders[item.column]?.widthMm ?? 54;
      doc.setFillColor(248, 250, 252);
      doc.rect(
        colX,
        item.rowYMm - layout.rowHeightMm / 2,
        colW,
        layout.rowHeightMm,
        'F',
      );
    }

    // Item number
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(layout.columnCount === 3 ? 8 : 8.5);
    doc.setTextColor(15, 23, 42);
    doc.text(`${item.itemNumber}.`, item.numberXMm, item.rowYMm + 1.0, { align: 'right' });

    if (item.writeInBox) {
      const box = item.writeInBox;
      doc.setDrawColor(100, 116, 139);
      doc.setLineWidth(0.3);
      doc.rect(box.xMm, box.yMm, box.widthMm, box.heightMm, 'S');
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6);
      doc.setTextColor(160, 160, 160);
      doc.text('Write answer', box.xMm + 1.5, box.yMm + box.heightMm - 1.4);
    } else {
      for (const bubble of item.bubbles) {
        doc.setDrawColor(30, 41, 59);
        doc.setLineWidth(0.35);
        doc.circle(bubble.xMm, bubble.yMm, bubble.rMm, 'S');

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(layout.columnCount === 3 ? 7 : 7.5);
        doc.setTextColor(165, 165, 165);
        doc.text(bubble.label, bubble.xMm, bubble.yMm + 0.95, { align: 'center' });
      }
    }
  }

  // 7. Non-affiliation Footer (centered between bottom fiducials at x: 26..184)
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.5);
  doc.setTextColor(100, 116, 139);
  doc.text(NON_AFFILIATION_DISCLAIMER, 105, 281, {
    align: 'center',
    maxWidth: 156,
  });

  const arrayBuffer = doc.output('arraybuffer');
  return new Uint8Array(arrayBuffer);
}

/**
 * Generates and downloads an offline printable OMR Bubble Sheet PDF in the browser.
 * Returns the generated filename.
 */
export async function downloadOmrSheetPdf(options: OmrPdfOptions): Promise<string> {
  const bytes = await generateOmrPdfBytes(options);
  const filename = buildOmrPdfFilename(options);
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const blob = new Blob([copy.buffer], { type: 'application/pdf' });

  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);

  return filename;
}
