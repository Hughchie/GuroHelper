import type {
  AnswerKey,
  AnswerKeyItem,
  OmrDetectedQuad,
  ScanItemStatus,
  ScannedAnswerDetail,
} from '../../types/models';
import {
  OMR_PAGE_HEIGHT_MM,
  OMR_PAGE_WIDTH_MM,
  computeOmrLayout,
  getQuestionOptions,
  toNormalizedX,
  toNormalizedY,
  type OmrBubbleCoord,
  type OmrItemLayout,
} from './layout';

export const INVALID_OMR_ANSWER = 'INVALID';

export interface OmrPoint {
  x: number;
  y: number;
}

export interface OmrQuad {
  tl: OmrPoint;
  tr: OmrPoint;
  bl: OmrPoint;
  br: OmrPoint;
}

export interface OmrScanAnalysis {
  answers: ScannedAnswerDetail[];
  totalScore: number;
  maxScore: number;
  flaggedCount: number;
  detectedStudentNumber: number | null;
  status: Extract<ScanItemStatus, 'graded' | 'needs_review'>;
  fiducialsFound: boolean;
  detectedFiducialCount: number;
  detectedQuad: OmrDetectedQuad;
}

export interface OmrGradeResult {
  answers: ScannedAnswerDetail[];
  totalScore: number;
  maxScore: number;
  flaggedCount: number;
}

/**
 * Pure grading function for OMR scan details. Reused both right after scanning
 * and on live tap-to-override edits in the review UI.
 */
export function gradeScannedAnswers(
  answers: ScannedAnswerDetail[],
  answerKey: AnswerKey,
): OmrGradeResult {
  const byItem = new Map<number, ScannedAnswerDetail>();
  for (const ans of answers) {
    byItem.set(ans.itemNumber, ans);
  }

  const sortedItems = [...answerKey.items].sort((a, b) => a.number - b.number);
  let totalScore = 0;
  let maxScore = 0;
  let flaggedCount = 0;

  const gradedAnswers: ScannedAnswerDetail[] = sortedItems.map((keyItem) => {
    const existing = byItem.get(keyItem.number);
    const maxPoints = Number(keyItem.points) || 0;
    maxScore += maxPoints;

    const selectedRaw = existing?.selectedAnswer ?? null;
    const selectedTrimmed = selectedRaw !== null ? selectedRaw.trim() : '';
    const expectedTrimmed = keyItem.correctAnswer.trim();

    const isExplicitInvalid = selectedTrimmed.toUpperCase() === INVALID_OMR_ANSWER;
    const isCorrect =
      !isExplicitInvalid &&
      selectedTrimmed.length > 0 &&
      expectedTrimmed.length > 0 &&
      selectedTrimmed.toLowerCase() === expectedTrimmed.toLowerCase();

    const pointsEarned = isCorrect ? maxPoints : 0;
    const flagged = existing?.flagged ?? true;

    totalScore += pointsEarned;
    if (flagged) {
      flaggedCount += 1;
    }

    return {
      itemNumber: keyItem.number,
      detectedAnswer: existing?.detectedAnswer ?? null,
      selectedAnswer: selectedRaw,
      confidence: existing?.confidence ?? 0,
      flagged,
      ...(existing?.flagReason !== undefined ? { flagReason: existing.flagReason } : {}),
      ...(existing?.shadedAnswers !== undefined ? { shadedAnswers: existing.shadedAnswers } : {}),
      ...(existing?.crossedOutAnswers !== undefined
        ? { crossedOutAnswers: existing.crossedOutAnswers }
        : {}),
      ...(existing?.suggestedAnswer !== undefined
        ? { suggestedAnswer: existing.suggestedAnswer }
        : {}),
      isCorrect,
      pointsEarned,
      maxPoints,
    };
  });

  return {
    answers: gradedAnswers,
    totalScore,
    maxScore,
    flaggedCount,
  };
}

/**
 * Builds an unflagged, all-blank answer list matching `answerKey.items` sorted by item number
 * for manual entry workflows.
 */
export function buildEmptyManualAnswers(answerKey: AnswerKey): ScannedAnswerDetail[] {
  const sortedItems = [...answerKey.items].sort((a, b) => a.number - b.number);
  return sortedItems.map((item) => ({
    itemNumber: item.number,
    detectedAnswer: null,
    selectedAnswer: null,
    confidence: 1,
    flagged: false,
    isCorrect: false,
    pointsEarned: 0,
    maxPoints: Number(item.points) || 0,
  }));
}

