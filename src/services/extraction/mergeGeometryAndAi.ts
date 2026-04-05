import { normalizeToken, stripOuterPunctuation } from '@/src/services/extraction/helpers';
import type { ExtractionCandidateItem, ExtractionResult, ExtractionSourceMethod } from '@/src/services/extraction/types';
import { nanoid } from '@/src/lib/id';

type GeoHint = { underlineConfidence: number; isLikelyUnderlined: boolean };

function sentenceContaining(rawText: string, needle: string): string {
  const n = stripOuterPunctuation(needle).toLowerCase();
  if (!n || !rawText.trim()) return '';
  const sentences = rawText.split(/(?<=[.!?])\s+/).map((s) => s.trim()).filter(Boolean);
  for (const s of sentences) {
    if (s.toLowerCase().includes(n)) return s;
  }
  const idx = rawText.toLowerCase().indexOf(n);
  if (idx >= 0) {
    const start = Math.max(0, rawText.lastIndexOf('\n', idx));
    const end = rawText.indexOf('\n', idx);
    return rawText.slice(start, end > 0 ? end : undefined).trim() || rawText.slice(0, 200);
  }
  return rawText.slice(0, 200);
}

function mergeSource(ai: ExtractionSourceMethod, hasGeo: boolean): ExtractionSourceMethod {
  if (hasGeo && (ai === 'vision_gpt4o_mini' || ai === 'ai')) return 'merged';
  if (hasGeo) return 'ocr_geometry';
  return ai;
}

/**
 * Merges vision JSON candidates with OCR+geometry underline hints. Dedupes by normalized token.
 */
export function mergeGeometryAndAiCandidates(
  aiResult: ExtractionResult,
  geoByNormalized: Map<string, GeoHint>,
  rawText: string,
): ExtractionResult {
  const seen = new Set<string>();
  const merged: ExtractionCandidateItem[] = [];

  for (const c of aiResult.candidateItems) {
    const key = normalizeToken(c.normalizedText || c.text);
    if (!key || seen.has(key)) continue;
    seen.add(key);

    const geo = geoByNormalized.get(key);
    const ucAi = c.underlineConfidence ?? (c.isLikelyUnderlined ? 0.65 : 0.12);
    const ucGeo = geo?.underlineConfidence ?? 0;
    const underlineConfidence = Math.min(1, Math.max(ucAi, ucGeo));
    const isLikelyUnderlined = underlineConfidence >= 0.35;

    const hasGeo = ucGeo > 0.05;
    const sourceMethod = mergeSource(c.sourceMethod, hasGeo);

    merged.push({
      ...c,
      underlineConfidence,
      isLikelyUnderlined,
      sourceMethod,
    });
  }

  for (const [key, geo] of geoByNormalized) {
    if (seen.has(key) || geo.underlineConfidence < 0.32) continue;
    if (key.length < 3) continue;

    merged.push({
      id: nanoid(),
      type: 'word',
      text: key,
      normalizedText: key,
      sentenceContext: sentenceContaining(rawText, key),
      confidence: 0.28 + Math.min(0.35, geo.underlineConfidence * 0.35),
      sourceMethod: 'ocr_geometry',
      isLikelyUnderlined: geo.isLikelyUnderlined,
      underlineConfidence: geo.underlineConfidence,
    });
    seen.add(key);
  }

  return { rawText: aiResult.rawText, candidateItems: merged };
}
