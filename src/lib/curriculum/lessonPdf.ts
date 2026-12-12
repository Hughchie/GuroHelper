import { jsPDF } from 'jspdf';
import { NON_AFFILIATION_DISCLAIMER } from '../../content/legal';
import type {
  ClassSection,
  Competency,
  LessonPlan,
  SchoolProfile,
} from '../../types/models';

export interface LessonPlanPdfOptions {
  lessonPlan: LessonPlan;
  classSection?: Pick<
    ClassSection,
    'name' | 'gradeLevel' | 'section' | 'subject' | 'schoolYear'
  > | null;
  schoolProfile?: Pick<
    SchoolProfile,
    'schoolName' | 'schoolId' | 'region' | 'division' | 'teacherName' | 'schoolYear'
  > | null;
  competencies?: Competency[];
}

function sanitizeFilenamePart(value: string): string {
  return value
    .trim()
    .replace(/\s+/g, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32);
}

/**
 * Builds a clean, filesystem-safe PDF filename such as
 * `GuroHelper_DLL_Grade7-Narra_Q1_Week1.pdf`.
 */
export function buildLessonPlanPdfFilename(options: LessonPlanPdfOptions): string {
  const { lessonPlan, classSection } = options;
  const planTag = lessonPlan.planType === 'dlp' ? 'DLP' : 'DLL';
  const classTag = classSection
    ? sanitizeFilenamePart(`Grade${classSection.gradeLevel}-${classSection.section}`)
    : 'Class';
  const quarterTag = `Q${lessonPlan.quarter}`;
  const weekOrTitle = sanitizeFilenamePart(
    lessonPlan.weekLabel || lessonPlan.title || 'Lesson',
  );

  const parts = ['GuroHelper', planTag, classTag || 'Class', quarterTag, weekOrTitle || 'Lesson'];
  return `${parts.join('_')}.pdf`;
}

const PAGE_WIDTH = 210;
const PAGE_HEIGHT = 297;
const MARGIN_X = 14;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN_X * 2;
const TOP_Y = 14;
const BOTTOM_LIMIT_Y = PAGE_HEIGHT - 22;
const LINE_HEIGHT_MM = 4.3;

const PROCEDURE_STEPS: ReadonlyArray<{
  letter: string;
  label: string;
  key: keyof LessonPlan['procedures'];
}> = [
  {
    letter: 'A',
    label: 'Reviewing Previous Lesson / Presenting the New Lesson',
    key: 'review',
  },
  {
    letter: 'B',
    label: 'Establishing a Purpose for the Lesson (Motivation)',
    key: 'motivation',
  },
  {
    letter: 'C',
    label: 'Presenting Examples / Instances of the New Lesson',
    key: 'presentation',
  },
  {
    letter: 'D',
    label: 'Discussing New Concepts & Practicing New Skills',
    key: 'discussion',
  },
  {
    letter: 'E',
    label: 'Developing Mastery & Finding Practical Applications',
    key: 'application',
  },
  {
    letter: 'F',
    label: 'Making Generalizations & Abstractions About the Lesson',
    key: 'generalization',
  },
  {
    letter: 'G',
    label: 'Evaluating Learning',
    key: 'evaluation',
  },
  {
    letter: 'H',
    label: 'Additional Activities for Application or Remediation',
    key: 'assignment',
  },
];

/**
 * Generates an A4 portrait DepEd-style DLL / DLP PDF document with
 * header table, linked MELCs, Objectives (Standards + Learning Objectives),
 * Content, Learning Resources, Procedures A–H, Remarks, Reflection,
 * signature lines, automatic page breaks, and GuroHelper non-affiliation footer.
 */