function normalizeManualToken(rawToken: string, item: AnswerKeyItem): string | null {
  const token = rawToken.trim();
  if (token.length === 0) {
    return null;
  }

  const upper = token.toUpperCase();
  if (token === '-' || token === '_' || upper === 'BLANK') {
    return null;
  }
  if (upper === 'X' || upper === INVALID_OMR_ANSWER) {
    return INVALID_OMR_ANSWER;
  }

  if (item.type === 'short') {
    return token;
  }

  const validOptions = getQuestionOptions(item.type);
  if (item.type === 'tf') {
    if (upper === 'T' || upper === 'TRUE') return 'T';
    if (upper === 'F' || upper === 'FALSE') return 'F';
    return INVALID_OMR_ANSWER;
  }

  return validOptions.includes(upper) ? upper : INVALID_OMR_ANSWER;
}

function parseNumberedManualTokens(
  raw: string,
  validItemNumbers: Set<number>,
): Map<number, string> | null {
  const markerRegex = /(?:^|(?<=[\s,;]))(\d+)\s*(?:[):]|\.(?=\s|[A-Za-z\-_]|$))/g;
  const matches: Array<{ itemNumber: number; index: number; endIndex: number }> = [];

  for (const match of raw.matchAll(markerRegex)) {
    const itemNumber = Number(match[1]);
    const index = match.index ?? 0;
    matches.push({
      itemNumber,
      index,
      endIndex: index + match[0].length,
    });
  }

  if (matches.length === 0) {
    return null;
  }

  const hasKnownItem = matches.some((m) => validItemNumbers.has(m.itemNumber));
  if (!hasKnownItem) {
    return null;
  }

  // Require either 2+ markers or a single marker at the very beginning of the input
  if (matches.length === 1 && raw.slice(0, matches[0].index).trim().length > 0) {
    return null;
  }

  const byItemNumber = new Map<number, string>();
  for (let i = 0; i < matches.length; i++) {
    const current = matches[i];
    const nextStart = i + 1 < matches.length ? matches[i + 1].index : raw.length;
    const value = raw.slice(current.endIndex, nextStart).trim().replace(/[,;]+$/, '').trim();
    byItemNumber.set(current.itemNumber, value);
  }
  return byItemNumber;
}

function tokenizeSequentialManualInput(trimmed: string, sortedItems: AnswerKeyItem[]): string[] {
  const hasCommaSemicolonOrNewline = /[,;\r\n]/.test(trimmed);
  if (!hasCommaSemicolonOrNewline) {
    const hasWhitespace = /\s/.test(trimmed);
    if (!hasWhitespace) {
      const isSingleKeyword = /^(BLANK|INVALID)$/i.test(trimmed);
      const coveredItems = sortedItems.slice(0, trimmed.length);
      const allCoveredSingleCharChoice =
        coveredItems.length > 0 &&
        coveredItems.every(
          (item) =>
            item.type !== 'short' &&
            getQuestionOptions(item.type).every((opt) => opt.length === 1),
        );
      if (!isSingleKeyword && allCoveredSingleCharChoice) {
        return trimmed.split('');
      }
      return [trimmed];
    }
    return trimmed.split(/\s+/);
  }

  const chunks = trimmed.split(/[ \t]*(?:[,;](?:[ \t]*\r?\n)?|\r?\n)[ \t]*/);
  const allNonShort = sortedItems.every((item) => item.type !== 'short');
  if (!allNonShort) {
    return chunks;
  }

  const tokens: string[] = [];
  for (const chunk of chunks) {
    if (chunk === '') {
      tokens.push('');
    } else {
      tokens.push(...chunk.split(/\s+/));
    }
  }
  return tokens;
}

/**
 * Parses fast teacher-typed manual answers (numbered, delimited, or compact single-char strings)
 * into graded `ScannedAnswerDetail[]` via `gradeScannedAnswers`.
 */
export function parseManualAnswerString(
  raw: string,
  answerKey: AnswerKey,
): ScannedAnswerDetail[] {
  const sortedItems = [...answerKey.items].sort((a, b) => a.number - b.number);
  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    return gradeScannedAnswers(buildEmptyManualAnswers(answerKey), answerKey).answers;
  }

  const validItemNumbers = new Set(sortedItems.map((item) => item.number));
  const numberedMap = parseNumberedManualTokens(trimmed, validItemNumbers);

  let rawDetails: ScannedAnswerDetail[];
  if (numberedMap) {
    rawDetails = sortedItems.map((item) => {
      const rawToken = numberedMap.get(item.number);
      const selectedAnswer =
        rawToken !== undefined ? normalizeManualToken(rawToken, item) : null;
      return {
        itemNumber: item.number,
        detectedAnswer: selectedAnswer,
        selectedAnswer,
        confidence: 1,
        flagged: false,
        isCorrect: false,
        pointsEarned: 0,
        maxPoints: Number(item.points) || 0,
      };
    });
  } else {
    const tokens = tokenizeSequentialManualInput(trimmed, sortedItems);
    rawDetails = sortedItems.map((item, idx) => {
      const rawToken = idx < tokens.length ? tokens[idx] : undefined;
      const selectedAnswer =
        rawToken !== undefined ? normalizeManualToken(rawToken, item) : null;
      return {
        itemNumber: item.number,
        detectedAnswer: selectedAnswer,
        selectedAnswer,
        confidence: 1,
        flagged: false,
        isCorrect: false,
        pointsEarned: 0,
        maxPoints: Number(item.points) || 0,
      };
    });
  }

  return gradeScannedAnswers(rawDetails, answerKey).answers;
}

