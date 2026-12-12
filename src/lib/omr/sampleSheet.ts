import type { AnswerKey } from '../../types/models';
import { OMR_PAGE_HEIGHT_MM, OMR_PAGE_WIDTH_MM, computeOmrLayout } from './layout';

export interface SyntheticOmrBufferOptions {
  studentNumber?: number | null;
  tiltDeg?: number;
  width?: number;
  faintItems?: number[];
  crossedOutMarks?: Record<number, string | string[]>;
}

export interface SyntheticOmrBufferResult {
  data: Uint8ClampedArray;
  width: number;
  height: number;
}

function rotatePointMm(
  xMm: number,
  yMm: number,
  cosA: number,
  sinA: number,
): { xMm: number; yMm: number } {
  const cx = OMR_PAGE_WIDTH_MM / 2;
  const cy = OMR_PAGE_HEIGHT_MM / 2;
  const dx = xMm - cx;
  const dy = yMm - cy;
  return {
    xMm: cx + dx * cosA - dy * sinA,
    yMm: cy + dx * sinA + dy * cosA,
  };
}

function fillPixel(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  px: number,
  py: number,
  r: number,
  g: number,
  b: number,
): void {
  if (px < 0 || py < 0 || px >= width || py >= height) return;
  const idx = (py * width + px) * 4;
  data[idx] = r;
  data[idx + 1] = g;
  data[idx + 2] = b;
  data[idx + 3] = 255;
}

function drawRotatedRectMm(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  pxPerMm: number,
  xMm: number,
  yMm: number,
  wMm: number,
  hMm: number,
  cosA: number,
  sinA: number,
  color: [number, number, number],
  filled: boolean,
): void {
  const corners = [
    rotatePointMm(xMm, yMm, cosA, sinA),
    rotatePointMm(xMm + wMm, yMm, cosA, sinA),
    rotatePointMm(xMm, yMm + hMm, cosA, sinA),
    rotatePointMm(xMm + wMm, yMm + hMm, cosA, sinA),
  ];

  const minPx = Math.max(0, Math.floor(Math.min(...corners.map((c) => c.xMm)) * pxPerMm) - 1);
  const maxPx = Math.min(width - 1, Math.ceil(Math.max(...corners.map((c) => c.xMm)) * pxPerMm) + 1);
  const minPy = Math.max(0, Math.floor(Math.min(...corners.map((c) => c.yMm)) * pxPerMm) - 1);
  const maxPy = Math.min(
    height - 1,
    Math.ceil(Math.max(...corners.map((c) => c.yMm)) * pxPerMm) + 1,
  );

  const cx = OMR_PAGE_WIDTH_MM / 2;
  const cy = OMR_PAGE_HEIGHT_MM / 2;
  const strokeMm = 0.35;

  for (let py = minPy; py <= maxPy; py++) {
    const wy = py / pxPerMm - cy;
    for (let px = minPx; px <= maxPx; px++) {
      const wx = px / pxPerMm - cx;
      // Inverse rotate back into sheet coordinates
      const ux = cx + wx * cosA + wy * sinA;
      const uy = cy - wx * sinA + wy * cosA;

      if (ux >= xMm && ux <= xMm + wMm && uy >= yMm && uy <= yMm + hMm) {
        if (
          filled ||
          ux - xMm <= strokeMm ||
          xMm + wMm - ux <= strokeMm ||
          uy - yMm <= strokeMm ||
          yMm + hMm - uy <= strokeMm
        ) {
          fillPixel(data, width, height, px, py, color[0], color[1], color[2]);
        }
      }
    }
  }
}

function drawCircleMm(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  pxPerMm: number,
  cxMm: number,
  cyMm: number,
  rMm: number,
  strokeColor: [number, number, number],
  fillColor: [number, number, number] | null,
): void {
  const cxPx = cxMm * pxPerMm;
  const cyPx = cyMm * pxPerMm;
  const rPx = rMm * pxPerMm;
  const strokeHalf = Math.max(0.6, 0.22 * pxPerMm);
  const innerFillR = rPx * 0.78;

  const minX = Math.max(0, Math.floor(cxPx - rPx - strokeHalf - 1));
  const maxX = Math.min(width - 1, Math.ceil(cxPx + rPx + strokeHalf + 1));
  const minY = Math.max(0, Math.floor(cyPx - rPx - strokeHalf - 1));
  const maxY = Math.min(height - 1, Math.ceil(cyPx + rPx + strokeHalf + 1));

  for (let py = minY; py <= maxY; py++) {
    const dy = py - cyPx;
    for (let px = minX; px <= maxX; px++) {
      const dx = px - cxPx;
      const dist = Math.hypot(dx, dy);

      if (fillColor && dist <= innerFillR) {
        fillPixel(data, width, height, px, py, fillColor[0], fillColor[1], fillColor[2]);
      } else if (Math.abs(dist - rPx) <= strokeHalf) {
        fillPixel(data, width, height, px, py, strokeColor[0], strokeColor[1], strokeColor[2]);
      }
    }
  }
}

