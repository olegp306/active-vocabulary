/**
 * Token layer for tap-to-select reading UI. Upgrade later with real OCR boxes without changing call sites.
 */

export type TokenKind = 'word' | 'space' | 'punct' | 'newline';

export type ReadingTextToken = {
  /** Stable id for selection: `${pageId}:w${wordIndex}` for words; others use `${pageId}:s${start}` */
  id: string;
  pageId: string;
  kind: TokenKind;
  text: string;
  startIndex: number;
  endIndex: number;
  /** Set only for kind === 'word'; order within page for grouping */
  wordIndex: number;
};

/** Letters/numbers + common apostrophe/hyphen inside words (ASCII + common Unicode letters). */
const WORD_RE =
  /[A-Za-zÀ-ÖØ-öø-ÿĀ-žА-яа-я0-9][A-Za-zÀ-ÖØ-öø-ÿĀ-žА-яа-я0-9'’-]*/g;

function isSpaceChar(c: string): boolean {
  return c === ' ' || c === '\t' || c === '\f' || c === '\v' || c === '\u00A0';
}

/**
 * Splits recognized text into display tokens (words are tappable; spaces/punctuation/newlines are not vocabulary).
 */
export function tokenizeRecognizedText(pageId: string, recognizedText: string): ReadingTextToken[] {
  const text = recognizedText ?? '';
  if (text.length === 0) return [];

  const out: ReadingTextToken[] = [];
  let wordIndex = 0;
  let i = 0;

  while (i < text.length) {
    const ch = text[i]!;
    if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') {
        out.push({
          id: `${pageId}:nl${i}`,
          pageId,
          kind: 'newline',
          text: '\r\n',
          startIndex: i,
          endIndex: i + 2,
          wordIndex: -1,
        });
        i += 2;
        continue;
      }
      out.push({
        id: `${pageId}:nl${i}`,
        pageId,
        kind: 'newline',
        text: '\n',
        startIndex: i,
        endIndex: i + 1,
        wordIndex: -1,
      });
      i += 1;
      continue;
    }

    if (isSpaceChar(ch)) {
      let j = i + 1;
      while (j < text.length && isSpaceChar(text[j]!)) j++;
      const slice = text.slice(i, j);
      out.push({
        id: `${pageId}:s${i}`,
        pageId,
        kind: 'space',
        text: slice,
        startIndex: i,
        endIndex: j,
        wordIndex: -1,
      });
      i = j;
      continue;
    }

    const substr = text.slice(i);
    WORD_RE.lastIndex = 0;
    const m = WORD_RE.exec(substr);
    if (m && m.index === 0) {
      const w = m[0];
      const end = i + w.length;
      out.push({
        id: `${pageId}:w${wordIndex}`,
        pageId,
        kind: 'word',
        text: w,
        startIndex: i,
        endIndex: end,
        wordIndex,
      });
      wordIndex += 1;
      i = end;
      continue;
    }

    out.push({
      id: `${pageId}:p${i}`,
      pageId,
      kind: 'punct',
      text: ch,
      startIndex: i,
      endIndex: i + 1,
      wordIndex: -1,
    });
    i += 1;
  }

  return out;
}