function buildIntegralImage(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
): { luma: Uint8Array; integral: Float64Array } {
  const luma = new Uint8Array(width * height);
  const stride = width + 1;
  const integral = new Float64Array(stride * (height + 1));

  for (let y = 0; y < height; y++) {
    let rowSum = 0;
    const rowOffset = y * width;
    const intRowOffset = (y + 1) * stride;
    const intPrevOffset = y * stride;

    for (let x = 0; x < width; x++) {
      const idx = (rowOffset + x) * 4;
      const lum = Math.round(
        0.299 * rgba[idx] + 0.587 * rgba[idx + 1] + 0.114 * rgba[idx + 2],
      );
      luma[rowOffset + x] = lum;
      rowSum += lum;
      integral[intRowOffset + x + 1] = integral[intPrevOffset + x + 1] + rowSum;
    }
  }

  return { luma, integral };
}

function rectSum(
  integral: Float64Array,
  width: number,
  height: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
): { sum: number; area: number } {
  const cx0 = Math.max(0, Math.min(width, Math.floor(x0)));
  const cy0 = Math.max(0, Math.min(height, Math.floor(y0)));
  const cx1 = Math.max(cx0, Math.min(width, Math.ceil(x1)));
  const cy1 = Math.max(cy0, Math.min(height, Math.ceil(y1)));
  const area = (cx1 - cx0) * (cy1 - cy0);
  if (area <= 0) return { sum: 0, area: 0 };

  const stride = width + 1;
  const sum =
    integral[cy1 * stride + cx1] -
    integral[cy0 * stride + cx1] -
    integral[cy1 * stride + cx0] +
    integral[cy0 * stride + cx0];

  return { sum, area };
}

function detectCornerFiducial(
  luma: Uint8Array,
  integral: Float64Array,
  width: number,
  height: number,
  searchX0: number,
  searchY0: number,
  searchX1: number,
  searchY1: number,
  boxW: number,
  boxH: number,
): OmrPoint | null {
  const halfInnerW = Math.max(3, boxW * 0.42);
  const halfInnerH = Math.max(3, boxH * 0.42);
  const halfOuterW = Math.max(6, boxW * 0.95);
  const halfOuterH = Math.max(6, boxH * 0.95);

  const minX = Math.max(Math.ceil(halfOuterW * 0.6), Math.floor(searchX0));
  const maxX = Math.min(width - Math.ceil(halfOuterW * 0.6), Math.ceil(searchX1));
  const minY = Math.max(Math.ceil(halfOuterH * 0.6), Math.floor(searchY0));
  const maxY = Math.min(height - Math.ceil(halfOuterH * 0.6), Math.ceil(searchY1));

  const step = Math.max(1, Math.round(Math.min(boxW, boxH) / 10));

  let bestScore = -1;
  let bestCx = 0;
  let bestCy = 0;
  let bestInnerMean = 255;
  let bestRingMean = 255;

  for (let cy = minY; cy <= maxY; cy += step) {
    for (let cx = minX; cx <= maxX; cx += step) {
      const inner = rectSum(
        integral,
        width,
        height,
        cx - halfInnerW,
        cy - halfInnerH,
        cx + halfInnerW,
        cy + halfInnerH,
      );
      if (inner.area === 0) continue;
      const innerMean = inner.sum / inner.area;
      if (innerMean > 140) continue;

      const outer = rectSum(
        integral,
        width,
        height,
        cx - halfOuterW,
        cy - halfOuterH,
        cx + halfOuterW,
        cy + halfOuterH,
      );
      const mid = rectSum(
        integral,
        width,
        height,
        cx - boxW * 0.6,
        cy - boxH * 0.6,
        cx + boxW * 0.6,
        cy + boxH * 0.6,
      );

      const ringArea = outer.area - mid.area;
      if (ringArea <= 0) continue;
      const ringMean = (outer.sum - mid.sum) / ringArea;

      const contrast = ringMean - innerMean;
      if (contrast < 50 || innerMean > ringMean * 0.68) continue;

      if (contrast > bestScore) {
        bestScore = contrast;
        bestCx = cx;
        bestCy = cy;
        bestInnerMean = innerMean;
        bestRingMean = ringMean;
      }
    }
  }

  if (bestScore < 0) {
    return null;
  }

  // Sub-pixel weighted centroid refinement inside the fiducial square
  const thresh = (bestInnerMean + bestRingMean) * 0.5;
  const rx0 = Math.max(0, Math.floor(bestCx - boxW * 0.72));
  const rx1 = Math.min(width - 1, Math.ceil(bestCx + boxW * 0.72));
  const ry0 = Math.max(0, Math.floor(bestCy - boxH * 0.72));
  const ry1 = Math.min(height - 1, Math.ceil(bestCy + boxH * 0.72));

  let sumW = 0;
  let sumX = 0;
  let sumY = 0;

  for (let y = ry0; y <= ry1; y++) {
    const rowOff = y * width;
    for (let x = rx0; x <= rx1; x++) {
      const lum = luma[rowOff + x];
      if (lum < thresh) {
        const w = thresh - lum;
        sumW += w;
        sumX += x * w;
        sumY += y * w;
      }
    }
  }

  if (sumW <= 0) {
    return { x: bestCx, y: bestCy };
  }

  return {
    x: sumX / sumW,
    y: sumY / sumW,
  };
}