function drawCrossOutMm(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  pxPerMm: number,
  cxMm: number,
  cyMm: number,
  rMm: number,
  strokeColor: [number, number, number],
): void {
  const reach = rMm * 1.82;
  const halfThickPx = Math.max(1.2, 0.36 * pxPerMm);
  const cxPx = cxMm * pxPerMm;
  const cyPx = cyMm * pxPerMm;
  const reachPx = reach * pxPerMm;

  const minX = Math.max(0, Math.floor(cxPx - reachPx - halfThickPx - 1));
  const maxX = Math.min(width - 1, Math.ceil(cxPx + reachPx + halfThickPx + 1));
  const minY = Math.max(0, Math.floor(cyPx - reachPx - halfThickPx - 1));
  const maxY = Math.min(height - 1, Math.ceil(cyPx + reachPx + halfThickPx + 1));

  // Two diagonal strokes forming an X (|dx - dy| <= w or |dx + dy| <= w)
  const diagThresh = halfThickPx * Math.SQRT2;
  for (let py = minY; py <= maxY; py++) {
    const dy = py - cyPx;
    if (Math.abs(dy) > reachPx) continue;
    for (let px = minX; px <= maxX; px++) {
      const dx = px - cxPx;
      if (Math.abs(dx) > reachPx) continue;
      if (Math.abs(dx - dy) <= diagThresh || Math.abs(dx + dy) <= diagThresh) {
        fillPixel(data, width, height, px, py, strokeColor[0], strokeColor[1], strokeColor[2]);
      }
    }
  }
}

/**
 * Pure pixel-buffer OMR renderer for Node/Vitest tests and headless synthetic previews.
 * Renders 4 black corner fiducials, Student # bubbles, and shaded/faint/multi answer marks
 * with optional sheet tilt (in degrees).
 */
export function renderSyntheticOmrBuffer(
  answerKey: AnswerKey,
  filledAnswers: Record<number, string | string[] | null>,
  options?: SyntheticOmrBufferOptions,
): SyntheticOmrBufferResult {
  const width = options?.width ?? 840;
  const height = Math.round(width * (OMR_PAGE_HEIGHT_MM / OMR_PAGE_WIDTH_MM));
  const pxPerMm = width / OMR_PAGE_WIDTH_MM;
  const data = new Uint8ClampedArray(width * height * 4);

  // Off-white paper background
  for (let i = 0; i < data.length; i += 4) {
    data[i] = 250;
    data[i + 1] = 250;
    data[i + 2] = 248;
    data[i + 3] = 255;
  }

  const tiltRad = ((options?.tiltDeg ?? 0) * Math.PI) / 180;
  const cosA = Math.cos(tiltRad);
  const sinA = Math.sin(tiltRad);
  const layout = computeOmrLayout(answerKey);

  // 1. 4 Black Corner Fiducials
  for (const f of layout.fiducials) {
    drawRotatedRectMm(
      data,
      width,
      height,
      pxPerMm,
      f.xMm,
      f.yMm,
      f.sizeMm,
      f.sizeMm,
      cosA,
      sinA,
      [12, 12, 12],
      true,
    );
  }

  // 2. Subtle header lines & Student # box outline
  drawRotatedRectMm(
    data,
    width,
    height,
    pxPerMm,
    25,
    35.8,
    160,
    0.4,
    cosA,
    sinA,
    [160, 170, 185],
    true,
  );
  drawRotatedRectMm(
    data,
    width,
    height,
    pxPerMm,
    18,
    69.8,
    174,
    0.5,
    cosA,
    sinA,
    [60, 70, 85],
    true,
  );

  const sg = layout.studentNumberGrid;
  drawRotatedRectMm(
    data,
    width,
    height,
    pxPerMm,
    sg.boxMm.x,
    sg.boxMm.y,
    sg.boxMm.width,
    sg.boxMm.height,
    cosA,
    sinA,
    [110, 120, 135],
    false,
  );

  const studentNumber = options?.studentNumber ?? null;
  const tensDigit =
    studentNumber !== null && studentNumber >= 0 ? String(Math.floor(studentNumber / 10) % 10) : null;
  const onesDigit = studentNumber !== null && studentNumber >= 0 ? String(studentNumber % 10) : null;

  for (const b of sg.tens) {
    const rot = rotatePointMm(b.xMm, b.yMm, cosA, sinA);
    const shaded = tensDigit !== null && b.label === tensDigit;
    drawCircleMm(
      data,
      width,
      height,
      pxPerMm,
      rot.xMm,
      rot.yMm,
      b.rMm,
      [60, 70, 85],
      shaded ? [28, 28, 28] : null,
    );
  }

  for (const b of sg.ones) {
    const rot = rotatePointMm(b.xMm, b.yMm, cosA, sinA);
    const shaded = onesDigit !== null && b.label === onesDigit;
    drawCircleMm(
      data,
      width,
      height,
      pxPerMm,
      rot.xMm,
      rot.yMm,
      b.rMm,
      [60, 70, 85],
      shaded ? [28, 28, 28] : null,
    );
  }

  // 3. Answer Bubbles / Write-In Boxes
  const faintSet = new Set(options?.faintItems ?? []);
  const crossedOutMarks = options?.crossedOutMarks ?? {};

  for (const item of layout.items) {
    if (item.writeInBox) {
      drawRotatedRectMm(
        data,
        width,
        height,
        pxPerMm,
        item.writeInBox.xMm,
        item.writeInBox.yMm,
        item.writeInBox.widthMm,
        item.writeInBox.heightMm,
        cosA,
        sinA,
        [110, 120, 135],
        false,
      );
      continue;
    }

    const rawSelection = filledAnswers[item.itemNumber];
    const selectedLabels = new Set(
      (Array.isArray(rawSelection) ? rawSelection : rawSelection ? [rawSelection] : []).map((s) =>
        s.trim().toUpperCase(),
      ),
    );
    const rawCrossed = crossedOutMarks[item.itemNumber];
    const crossedLabels = new Set(
      (Array.isArray(rawCrossed) ? rawCrossed : rawCrossed ? [rawCrossed] : []).map((s) =>
        s.trim().toUpperCase(),
      ),
    );
    const isFaint = faintSet.has(item.itemNumber);

    for (const b of item.bubbles) {
      const rot = rotatePointMm(b.xMm, b.yMm, cosA, sinA);
      const labelUpper = b.label.toUpperCase();
      const isShaded = selectedLabels.has(labelUpper);
      const isCrossed = crossedLabels.has(labelUpper);
      const fillColor: [number, number, number] | null = isShaded
        ? isFaint
          ? [172, 172, 172]
          : [28, 28, 28]
        : null;

      drawCircleMm(
        data,
        width,
        height,
        pxPerMm,
        rot.xMm,
        rot.yMm,
        b.rMm,
        [50, 60, 75],
        fillColor,
      );

      if (isCrossed) {
        drawCrossOutMm(data, width, height, pxPerMm, rot.xMm, rot.yMm, b.rMm, [22, 22, 22]);
      }
    }
  }

  return { data, width, height };
}

