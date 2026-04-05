import { Image } from 'react-native';

/**
 * Swappable OCR layer. Replace `tryNativeOcr` with ML Kit / Vision when using a dev build.
 */

export type OCRBBox = { x: number; y: number; width: number; height: number };

export type OCRToken = {
  text: string;
  bbox: OCRBBox;
  lineIndex?: number;
};

export type OcrWithBoxesResult = {
  tokens: OCRToken[];
  fullText: string;
  /** Which engine produced this (for debugging / future telemetry). */
  provider: 'none' | 'fake_layout' | 'native_mlkit_stub';
};

function getImageSize(uri: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    Image.getSize(
      uri,
      (width, height) => resolve({ width, height }),
      (e) => reject(e instanceof Error ? e : new Error('getSize failed')),
    );
  });
}

/**
 * Placeholder for future native OCR (e.g. ML Kit). Returns empty tokens — does not block the pipeline.
 */
export async function tryNativeOcrWithBoxes(_imageUri: string): Promise<OcrWithBoxesResult | null> {
  return null;
}

/**
 * Main entry: tries native OCR when available; otherwise returns empty tokens.
 * Call {@link buildFakeOcrTokensFromText} after you have page text (e.g. from vision LLM) for geometry.
 */
export async function extractOcrWithBoxes(imageUri: string): Promise<OcrWithBoxesResult> {
  const native = await tryNativeOcrWithBoxes(imageUri);
  if (native && native.tokens.length > 0) return { ...native, provider: 'native_mlkit_stub' };
  return { tokens: [], fullText: '', provider: 'none' };
}

/**
 * Maps plain text into synthetic word boxes in **image pixel space** so underline matching can run
 * before real OCR ships. Layout is a simple top-to-left flow model (not pixel-perfect).
 */
export function buildFakeOcrTokensFromText(
  fullText: string,
  imageWidth: number,
  imageHeight: number,
): OcrWithBoxesResult {
  const w = Math.max(1, imageWidth);
  const h = Math.max(1, imageHeight);
  const leftMargin = Math.min(48, w * 0.06);
  const topMargin = h * 0.07;
  const contentW = Math.max(40, w - leftMargin * 2);
  const lineHeight = Math.max(14, Math.min(36, h * 0.038));
  const lineGap = lineHeight * 0.22;
  const avgCharW = Math.max(5, contentW / 72);

  const lines = fullText.replace(/\r\n/g, '\n').split('\n');
  const tokens: OCRToken[] = [];
  let lineIndex = 0;
  let y = topMargin;

  for (const line of lines) {
    const trimmed = line.trimEnd();
    if (trimmed.length === 0) {
      y += lineHeight * 0.35;
      continue;
    }

    const words = trimmed.split(/\s+/).filter(Boolean);
    let x = leftMargin;
    let wordInLine = 0;
    for (const word of words) {
      const clean = word.replace(/\s/g, '');
      if (!clean) continue;
      const tw = Math.min(contentW - (x - leftMargin), Math.max(avgCharW * clean.length, avgCharW * 3));
      const th = lineHeight;
      tokens.push({
        text: clean,
        bbox: { x, y, width: tw, height: th },
        lineIndex,
      });
      x += tw + avgCharW * 0.45;
      wordInLine += 1;
      if (x > leftMargin + contentW * 0.98) {
        x = leftMargin;
        y += lineHeight + lineGap;
        lineIndex += 1;
      }
    }
    y += lineHeight + lineGap;
    lineIndex += 1;
    if (y > h * 0.94) break;
  }

  return {
    tokens,
    fullText: fullText.trim(),
    provider: 'fake_layout',
  };
}

/** Resolve image dimensions for OCR layout (same URI as extraction). */
export async function getImageDimensionsForOcr(imageUri: string): Promise<{ width: number; height: number }> {
  return getImageSize(imageUri);
}
