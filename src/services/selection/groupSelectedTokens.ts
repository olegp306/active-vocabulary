import type { ReadingTextToken } from '@/src/services/selection/tokenizeRecognizedText';

export type AdjacentWordGroup = {
  pageId: string;
  /** Word tokens in order (same page, consecutive word indices). */
  words: ReadingTextToken[];
};

/**
 * Groups selected word tokens into runs of adjacent words on the same page (phrase candidates).
 */
export function groupAdjacentSelectedWords(
  allTokensByPage: Map<string, ReadingTextToken[]>,
  selectedIds: Set<string>,
): AdjacentWordGroup[] {
  const groups: AdjacentWordGroup[] = [];

  for (const [pageId, tokens] of allTokensByPage) {
    const words = tokens.filter((t) => t.kind === 'word' && selectedIds.has(t.id));
    if (words.length === 0) continue;

    words.sort((a, b) => a.wordIndex - b.wordIndex);

    let run: ReadingTextToken[] = [words[0]!];
    for (let i = 1; i < words.length; i++) {
      const prev = run[run.length - 1]!;
      const cur = words[i]!;
      if (cur.wordIndex === prev.wordIndex + 1) {
        run.push(cur);
      } else {
        groups.push({ pageId, words: run });
        run = [cur];
      }
    }
    groups.push({ pageId, words: run });
  }

  return groups;
}

/** Phrase-level translation for a token: all words in an adjacent group share the same string. */
export function phraseTranslationForToken(
  groups: AdjacentWordGroup[],
  wordTranslationMap: Record<string, string>,
  tokenId: string,
): string {
  const g = groups.find((gr) => gr.words.some((w) => w.id === tokenId));
  if (!g?.words.length) return 'No translation yet';
  const key = g.words[0]!.id;
  const t = wordTranslationMap[key]?.trim();
  return t && t.length > 0 ? t : 'No translation yet';
}
