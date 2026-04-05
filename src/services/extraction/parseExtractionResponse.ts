import { nanoid } from '@/src/lib/id';

import { clamp01 } from '@/src/services/extraction/helpers';
import type {
  ExtractionCandidateItem,
  ExtractionCandidateType,
  ExtractionResult,
  ExtractionSourceMethod,
} from '@/src/services/extraction/types';

function asType(x: unknown): ExtractionCandidateType {
  return x === 'phrase' ? 'phrase' : 'word';
}

function asSource(x: unknown): ExtractionSourceMethod {
  if (
    x === 'vision_gpt4o_mini' ||
    x === 'fallback_heuristic' ||
    x === 'manual' ||
    x === 'ocr_geometry' ||
    x === 'merged' ||
    x === 'ai'
  ) {
    return x;
  }
  return 'unknown';
}

/**
 * Parses model JSON. Returns null if the payload is unusable.
 */
export function parseExtractionJson(raw: unknown): ExtractionResult | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  if (typeof o.rawText !== 'string') return null;
  if (!Array.isArray(o.candidateItems)) return null;

  const candidateItems: ExtractionCandidateItem[] = [];

  for (const item of o.candidateItems) {
    if (!item || typeof item !== 'object') continue;
    const c = item as Record<string, unknown>;
    const text = typeof c.text === 'string' ? c.text.trim() : '';
    if (!text) continue;

    const normalizedText =
      typeof c.normalizedText === 'string' && c.normalizedText.trim().length > 0
        ? c.normalizedText.trim().toLowerCase()
        : text.toLowerCase();

    const sentenceContext =
      typeof c.sentenceContext === 'string' ? c.sentenceContext.trim() : '';

    let startIndex: number | undefined;
    let endIndex: number | undefined;
    if (typeof c.startIndex === 'number' && Number.isFinite(c.startIndex)) startIndex = Math.floor(c.startIndex);
    if (typeof c.endIndex === 'number' && Number.isFinite(c.endIndex)) endIndex = Math.floor(c.endIndex);

    const isLikelyUnderlined = Boolean(c.isLikelyUnderlined);
    let underlineConfidence = clamp01(
      typeof c.underlineConfidence === 'number' ? c.underlineConfidence : isLikelyUnderlined ? 0.62 : 0.12,
    );

    candidateItems.push({
      id: typeof c.id === 'string' && c.id.length > 0 ? c.id : nanoid(),
      type: asType(c.type),
      text,
      normalizedText,
      sentenceContext,
      confidence: clamp01(typeof c.confidence === 'number' ? c.confidence : 0.5),
      sourceMethod: asSource(c.sourceMethod),
      isLikelyUnderlined,
      underlineConfidence,
      startIndex,
      endIndex,
    });
  }

  return {
    rawText: o.rawText,
    candidateItems,
  };
}