function detectFiducials(
  luma: Uint8Array,
  integral: Float64Array,
  width: number,
  height: number,
  canonicalQuad: OmrQuad,
): { quad: OmrQuad; fiducialsFound: boolean; detectedFiducialCount: number } {
  const boxW = Math.max(8, (width * 10) / OMR_PAGE_WIDTH_MM);
  const boxH = Math.max(8, (height * 10) / OMR_PAGE_HEIGHT_MM);

  const tl = detectCornerFiducial(
    luma,
    integral,
    width,
    height,
    0,
    0,
    width * 0.28,
    height * 0.24,
    boxW,
    boxH,
  );
  const tr = detectCornerFiducial(
    luma,
    integral,
    width,
    height,
    width * 0.72,
    0,
    width,
    height * 0.24,
    boxW,
    boxH,
  );
  const bl = detectCornerFiducial(
    luma,
    integral,
    width,
    height,
    0,
    height * 0.76,
    width * 0.28,
    height,
    boxW,
    boxH,
  );
  const br = detectCornerFiducial(
    luma,
    integral,
    width,
    height,
    width * 0.72,
    height * 0.76,
    width,
    height,
    boxW,
    boxH,
  );

  const foundCount = [tl, tr, bl, br].filter((p) => p !== null).length;

  if (foundCount === 4 && tl && tr && bl && br) {
    return {
      quad: { tl, tr, bl, br },
      fiducialsFound: true,
      detectedFiducialCount: 4,
    };
  }

  // Reconstruct 1 missing corner via parallelogram geometry if 3 corners were found
  if (foundCount === 3) {
    if (!tl && tr && bl && br) {
      return {
        quad: { tl: { x: tr.x + bl.x - br.x, y: tr.y + bl.y - br.y }, tr, bl, br },
        fiducialsFound: true,
        detectedFiducialCount: 3,
      };
    }
    if (tl && !tr && bl && br) {
      return {
        quad: { tl, tr: { x: tl.x + br.x - bl.x, y: tl.y + br.y - bl.y }, bl, br },
        fiducialsFound: true,
        detectedFiducialCount: 3,
      };
    }
    if (tl && tr && !bl && br) {
      return {
        quad: { tl, tr, bl: { x: tl.x + br.x - tr.x, y: tl.y + br.y - tr.y }, br },
        fiducialsFound: true,
        detectedFiducialCount: 3,
      };
    }
    if (tl && tr && bl && !br) {
      return {
        quad: { tl, tr, bl, br: { x: tr.x + bl.x - tl.x, y: tr.y + bl.y - tl.y } },
        fiducialsFound: true,
        detectedFiducialCount: 3,
      };
    }
  }

  return {
    quad: canonicalQuad,
    fiducialsFound: false,
    detectedFiducialCount: foundCount,
  };
}

export function mapNormalizedPoint(quad: OmrQuad, nx: number, ny: number): OmrPoint {
  const topX = quad.tl.x + nx * (quad.tr.x - quad.tl.x);
  const topY = quad.tl.y + nx * (quad.tr.y - quad.tl.y);
  const botX = quad.bl.x + nx * (quad.br.x - quad.bl.x);
  const botY = quad.bl.y + nx * (quad.br.y - quad.bl.y);
  return {
    x: topX + ny * (botX - topX),
    y: topY + ny * (botY - topY),
  };
}

/**
 * Computes a tight pixel bounding box around a single OMR item row (item # + bubbles)
 * for cropped inline review strips in the Paper Inspector.
 */
