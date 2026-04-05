import { normalizeToken } from '@/src/services/extraction/helpers';
import type { DetectedLine } from '@/src/services/vision/detectLines';
import type { OCRToken } from '@/src/services/ocr/ocrWithBoxes';

export type UnderlineMatch = {
  isLikelyUnderlined: boolean;
  underlineConfidence: number;
};

const MAX_BASELINE_GAP_RATIO = 0.045;
const MIN_OVERLAP_RATIO = 0.12;

/**
 * Maps detected horizontal segments to OCR word boxes. Lines and tokens must share the same coordinate space.
 */
export function matchLinesToOcrTokens(
  tokens: OCRToken[],
  lines: DetectedLine[],
  imageWidth: number,
  imageHeight: number,
): Map<string, UnderlineMatch> {
  const out = new Map<string, UnderlineMatch>();
  const scaleRef = Math.max(imageWidth, imageHeight, 1);

  for (const token of tokens) {
    const key = normalizeToken(token.text);
    if (!key) continue;

    const bbox = token.bbox;
    const baselineY = bbox.y + bbox.height;
    const wordLeft = bbox.x;
    const wordRight = bbox.x + bbox.width;
    const wordW = Math.max(1, bbox.width);

    let best = 0;

    for (const line of lines) {
      const ly = (line.y1 + line.y2) / 2;
      const gap = ly - baselineY;
      if (gap < 0 || gap > scaleRef * MAX_BASELINE_GAP_RATIO) continue;

      const lx1 = Math.min(line.x1, line.x2);
      const lx2 = Math.max(line.x1, line.x2);
      const overlap = Math.max(0, Math.min(wordRight, lx2) - Math.max(wordLeft, lx1));
      const overlapRatio = overlap / wordW;
      if (overlapRatio < MIN_OVERLAP_RATIO) continue;

      const lenScore = Math.min(1, (lx2 - lx1) / (wordW * 1.4));
      const gapScore = 1 - Math.min(1, gap / (scaleRef * MAX_BASELINE_GAP_RATIO));
      const score = 0.55 * overlapRatio + 0.25 * lenScore + 0.2 * gapScore;
      if (score > best) best = score;
    }

    const prev = out.get(key);
    const uc = Math.max(prev?.underlineConfidence ?? 0, best);
    out.set(key, {
      isLikelyUnderlined: uc >= 0.38,
      underlineConfidence: Math.min(1, Math.max(0, uc)),
    });
  }

  return out;
}
