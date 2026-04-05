import type { Text } from 'react-native';

import type { AnchorRect } from '@/src/features/reading-session/utils/computeTooltipPosition';
import { isLikelyValidAnchor } from '@/src/features/reading-session/utils/computeTooltipPosition';
import type { ReadingTextToken } from '@/src/services/selection/tokenizeRecognizedText';

/** Resolve word tokens by id in stable id order (for phrase union / re-measure). */
export function resolveWordsFromIds(
  ids: string[],
  tokensByPage: Map<string, ReadingTextToken[]>,
): ReadingTextToken[] {
  if (ids.length === 0) return [];
  const idSet = new Set(ids);
  const byId = new Map<string, ReadingTextToken>();
  for (const tokens of tokensByPage.values()) {
    for (const t of tokens) {
      if (t.kind === 'word' && idSet.has(t.id) && !byId.has(t.id)) {
        byId.set(t.id, t);
      }
    }
  }
  return ids.map((id) => byId.get(id)).filter((x): x is ReadingTextToken => x != null);
}

/** Bounding union of token rects in window space (phrase highlight region). */
export function unionAnchorRects(rects: AnchorRect[]): AnchorRect | null {
  const ok = rects.filter(isLikelyValidAnchor);
  if (ok.length === 0) return null;
  let minX = Infinity;
  let minY = Infinity;
  let maxR = -Infinity;
  let maxB = -Infinity;
  for (const r of ok) {
    minX = Math.min(minX, r.x);
    minY = Math.min(minY, r.y);
    maxR = Math.max(maxR, r.x + r.width);
    maxB = Math.max(maxB, r.y + r.height);
  }
  return { x: minX, y: minY, width: maxR - minX, height: maxB - minY };
}

export function unionCachedLayouts(
  words: ReadingTextToken[],
  cache: Record<string, AnchorRect>,
): AnchorRect | null {
  const rects = words.map((w) => cache[w.id]).filter((r): r is AnchorRect => r !== undefined);
  return unionAnchorRects(rects);
}

/**
 * Fresh measureInWindow for each token in the group, then union. Invokes onDone once.
 */
export function measureGroupAnchorInWindow(
  words: ReadingTextToken[],
  refs: Map<string, Text>,
  onDone: (union: AnchorRect | null) => void,
): void {
  if (words.length === 0) {
    onDone(null);
    return;
  }
  const slots: (AnchorRect | null)[] = new Array(words.length).fill(null);
  let remaining = words.length;

  const finishOne = () => {
    remaining--;
    if (remaining > 0) return;
    const rects = slots.filter((s): s is AnchorRect => s !== null && isLikelyValidAnchor(s));
    onDone(rects.length > 0 ? unionAnchorRects(rects) : null);
  };

  words.forEach((w, i) => {
    const ref = refs.get(w.id);
    if (!ref) {
      finishOne();
      return;
    }
    requestAnimationFrame(() => {
      ref.measureInWindow((x, y, width, height) => {
        if (width > 0 && height > 0) {
          slots[i] = { x, y, width, height };
        }
        finishOne();
      });
    });
  });
}