export function computeItemRowCropRect(
  itemLayout: OmrItemLayout,
  quad: OmrDetectedQuad,
  imgWidth: number,
  imgHeight: number,
): { sx: number; sy: number; sw: number; sh: number } {
  const scaleX = quad.width > 0 ? imgWidth / quad.width : 1;
  const scaleY = quad.height > 0 ? imgHeight / quad.height : 1;

  const rMm = itemLayout.bubbles[0]?.rMm ?? 2.2;
  const minXMm = Math.min(
    itemLayout.numberXMm - 7.5,
    ...(itemLayout.bubbles.map((b) => b.xMm - b.rMm * 2.2)),
    ...(itemLayout.writeInBox ? [itemLayout.writeInBox.xMm - 2] : []),
  );
  const maxXMm = Math.max(
    ...(itemLayout.bubbles.map((b) => b.xMm + b.rMm * 2.2)),
    ...(itemLayout.writeInBox
      ? [itemLayout.writeInBox.xMm + itemLayout.writeInBox.widthMm + 2]
      : [itemLayout.numberXMm + 22]),
  );
  const padYMm = Math.max(4.6, rMm * 2.35);
  const minYMm = itemLayout.rowYMm - padYMm;
  const maxYMm = itemLayout.rowYMm + padYMm;

  const corners = [
    mapNormalizedPoint(quad, toNormalizedX(minXMm), toNormalizedY(minYMm)),
    mapNormalizedPoint(quad, toNormalizedX(maxXMm), toNormalizedY(minYMm)),
    mapNormalizedPoint(quad, toNormalizedX(minXMm), toNormalizedY(maxYMm)),
    mapNormalizedPoint(quad, toNormalizedX(maxXMm), toNormalizedY(maxYMm)),
  ];

  const xs = corners.map((c) => c.x * scaleX);
  const ys = corners.map((c) => c.y * scaleY);

  const sx = Math.max(0, Math.floor(Math.min(...xs)));
  const sy = Math.max(0, Math.floor(Math.min(...ys)));
  const ex = Math.min(imgWidth, Math.ceil(Math.max(...xs)));
  const ey = Math.min(imgHeight, Math.ceil(Math.max(...ys)));

  return {
    sx,
    sy,
    sw: Math.max(1, ex - sx),
    sh: Math.max(1, ey - sy),
  };
}

interface BubbleMetric {
  label: string;
  darkness: number;
  overflowRatio: number;
  overflowQuadrants: number;
  isCrossedOut: boolean;
}

function measureBubbleRowMetrics(
  luma: Uint8Array,
  width: number,
  height: number,
  quad: OmrQuad,
  spanXPx: number,
  bubbles: OmrBubbleCoord[],
): BubbleMetric[] {
  if (bubbles.length === 0) return [];

  // Pass 1: Gather outer-halo luminance samples across the whole row to determine
  // a robust 80th-percentile paper baseline (unaffected by a cross-out over 1 bubble).
  const ringSamples: number[] = [];
  const bubbleGeometry = bubbles.map((b) => {
    const pt = mapNormalizedPoint(quad, b.nx, b.ny);
    const rPx = Math.max(2, b.nr * spanXPx);
    return { label: b.label, cx: pt.x, cy: pt.y, rPx };
  });

  for (const bg of bubbleGeometry) {
    const ringMinR = Math.max(bg.rPx + 1.5, bg.rPx * 1.28);
    const ringMaxR = Math.max(ringMinR + 2, bg.rPx * 1.88);
    const ringMinR2 = ringMinR * ringMinR;
    const ringMaxR2 = ringMaxR * ringMaxR;

    const x0 = Math.max(0, Math.floor(bg.cx - ringMaxR));
    const x1 = Math.min(width - 1, Math.ceil(bg.cx + ringMaxR));
    const y0 = Math.max(0, Math.floor(bg.cy - ringMaxR));
    const y1 = Math.min(height - 1, Math.ceil(bg.cy + ringMaxR));

    for (let y = y0; y <= y1; y++) {
      const dy = y - bg.cy;
      const dy2 = dy * dy;
      const rowOff = y * width;
      for (let x = x0; x <= x1; x++) {
        const dx = x - bg.cx;
        const d2 = dx * dx + dy2;
        if (d2 >= ringMinR2 && d2 <= ringMaxR2) {
          ringSamples.push(luma[rowOff + x]);
        }
      }
    }
  }

  let rowPaperLuma = 240;
  if (ringSamples.length > 0) {
    ringSamples.sort((a, b) => a - b);
    rowPaperLuma = ringSamples[Math.min(ringSamples.length - 1, Math.floor(ringSamples.length * 0.8))];
  }

  // Pass 2: Measure interior darkness and outer-halo ink overflow (cross-out strokes) per bubble
  const inkThresh = rowPaperLuma * 0.74;

  return bubbleGeometry.map((bg) => {
    const innerR = Math.max(1.5, bg.rPx * 0.72);
    const ringMinR = Math.max(innerR + 1.5, bg.rPx * 1.28);
    const ringMaxR = Math.max(ringMinR + 2, bg.rPx * 1.88);

    const innerR2 = innerR * innerR;
    const ringMinR2 = ringMinR * ringMinR;
    const ringMaxR2 = ringMaxR * ringMaxR;

    const x0 = Math.max(0, Math.floor(bg.cx - ringMaxR));
    const x1 = Math.min(width - 1, Math.ceil(bg.cx + ringMaxR));
    const y0 = Math.max(0, Math.floor(bg.cy - ringMaxR));
    const y1 = Math.min(height - 1, Math.ceil(bg.cy + ringMaxR));

    let innerSum = 0;
    let innerCount = 0;
    let ringCount = 0;
    let darkHaloCount = 0;

    const quadTotal = [0, 0, 0, 0];
    const quadDark = [0, 0, 0, 0];

    for (let y = y0; y <= y1; y++) {
      const dy = y - bg.cy;
      const dy2 = dy * dy;
      const rowOff = y * width;
      for (let x = x0; x <= x1; x++) {
        const dx = x - bg.cx;
        const d2 = dx * dx + dy2;
        if (d2 <= innerR2) {
          innerSum += luma[rowOff + x];
          innerCount++;
        } else if (d2 >= ringMinR2 && d2 <= ringMaxR2) {
          const lum = luma[rowOff + x];
          ringCount++;
          const qIdx = (dx >= 0 ? 0 : 1) + (dy >= 0 ? 0 : 2);
          quadTotal[qIdx]++;
          if (lum < inkThresh) {
            darkHaloCount++;
            quadDark[qIdx]++;
          }
        }
      }
    }

    if (innerCount === 0 || ringCount === 0 || rowPaperLuma <= 30) {
      return {
        label: bg.label,
        darkness: 0,
        overflowRatio: 0,
        overflowQuadrants: 0,
        isCrossedOut: false,
      };
    }

    const innerMean = innerSum / innerCount;
    const darkness = Math.max(0, (rowPaperLuma - innerMean) / rowPaperLuma);
    const overflowRatio = darkHaloCount / ringCount;

    let overflowQuadrants = 0;
    for (let q = 0; q < 4; q++) {
      if (quadTotal[q] > 0 && quadDark[q] / quadTotal[q] >= 0.06) {
        overflowQuadrants++;
      }
    }

    const isCrossedOut =
      darkness >= 0.14 && overflowRatio >= 0.055 && overflowQuadrants >= 2;

    return {
      label: bg.label,
      darkness,
      overflowRatio,
      overflowQuadrants,
      isCrossedOut,
    };
  });
}

