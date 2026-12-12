import type { AnswerKey, QuestionType } from '../../types/models';

export const OMR_PAGE_WIDTH_MM = 210;
export const OMR_PAGE_HEIGHT_MM = 297;

export const OMR_FIDUCIAL_SIZE_MM = 10;
export const OMR_FIDUCIAL_ORIGIN_X_MM = 15;
export const OMR_FIDUCIAL_ORIGIN_Y_MM = 15;
export const OMR_FIDUCIAL_SPAN_X_MM = 180; // 195 - 15
export const OMR_FIDUCIAL_SPAN_Y_MM = 267; // 282 - 15

export type FiducialCorner = 'tl' | 'tr' | 'bl' | 'br';

export interface OmrFiducialMarker {
  corner: FiducialCorner;
  xMm: number;
  yMm: number;
  sizeMm: number;
  centerXMm: number;
  centerYMm: number;
  nx: number;
  ny: number;
}

export interface OmrBubbleCoord {
  label: string;
  xMm: number;
  yMm: number;
  rMm: number;
  nx: number;
  ny: number;
  nr: number;
}

export interface OmrWriteInBox {
  xMm: number;
  yMm: number;
  widthMm: number;
  heightMm: number;
}

export interface OmrItemLayout {
  itemNumber: number;
  type: QuestionType;
  column: number;
  row: number;
  numberXMm: number;
  rowYMm: number;
  bubbles: OmrBubbleCoord[];
  writeInBox: OmrWriteInBox | null;
}

export interface OmrStudentNumberGrid {
  boxMm: { x: number; y: number; width: number; height: number };
  tensLabelXMm: number;
  onesLabelXMm: number;
  tensYMm: number;
  onesYMm: number;
  tens: OmrBubbleCoord[];
  ones: OmrBubbleCoord[];
}

export interface OmrColumnHeader {
  column: number;
  xMm: number;
  widthMm: number;
  yMm: number;
}

export interface OmrLayoutSpec {
  pageWidthMm: number;
  pageHeightMm: number;
  fiducialSpanXMm: number;
  fiducialSpanYMm: number;
  fiducials: OmrFiducialMarker[];
  studentNumberGrid: OmrStudentNumberGrid;
  columnCount: number;
  rowsPerColumn: number;
  rowHeightMm: number;
  columnHeaders: OmrColumnHeader[];
  items: OmrItemLayout[];
}

export function toNormalizedX(xMm: number): number {
  return (xMm - OMR_FIDUCIAL_ORIGIN_X_MM) / OMR_FIDUCIAL_SPAN_X_MM;
}

export function toNormalizedY(yMm: number): number {
  return (yMm - OMR_FIDUCIAL_ORIGIN_Y_MM) / OMR_FIDUCIAL_SPAN_Y_MM;
}

export function toNormalizedR(rMm: number): number {
  return rMm / OMR_FIDUCIAL_SPAN_X_MM;
}

export function getQuestionOptions(type: QuestionType): string[] {
  switch (type) {
    case 'mcq4':
      return ['A', 'B', 'C', 'D'];
    case 'mcq5':
      return ['A', 'B', 'C', 'D', 'E'];
    case 'tf':
      return ['T', 'F'];
    case 'short':
      return [];
  }
}

function makeBubble(label: string, xMm: number, yMm: number, rMm: number): OmrBubbleCoord {
  return {
    label,
    xMm,
    yMm,
    rMm,
    nx: toNormalizedX(xMm),
    ny: toNormalizedY(yMm),
    nr: toNormalizedR(rMm),
  };
}

function buildFiducials(): OmrFiducialMarker[] {
  const half = OMR_FIDUCIAL_SIZE_MM / 2;
  const corners: Array<{ corner: FiducialCorner; cx: number; cy: number; nx: number; ny: number }> =
    [
      { corner: 'tl', cx: 15, cy: 15, nx: 0, ny: 0 },
      { corner: 'tr', cx: 195, cy: 15, nx: 1, ny: 0 },
      { corner: 'bl', cx: 15, cy: 282, nx: 0, ny: 1 },
      { corner: 'br', cx: 195, cy: 282, nx: 1, ny: 1 },
    ];

  return corners.map((c) => ({
    corner: c.corner,
    xMm: c.cx - half,
    yMm: c.cy - half,
    sizeMm: OMR_FIDUCIAL_SIZE_MM,
    centerXMm: c.cx,
    centerYMm: c.cy,
    nx: c.nx,
    ny: c.ny,
  }));
}