export interface SampleOmrImageOptions extends SyntheticOmrBufferOptions {
  filledAnswers?: Record<number, string | string[] | null>;
}

/**
 * Generates a realistic filled OMR sheet image data URL in the browser
 * for the Smart Scan "Try Sample OMR Sheet" demo action.
 */
export function generateSampleOmrImageDataUrl(
  answerKey: AnswerKey,
  options?: SampleOmrImageOptions,
): string {
  const filledAnswers: Record<number, string | string[] | null> = options?.filledAnswers
    ? { ...options.filledAnswers }
    : {};
  const crossedOutMarks: Record<number, string | string[]> = options?.crossedOutMarks
    ? { ...options.crossedOutMarks }
    : {};

  if (!options?.filledAnswers) {
    const sorted = [...answerKey.items].sort((a, b) => a.number - b.number);
    sorted.forEach((item, index) => {
      if (item.type === 'short') {
        filledAnswers[item.number] = null;
        return;
      }

      if (sorted.length >= 6 && index === sorted.length - 1) {
        // Leave last item blank to showcase review flagging
        filledAnswers[item.number] = null;
      } else if (sorted.length >= 5 && index === sorted.length - 2 && item.type !== 'tf') {
        // Double-mark one item to showcase "2 shaded (A, B)" flagging
        filledAnswers[item.number] = ['A', 'B'];
      } else if (sorted.length >= 5 && index === sorted.length - 3 && item.type !== 'tf') {
        // Cross out wrong bubble + cleanly shade final choice to showcase cross-out detection
        const wrongChoice = item.correctAnswer.toUpperCase() === 'A' ? 'B' : 'A';
        filledAnswers[item.number] = [wrongChoice, item.correctAnswer];
        crossedOutMarks[item.number] = wrongChoice;
      } else if (sorted.length >= 4 && index === 2) {
        // One wrong choice so score isn't trivially 100%
        filledAnswers[item.number] =
          item.type === 'tf'
            ? item.correctAnswer.toUpperCase() === 'T'
              ? 'F'
              : 'T'
            : item.correctAnswer.toUpperCase() === 'A'
              ? 'B'
              : 'A';
      } else {
        filledAnswers[item.number] = item.correctAnswer;
      }
    });
  }

  const { data, width, height } = renderSyntheticOmrBuffer(answerKey, filledAnswers, {
    studentNumber: options?.studentNumber ?? 5,
    tiltDeg: options?.tiltDeg ?? 1.5,
    width: options?.width ?? 840,
    faintItems: options?.faintItems,
    crossedOutMarks,
  });

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not acquire 2D canvas context to render sample OMR sheet.');
  }

  const copy = new Uint8ClampedArray(data.length);
  copy.set(data);
  ctx.putImageData(new ImageData(copy, width, height), 0, 0);
  return canvas.toDataURL('image/png');
}