function measureBubbleRow(
  luma: Uint8Array,
  width: number,
  height: number,
  quad: OmrQuad,
  spanXPx: number,
  bubbles: OmrBubbleCoord[],
): Array<{ label: string; darkness: number }> {
  return measureBubbleRowMetrics(luma, width, height, quad, spanXPx, bubbles).map((m) => ({
    label: m.label,
    darkness: m.darkness,
  }));
}

function classifyStudentDigit(
  scores: Array<{ label: string; darkness: number }>,
): { kind: 'digit'; digit: number } | { kind: 'blank' } | { kind: 'multi' } {
  const sorted = [...scores].sort((a, b) => b.darkness - a.darkness);
  const best = sorted[0];
  const second = sorted[1];

  if (!best || best.darkness < 0.18) {
    return { kind: 'blank' };
  }
  if (second && second.darkness >= 0.24 && second.darkness >= best.darkness * 0.6) {
    return { kind: 'multi' };
  }
  if (best.darkness >= 0.24) {
    return { kind: 'digit', digit: Number(best.label) };
  }
  return { kind: 'blank' };
}

function detectStudentNumber(
  luma: Uint8Array,
  width: number,
  height: number,
  quad: OmrQuad,
  spanXPx: number,
  tensBubbles: OmrBubbleCoord[],
  onesBubbles: OmrBubbleCoord[],
): number | null {
  const tens = classifyStudentDigit(measureBubbleRow(luma, width, height, quad, spanXPx, tensBubbles));
  const ones = classifyStudentDigit(measureBubbleRow(luma, width, height, quad, spanXPx, onesBubbles));

  if (tens.kind === 'multi' || ones.kind === 'multi') {
    return null;
  }
  if (tens.kind === 'digit' && ones.kind === 'digit') {
    return tens.digit * 10 + ones.digit;
  }
  if (tens.kind === 'blank' && ones.kind === 'digit') {
    return ones.digit;
  }
  return null;
}

