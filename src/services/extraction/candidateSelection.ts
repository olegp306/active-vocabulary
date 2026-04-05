import { nanoid } from '@/src/lib/id';

import type { ExtractionCandidateItem, ExtractionResult } from '@/src/services/extraction/types';
import {
  isLikelyJunkToken,
  normalizeToken,
  stripOuterPunctuation,
  TRIVIAL_WORDS,
} from '@/src/services/extraction/helpers';

const MAX_CANDIDATES = 28;

function computeRankingScores(c: ExtractionCandidateItem): ExtractionCandidateItem {
  const rarityScore =
    c.type === 'word' && !TRIVIAL_WORDS.has(normalizeToken(c.text)) && c.text.split(/\s+/).length === 1
      ? 0.15
      : 0;
  const phraseScore = c.type === 'phrase' ? 0.12 : 0;
  const uc = c.underlineConfidence ?? (c.isLikelyUnderlined ? 0.48 : 0);
  const finalScore = uc * 2 + c.confidence + rarityScore + phraseScore;
  return {
    ...c,
    rarityScore,
    phraseScore,
    finalScore,
  };
}

/**
 * Dedupe, drop junk, sort by final ranking score, cap list size.
 */
export function refineCandidates(result: ExtractionResult): ExtractionResult {
  const seen = new Set<string>();
  const out: ExtractionCandidateItem[] = [];

  const scored = result.candidateItems.map(computeRankingScores);
  const sorted = [...scored].sort((a, b) => (b.finalScore ?? 0) - (a.finalScore ?? 0));

  for (const c of sorted) {
    const key = normalizeToken(c.normalizedText || c.text);
    if (!key || seen.has(key)) continue;
    if (isLikelyJunkToken(c.text)) continue;
    seen.add(key);
    out.push({
      ...c,
      id: c.id || nanoid(),
      normalizedText: key,
      confidence: Math.min(1, Math.max(0, c.confidence)),
      underlineConfidence: Math.min(1, Math.max(0, c.underlineConfidence ?? 0)),
    });
    if (out.length >= MAX_CANDIDATES) break;
  }

  return { rawText: result.rawText, candidateItems: out };
}

/**
 * Cheap fallback when the model returns text but few/no candidates (no vision re-call).
 */
export function heuristicCandidatesFromRawText(rawText: string): ExtractionCandidateItem[] {
  const text = rawText.replace(/\r\n/g, '\n').trim();
  if (text.length < 20) return [];

  const sentences = text.split(/(?<=[.!?])\s+/).filter((s) => s.trim().length > 5);
  const items: ExtractionCandidateItem[] = [];

  for (const sentence of sentences.slice(0, 12)) {
    const words = sentence.split(/\s+/);
    for (const w of words) {
      const cleaned = stripOuterPunctuation(w);
      if (cleaned.length < 4) continue;
      if (TRIVIAL_WORDS.has(normalizeToken(cleaned))) continue;
      if (isLikelyJunkToken(cleaned)) continue;
      items.push({
        id: nanoid(),
        type: 'word',
        text: cleaned,
        normalizedText: normalizeToken(cleaned),
        sentenceContext: sentence.trim(),
        confidence: 0.35,
        sourceMethod: 'fallback_heuristic',
        isLikelyUnderlined: false,
        underlineConfidence: 0.1,
      });
      if (items.length >= 18) break;
    }
    if (items.length >= 18) break;
  }

  const deduped: ExtractionCandidateItem[] = [];
  const seen = new Set<string>();
  for (const it of items) {
    if (seen.has(it.normalizedText)) continue;
    seen.add(it.normalizedText);
    deduped.push(it);
  }
  return deduped;
}