function buildStudentNumberGrid(): OmrStudentNumberGrid {
  const xStart = 135;
  const stepX = 5.1;
  const rMm = 1.8;
  const tensYMm = 51.5;
  const onesYMm = 60.5;

  const tens: OmrBubbleCoord[] = [];
  const ones: OmrBubbleCoord[] = [];
  for (let d = 0; d <= 9; d++) {
    const x = xStart + d * stepX;
    tens.push(makeBubble(String(d), x, tensYMm, rMm));
    ones.push(makeBubble(String(d), x, onesYMm, rMm));
  }

  return {
    boxMm: { x: 120, y: 40, width: 66, height: 27 },
    tensLabelXMm: 122.5,
    onesLabelXMm: 122.5,
    tensYMm,
    onesYMm,
    tens,
    ones,
  };
}

/**
 * Computes the shared A4 OMR coordinate layout in both millimeters (for PDF &
 * synthetic rendering) and normalized fiducial coordinates (for the scanner).
 */
export function computeOmrLayout(answerKey: AnswerKey): OmrLayoutSpec {
  const sortedItems = [...answerKey.items].sort((a, b) => a.number - b.number);
  const count = sortedItems.length;

  const isThreeColumn = count > 30;
  const columnCount = isThreeColumn ? 3 : 2;
  const rowsPerColumn = isThreeColumn
    ? Math.max(20, Math.ceil(count / 3))
    : count <= 10
      ? Math.max(1, count)
      : Math.ceil(count / 2);

  const colXs = isThreeColumn ? [18, 76, 134] : [20, 110];
  const colWidthMm = isThreeColumn ? 54 : 80;
  const bubbleOffsetX = isThreeColumn ? 14 : 16;
  const bubbleStepX = isThreeColumn ? 8.0 : 11.0;
  const rMm = isThreeColumn ? 2.0 : 2.2;
  const rowHeightMm = isThreeColumn
    ? Math.min(9.2, 184 / Math.max(1, rowsPerColumn))
    : Math.min(11.5, 184 / Math.max(1, rowsPerColumn));

  const headerYMm = 74.5;
  const firstRowYMm = 81;

  const activeColumns = Math.min(
    columnCount,
    Math.max(1, Math.ceil(count / Math.max(1, rowsPerColumn))),
  );
  const columnHeaders: OmrColumnHeader[] = [];
  for (let c = 0; c < activeColumns; c++) {
    columnHeaders.push({
      column: c,
      xMm: colXs[c],
      widthMm: colWidthMm,
      yMm: headerYMm,
    });
  }

  const items: OmrItemLayout[] = sortedItems.map((item, idx) => {
    const column = Math.min(columnCount - 1, Math.floor(idx / rowsPerColumn));
    const row = idx % rowsPerColumn;
    const colX = colXs[column];
    const numberXMm = colX + 7;
    const rowYMm = firstRowYMm + row * rowHeightMm;
    const bubbleStartX = colX + bubbleOffsetX;
    const options = getQuestionOptions(item.type);

    const bubbles: OmrBubbleCoord[] = options.map((opt, optIdx) =>
      makeBubble(opt, bubbleStartX + optIdx * bubbleStepX, rowYMm, rMm),
    );

    const writeInBox: OmrWriteInBox | null =
      item.type === 'short'
        ? {
            xMm: bubbleStartX - rMm,
            yMm: rowYMm - (rowHeightMm - 2.6) / 2,
            widthMm: colWidthMm - (bubbleStartX - colX) - 1,
            heightMm: rowHeightMm - 2.6,
          }
        : null;

    return {
      itemNumber: item.number,
      type: item.type,
      column,
      row,
      numberXMm,
      rowYMm,
      bubbles,
      writeInBox,
    };
  });

  return {
    pageWidthMm: OMR_PAGE_WIDTH_MM,
    pageHeightMm: OMR_PAGE_HEIGHT_MM,
    fiducialSpanXMm: OMR_FIDUCIAL_SPAN_X_MM,
    fiducialSpanYMm: OMR_FIDUCIAL_SPAN_Y_MM,
    fiducials: buildFiducials(),
    studentNumberGrid: buildStudentNumberGrid(),
    columnCount,
    rowsPerColumn,
    rowHeightMm,
    columnHeaders,
    items,
  };
}
