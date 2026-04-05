/**
 * Shared text helpers for extraction — no network calls.
 */

/** Very common English words to de-prioritize as standalone “vocabulary” (not exhaustive). */
export const TRIVIAL_WORDS = new Set([
  'the',
  'a',
  'an',
  'and',
  'or',
  'but',
  'in',
  'on',
  'at',
  'to',
  'for',
  'of',
  'as',
  'by',
  'with',
  'from',
  'is',
  'are',
  'was',
  'were',
  'be',
  'been',
  'being',
  'have',
  'has',
  'had',
  'do',
  'does',
  'did',
  'will',
  'would',
  'could',
  'should',
  'may',
  'might',
  'must',
  'not',
  'no',
  'yes',
  'it',
  'its',
  'this',
  'that',
  'these',
  'those',
  'i',
  'you',
  'he',
  'she',
  'we',
  'they',
  'my',
  'your',
  'his',
  'her',
  'their',
  'our',
  'if',
  'so',
  'than',
  'then',
  'there',
  'here',
  'when',
  'where',
  'which',
  'who',
  'what',
  'how',
  'all',
  'each',
  'every',
  'some',
  'any',
  'into',
  'over',
  'out',
  'up',
  'down',
  'just',
  'only',
  'also',
  'very',
  'more',
  'most',
  'such',
]);

export function normalizeToken(s: string): string {
  return s
    .trim()
    .toLowerCase()
    .replace(/['']/g, "'")
    .replace(/\s+/g, ' ');
}

/** Strip surrounding punctuation for matching. */
export function stripOuterPunctuation(s: string): string {
  return s.replace(/^[\s"'“”‘’\[\]()]+|[\s"'“”‘’.,;:!?)\]]+$/g, '').trim();
}

export function isLikelyJunkToken(text: string): boolean {
  const t = stripOuterPunctuation(text);
  if (t.length < 2) return true;
  if (/^[\d\s\-–—./]+$/.test(t)) return true;
  if (TRIVIAL_WORDS.has(normalizeToken(t)) && !t.includes(' ')) return true;
  return false;
}

export function clamp01(n: number): number {
  if (!Number.isFinite(n)) return 0.5;
  return Math.min(1, Math.max(0, n));
}