export function buildLessonPlanPdfDoc(options: LessonPlanPdfOptions): jsPDF {
  const { lessonPlan, classSection, schoolProfile, competencies = [] } = options;

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  let cursorY = TOP_Y;

  const addNewPage = () => {
    doc.addPage('a4', 'portrait');
    cursorY = TOP_Y;
  };

  const ensureSpace = (neededMm: number) => {
    if (cursorY + neededMm > BOTTOM_LIMIT_Y) {
      addNewPage();
    }
  };

  const drawSectionBar = (heading: string) => {
    ensureSpace(12);
    doc.setFillColor(15, 43, 91); // #0F2B5B DepEd Deep Navy
    doc.rect(MARGIN_X, cursorY, CONTENT_WIDTH, 6.5, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(255, 255, 255);
    doc.text(heading, MARGIN_X + 3, cursorY + 4.4);
    cursorY += 8.5;
  };

  const drawTextLines = (
    lines: string[],
    x: number,
    fontStyle: 'normal' | 'bold' | 'italic' = 'normal',
    fontSize = 8.8,
    color: [number, number, number] = [30, 41, 59],
  ) => {
    doc.setFont('helvetica', fontStyle);
    doc.setFontSize(fontSize);
    doc.setTextColor(color[0], color[1], color[2]);

    for (const line of lines) {
      if (cursorY + LINE_HEIGHT_MM > BOTTOM_LIMIT_Y) {
        addNewPage();
        doc.setFont('helvetica', fontStyle);
        doc.setFontSize(fontSize);
        doc.setTextColor(color[0], color[1], color[2]);
      }
      doc.text(line, x, cursorY);
      cursorY += LINE_HEIGHT_MM;
    }
  };

  const drawLabeledBlock = (label: string, rawContent: string) => {
    const content = rawContent.trim() || '—';
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.8);
    const wrapped = doc.splitTextToSize(content, CONTENT_WIDTH - 6) as string[];
    const lines = wrapped.length > 0 ? wrapped : ['—'];

    // Ensure at least label + first 2 lines fit together before breaking
    ensureSpace(12);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.8);
    doc.setTextColor(15, 43, 91);
    doc.text(label, MARGIN_X + 1.5, cursorY);
    cursorY += 4.6;

    drawTextLines(lines, MARGIN_X + 3.5, 'normal', 8.8, [30, 41, 59]);
    cursorY += 2.2;
  };

  // -------------------------------------------------------------------------
  // 1. Top Banner + DLL/DLP Badge
  // -------------------------------------------------------------------------
  const isDlp = lessonPlan.planType === 'dlp';
  const docTitle = isDlp ? 'DETAILED LESSON PLAN (DLP)' : 'DAILY LESSON LOG (DLL)';
  const badgeText = isDlp ? 'DLP' : 'DLL';

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13.5);
  doc.setTextColor(15, 43, 91);
  doc.text(docTitle, MARGIN_X, cursorY + 4.5);

  // Badge pill on top-right
  const badgeWidth = 28;
  const badgeX = PAGE_WIDTH - MARGIN_X - badgeWidth;
  doc.setFillColor(0, 56, 168); // #0038A8
  doc.roundedRect(badgeX, cursorY - 0.5, badgeWidth, 7, 1.5, 1.5, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(255, 255, 255);
  doc.text(`${badgeText} · Q${lessonPlan.quarter}`, badgeX + badgeWidth / 2, cursorY + 4.2, {
    align: 'center',
  });

  cursorY += 8;

  const schoolSubParts: string[] = [];
  if (schoolProfile?.region) schoolSubParts.push(schoolProfile.region);
  if (schoolProfile?.division) schoolSubParts.push(`Division of ${schoolProfile.division}`);
  if (schoolProfile?.schoolId) schoolSubParts.push(`School ID: ${schoolProfile.schoolId}`);
  const schoolYear = classSection?.schoolYear || schoolProfile?.schoolYear || '';
  if (schoolYear) schoolSubParts.push(`SY ${schoolYear}`);

  if (schoolSubParts.length > 0) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(71, 85, 105);
    doc.text(schoolSubParts.join('  •  '), MARGIN_X, cursorY, {
      maxWidth: CONTENT_WIDTH,
    });
    cursorY += 4.5;
  }

  // -------------------------------------------------------------------------
  // 2. DepEd Header Table
  // -------------------------------------------------------------------------
  const colWidth = CONTENT_WIDTH / 2;
  const rowHeight = 9.5;
  const headerRows: Array<[string, string, string, string]> = [
    [
      'School',
      schoolProfile?.schoolName?.trim() || '—',
      'Teacher',
      schoolProfile?.teacherName?.trim() || '—',
    ],
    [
      'Grade & Section',
      classSection
        ? `Grade ${classSection.gradeLevel} - ${classSection.section}`
        : '—',
      'Learning Area / Subject',
      classSection?.subject?.trim() || '—',
    ],
    [
      'Quarter',
      `Quarter ${lessonPlan.quarter}${schoolYear ? ` (SY ${schoolYear})` : ''}`,
      'Week / Teaching Date',
      [lessonPlan.weekLabel.trim(), lessonPlan.teachingDate.trim()]
        .filter(Boolean)
        .join('  •  ') || '—',
    ],
  ];

  doc.setDrawColor(148, 163, 184);
  doc.setLineWidth(0.3);

  for (const [leftLabel, leftValue, rightLabel, rightValue] of headerRows) {
    doc.setFillColor(248, 250, 252);
    doc.rect(MARGIN_X, cursorY, colWidth, rowHeight, 'FD');
    doc.rect(MARGIN_X + colWidth, cursorY, colWidth, rowHeight, 'FD');

    // Left cell
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    doc.setTextColor(100, 116, 139);
    doc.text(leftLabel.toUpperCase(), MARGIN_X + 2.5, cursorY + 3.4);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.8);
    doc.setTextColor(15, 23, 42);
    doc.text(leftValue, MARGIN_X + 2.5, cursorY + 7.6, { maxWidth: colWidth - 5 });

    // Right cell
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    doc.setTextColor(100, 116, 139);
    doc.text(rightLabel.toUpperCase(), MARGIN_X + colWidth + 2.5, cursorY + 3.4);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.8);
    doc.setTextColor(15, 23, 42);
    doc.text(rightValue, MARGIN_X + colWidth + 2.5, cursorY + 7.6, {
      maxWidth: colWidth - 5,
    });

    cursorY += rowHeight;
  }

  // Lesson Title Sub-bar
  const statusLabel =
    lessonPlan.status === 'ready'
      ? 'READY'
      : lessonPlan.status === 'taught'
        ? 'TAUGHT'
        : 'DRAFT';
  const titleBoxLines = doc.splitTextToSize(
    `Lesson Title: ${lessonPlan.title.trim() || 'Untitled Lesson'}`,
    CONTENT_WIDTH - 28,
  ) as string[];
  const titleBoxHeight = Math.max(8.5, titleBoxLines.length * 4.2 + 3.5);

  doc.setFillColor(239, 246, 255);
  doc.rect(MARGIN_X, cursorY, CONTENT_WIDTH, titleBoxHeight, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(15, 43, 91);
  doc.text(titleBoxLines, MARGIN_X + 2.5, cursorY + 5);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(0, 56, 168);
  doc.text(statusLabel, PAGE_WIDTH - MARGIN_X - 3, cursorY + 5, { align: 'right' });

  cursorY += titleBoxHeight + 5;

  // -------------------------------------------------------------------------
  // 3. Linked MELCs
  // -------------------------------------------------------------------------
  const competencyMap = new Map<string, Competency>();
  for (const comp of competencies) {
    competencyMap.set(comp.id, comp);
  }
  const linkedCompetencies = lessonPlan.competencyIds
    .map((id) => competencyMap.get(id))
    .filter((c): c is Competency => Boolean(c && c.deletedAt === null));

  drawSectionBar('ALIGNED MOST ESSENTIAL LEARNING COMPETENCIES (MELCs)');
  if (linkedCompetencies.length === 0) {
    drawTextLines(
      ['No MELCs linked to this lesson plan yet.'],
      MARGIN_X + 2,
      'italic',
      8.5,
      [100, 116, 139],
    );
    cursorY += 2.5;
  } else {
    for (const comp of linkedCompetencies) {
      const meta = [comp.domain, comp.weekLabel].filter(Boolean).join(' · ');
      const lineText = `${comp.code}: ${comp.title}${meta ? ` (${meta})` : ''}`;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.6);
      const wrapped = doc.splitTextToSize(`• ${lineText}`, CONTENT_WIDTH - 5) as string[];
      drawTextLines(wrapped, MARGIN_X + 2, 'normal', 8.6, [30, 41, 59]);
      cursorY += 1.2;
    }
    cursorY += 2;
  }

  // -------------------------------------------------------------------------
  // 4. I. OBJECTIVES
  // -------------------------------------------------------------------------
  drawSectionBar('I. OBJECTIVES');
  drawLabeledBlock('A. Content Standards', lessonPlan.contentStandards);
  drawLabeledBlock('B. Performance Standards', lessonPlan.performanceStandards);
  drawLabeledBlock(
    'C. Learning Competencies / Objectives',
    lessonPlan.learningObjectives,
  );

  // -------------------------------------------------------------------------
  // 5. II. CONTENT
  // -------------------------------------------------------------------------
  drawSectionBar('II. CONTENT');
  drawLabeledBlock('Subject Matter / Topic', lessonPlan.contentTopic);

  // -------------------------------------------------------------------------
  // 6. III. LEARNING RESOURCES
  // -------------------------------------------------------------------------
  drawSectionBar('III. LEARNING RESOURCES');
  drawLabeledBlock(
    'References, Learner’s Materials & Teacher’s Guides',
    lessonPlan.learningResources,
  );

  // -------------------------------------------------------------------------
  // 7. IV. PROCEDURES (A–H)
  // -------------------------------------------------------------------------
  drawSectionBar('IV. PROCEDURES');
  for (const step of PROCEDURE_STEPS) {
    const stepText = lessonPlan.procedures?.[step.key] ?? '';
    drawLabeledBlock(`${step.letter}. ${step.label}`, stepText);
  }

  // -------------------------------------------------------------------------
  // 8. V. REMARKS & VI. REFLECTION
  // -------------------------------------------------------------------------
  drawSectionBar('V. REMARKS');
  drawLabeledBlock('Teacher Remarks / Mastery Notes', lessonPlan.remarks);

  drawSectionBar('VI. REFLECTION');
  drawLabeledBlock(
    'Reflection (Learners Needing Remediation, Effective Strategies & Adjustments)',
    lessonPlan.reflection,
  );

  // -------------------------------------------------------------------------
  // 9. Signatures Block (Prepared by / Checked by)
  // -------------------------------------------------------------------------
  ensureSpace(28);
  cursorY += 4;

  const sigLeftX = MARGIN_X + 4;
  const sigRightX = MARGIN_X + CONTENT_WIDTH / 2 + 8;
  const sigLineWidth = CONTENT_WIDTH / 2 - 14;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text('Prepared by:', sigLeftX, cursorY);
  doc.text('Checked by:', sigRightX, cursorY);

  cursorY += 11;
  doc.setDrawColor(71, 85, 105);
  doc.setLineWidth(0.3);
  doc.line(sigLeftX, cursorY, sigLeftX + sigLineWidth, cursorY);
  doc.line(sigRightX, cursorY, sigRightX + sigLineWidth, cursorY);

  cursorY += 4.2;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.8);
  doc.setTextColor(15, 23, 42);
  doc.text(
    schoolProfile?.teacherName?.trim() || 'Subject Teacher',
    sigLeftX + sigLineWidth / 2,
    cursorY,
    { align: 'center', maxWidth: sigLineWidth },
  );
  doc.text(
    'School Head / Department Head',
    sigRightX + sigLineWidth / 2,
    cursorY,
    { align: 'center', maxWidth: sigLineWidth },
  );

  cursorY += 3.8;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text('Teacher', sigLeftX + sigLineWidth / 2, cursorY, { align: 'center' });
  doc.text('Observer / Supervisor', sigRightX + sigLineWidth / 2, cursorY, {
    align: 'center',
  });

  // -------------------------------------------------------------------------
  // 10. Footer on Every Page (Non-affiliation disclaimer + Page X of Y)
  // -------------------------------------------------------------------------
  const totalPages = doc.getNumberOfPages();
  for (let pageNum = 1; pageNum <= totalPages; pageNum++) {
    doc.setPage(pageNum);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.25);
    doc.line(MARGIN_X, PAGE_HEIGHT - 17.5, PAGE_WIDTH - MARGIN_X, PAGE_HEIGHT - 17.5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.5);
    doc.setTextColor(100, 116, 139);
    doc.text(NON_AFFILIATION_DISCLAIMER, MARGIN_X, PAGE_HEIGHT - 13.5, {
      maxWidth: CONTENT_WIDTH - 24,
    });

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    doc.setTextColor(71, 85, 105);
    doc.text(
      `Page ${pageNum} of ${totalPages}`,
      PAGE_WIDTH - MARGIN_X,
      PAGE_HEIGHT - 12.5,
      { align: 'right' },
    );
  }

  return doc;
}

/**
 * Generates and downloads an offline A4 DepEd-style DLL / DLP PDF in the browser.
 * Returns the sanitized filename.
 */
export function downloadLessonPlanPdf(options: LessonPlanPdfOptions): string {
  const doc = buildLessonPlanPdfDoc(options);
  const filename = buildLessonPlanPdfFilename(options);
  const arrayBuffer = doc.output('arraybuffer');
  const blob = new Blob([arrayBuffer], { type: 'application/pdf' });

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
