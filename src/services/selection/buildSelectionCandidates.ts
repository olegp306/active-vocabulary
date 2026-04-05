import type { AdjacentWordGroup } from '@/src/services/selection/groupSelectedTokens';

export type SelectionCandidateKind = 'word' | 'phrase';

export type SelectionCandidate = {
  /** Surface text to store on the card (user’s choice). */
  text: string;
  /** Sentence or clause containing the selection. */
  sentenceContext: string;
  kind: SelectionCandidateKind;
  pageId: string;
  pageImageUri: string;
  pageIndex: number;
};

/**
 * Window around the selection for sentence context (works with imperfect OCR).
 */
export function extractSentenceContext(fullPageText: string, start: number, end: number): string {
  const text = fullPageText ?? '';
  if (text.length === 0) return '';
  const a = Math.max(0, Math.min(start, text.length));
  const b = Math.max(a, Math.min(end, text.length));
  const pad = 200;
  return text.slice(Math.max(0, a - pad), Math.min(text.length, b + pad)).trim();
}

export function buildSelectionCandidates(
  groups: AdjacentWordGroup[],
  pageMeta: Map<string, { imageUri: string; pageIndex: number; recognizedText: string }>,
): SelectionCandidate[] {
  const out: SelectionCandidate[] = [];

  for (const g of groups) {
    const meta = pageMeta.get(g.pageId);
    if (!meta || g.words.length === 0) continue;

    const joined = g.words.map((w) => w.text).join(' ');
    const start = g.words[0]!.startIndex;
    const end = g.words[g.words.length - 1]!.endIndex;
    const sentenceContext = extractSentenceContext(meta.recognizedText, start, end);
    const kind: SelectionCandidateKind = g.words.length > 1 ? 'phrase' : 'word';

    out.push({
      text: joined.replace(/\s+/g, ' ').trim(),
      sentenceContext,
      kind,
      pageId: g.pageId,
      pageImageUri: meta.imageUri,
      pageIndex: meta.pageIndex,
    });
  }

  return out;
}