function classifyBubbleQuestion(metrics: BubbleMetric[]): {
  detectedAnswer: string | null;
  selectedAnswer: string | null;
  confidence: number;
  flagged: boolean;
  flagReason?: ScannedAnswerDetail['flagReason'];
  shadedAnswers?: string[];
  crossedOutAnswers?: string[];
  suggestedAnswer?: string | null;
} {
  const crossedOut = metrics.filter((m) => m.isCrossedOut);
  const nonCrossedSorted = metrics
    .filter((m) => !m.isCrossedOut)
    .sort((a, b) => b.darkness - a.darkness);

  // 1. Crossed-out bubble(s) detected: ALWAYS flag for teacher confirmation (default 0 pts)
  if (crossedOut.length > 0) {
    const cleanTop = nonCrossedSorted[0];
    const cleanShaded = cleanTop && cleanTop.darkness >= 0.24
      ? metrics.filter(
          (m) =>
            !m.isCrossedOut &&
            m.darkness >= 0.24 &&
            m.darkness >= cleanTop.darkness * 0.55,
        )
      : [];

    const crossedLabels = crossedOut.map((c) => c.label);

    if (cleanShaded.length === 1) {
      return {
        detectedAnswer: 'CROSSED_OUT',
        selectedAnswer: null,
        confidence: 0.45,
        flagged: true,
        flagReason: 'crossed_out',
        crossedOutAnswers: crossedLabels,
        shadedAnswers: [cleanShaded[0].label],
        suggestedAnswer: cleanShaded[0].label,
      };
    }

    if (cleanShaded.length >= 2) {
      return {
        detectedAnswer: 'MULTI',
        selectedAnswer: null,
        confidence: 0.1,
        flagged: true,
        flagReason: 'multi_shaded',
        crossedOutAnswers: crossedLabels,
        shadedAnswers: cleanShaded.map((c) => c.label),
        suggestedAnswer: null,
      };
    }

    return {
      detectedAnswer: 'CROSSED_OUT',
      selectedAnswer: null,
      confidence: 0.2,
      flagged: true,
      flagReason: 'crossed_out',
      crossedOutAnswers: crossedLabels,
      shadedAnswers: [],
      suggestedAnswer: null,
    };
  }

  const best = nonCrossedSorted[0];
  const second = nonCrossedSorted[1];

  // 2. Blank
  if (!best || best.darkness < 0.16) {
    return {
      detectedAnswer: null,
      selectedAnswer: null,
      confidence: best ? Math.max(0, Math.min(1, 1 - best.darkness / 0.16)) : 1,
      flagged: true,
      flagReason: 'blank',
    };
  }

  const secondDarkness = second?.darkness ?? 0;

  // 3. Multi-shaded (2+ bubbles shaded): report exact count & shaded letters in sheet order
  if (second && secondDarkness >= 0.24 && secondDarkness >= best.darkness * 0.55) {
    const activeShaded = metrics.filter(
      (m) => !m.isCrossedOut && m.darkness >= 0.24 && m.darkness >= best.darkness * 0.55,
    );
    return {
      detectedAnswer: 'MULTI',
      selectedAnswer: null,
      confidence: Math.max(0, Math.min(1, best.darkness - secondDarkness)),
      flagged: true,
      flagReason: 'multi_shaded',
      shadedAnswers: activeShaded.map((m) => m.label),
      suggestedAnswer: null,
    };
  }

  // 4. Faint / narrow-margin single mark
  const margin = best.darkness - secondDarkness;
  const isFaint = best.darkness < 0.34 || margin < 0.14;

  if (isFaint) {
    const conf = Math.max(0.3, Math.min(0.69, best.darkness * 1.4));
    return {
      detectedAnswer: best.label,
      selectedAnswer: best.label,
      confidence: Number(conf.toFixed(3)),
      flagged: true,
      flagReason: 'faint',
    };
  }

  // 5. Clean single mark
  const conf = Math.max(0.7, Math.min(1, margin / 0.6));
  return {
    detectedAnswer: best.label,
    selectedAnswer: best.label,
    confidence: Number(conf.toFixed(3)),
    flagged: false,
  };
}

/**
 * Analyzes an RGBA image buffer against the shared OMR layout for `answerKey`.
 * Pure pixel-buffer function (works identically in Node tests and browser Canvas).
 */
export function analyzeOmrImageData(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  answerKey: AnswerKey,
): OmrScanAnalysis {
  const layout = computeOmrLayout(answerKey);
  const { luma, integral } = buildIntegralImage(rgba, width, height);

  const canonicalQuad: OmrQuad = {
    tl: {
      x: (15 / OMR_PAGE_WIDTH_MM) * width,
      y: (15 / OMR_PAGE_HEIGHT_MM) * height,
    },
    tr: {
      x: (195 / OMR_PAGE_WIDTH_MM) * width,
      y: (15 / OMR_PAGE_HEIGHT_MM) * height,
    },
    bl: {
      x: (15 / OMR_PAGE_WIDTH_MM) * width,
      y: (282 / OMR_PAGE_HEIGHT_MM) * height,
    },
    br: {
      x: (195 / OMR_PAGE_WIDTH_MM) * width,
      y: (282 / OMR_PAGE_HEIGHT_MM) * height,
    },
  };

  const { quad, fiducialsFound, detectedFiducialCount } = detectFiducials(
    luma,
    integral,
    width,
    height,
    canonicalQuad,
  );

  const spanXPx =
    (Math.hypot(quad.tr.x - quad.tl.x, quad.tr.y - quad.tl.y) +
      Math.hypot(quad.br.x - quad.bl.x, quad.br.y - quad.bl.y)) /
    2;

  const detectedStudentNumber = detectStudentNumber(
    luma,
    width,
    height,
    quad,
    spanXPx,
    layout.studentNumberGrid.tens,
    layout.studentNumberGrid.ones,
  );

  const rawDetails: ScannedAnswerDetail[] = layout.items.map((itemLayout) => {
    if (itemLayout.type === 'short' || itemLayout.bubbles.length === 0) {
      return {
        itemNumber: itemLayout.itemNumber,
        detectedAnswer: null,
        selectedAnswer: null,
        confidence: 1,
        flagged: true,
        flagReason: 'short_answer',
        isCorrect: false,
        pointsEarned: 0,
        maxPoints: 0,
      };
    }

    const rowMetrics = measureBubbleRowMetrics(
      luma,
      width,
      height,
      quad,
      spanXPx,
      itemLayout.bubbles,
    );
    const classified = classifyBubbleQuestion(rowMetrics);

    return {
      itemNumber: itemLayout.itemNumber,
      detectedAnswer: classified.detectedAnswer,
      selectedAnswer: classified.selectedAnswer,
      confidence: classified.confidence,
      flagged: classified.flagged,
      ...(classified.flagReason !== undefined ? { flagReason: classified.flagReason } : {}),
      ...(classified.shadedAnswers !== undefined
        ? { shadedAnswers: classified.shadedAnswers }
        : {}),
      ...(classified.crossedOutAnswers !== undefined
        ? { crossedOutAnswers: classified.crossedOutAnswers }
        : {}),
      ...(classified.suggestedAnswer !== undefined
        ? { suggestedAnswer: classified.suggestedAnswer }
        : {}),
      isCorrect: false,
      pointsEarned: 0,
      maxPoints: 0,
    };
  });

  const graded = gradeScannedAnswers(rawDetails, answerKey);
  const status: Extract<ScanItemStatus, 'graded' | 'needs_review'> =
    graded.flaggedCount > 0 ? 'needs_review' : 'graded';

  return {
    answers: graded.answers,
    totalScore: graded.totalScore,
    maxScore: graded.maxScore,
    flaggedCount: graded.flaggedCount,
    detectedStudentNumber,
    status,
    fiducialsFound,
    detectedFiducialCount,
    detectedQuad: {
      tl: { ...quad.tl },
      tr: { ...quad.tr },
      bl: { ...quad.bl },
      br: { ...quad.br },
      width,
      height,
    },
  };
}

export type OmrImageSource =
  | HTMLImageElement
  | HTMLVideoElement
  | HTMLCanvasElement
  | ImageBitmap
  | Blob
  | File;

function loadImageFromBlob(blob: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Failed to decode image file for OMR scanning.'));
    };
    img.src = url;
  });
}

function getSourceDimensions(
  src: HTMLImageElement | HTMLVideoElement | HTMLCanvasElement | ImageBitmap,
): { width: number; height: number } {
  if ('videoWidth' in src) {
    return { width: src.videoWidth, height: src.videoHeight };
  }
  if ('naturalWidth' in src) {
    return { width: src.naturalWidth, height: src.naturalHeight };
  }
  return { width: src.width, height: src.height };
}

function isBlobSource(source: OmrImageSource): source is Blob {
  return typeof Blob !== 'undefined' && source instanceof Blob;
}

/**
 * Browser Canvas helper: resizes an image, video frame, canvas, or file to max 1000px
 * width, extracts RGBA pixels, and runs `analyzeOmrImageData`.
 */
export async function scanImageSourceToOmr(
  source: OmrImageSource,
  answerKey: AnswerKey,
): Promise<{ analysis: OmrScanAnalysis; imageDataUrl: string }> {
  let drawable: HTMLImageElement | HTMLVideoElement | HTMLCanvasElement | ImageBitmap;
  let bitmapToClose: ImageBitmap | null = null;

  if (isBlobSource(source)) {
    if (typeof createImageBitmap === 'function') {
      bitmapToClose = await createImageBitmap(source);
      drawable = bitmapToClose;
    } else {
      drawable = await loadImageFromBlob(source);
    }
  } else {
    drawable = source;
  }

  try {
    const { width: srcW, height: srcH } = getSourceDimensions(drawable);
    if (srcW <= 0 || srcH <= 0) {
      throw new Error('Image source has empty dimensions.');
    }

    const maxW = 1000;
    const scale = srcW > maxW ? maxW / srcW : 1;
    const targetW = Math.max(1, Math.round(srcW * scale));
    const targetH = Math.max(1, Math.round(srcH * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Could not acquire 2D canvas context for OMR scanning.');
    }

    ctx.drawImage(drawable, 0, 0, targetW, targetH);
    const imageData = ctx.getImageData(0, 0, targetW, targetH);
    const analysis = analyzeOmrImageData(imageData.data, targetW, targetH, answerKey);
    const imageDataUrl = canvas.toDataURL('image/jpeg', 0.85);

    return { analysis, imageDataUrl };
  } finally {
    if (bitmapToClose) {
      bitmapToClose.close();
    }
  }
}
