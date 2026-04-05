import type { Text } from 'react-native';

import type { AnchorRect } from '@/src/features/reading-session/utils/computeTooltipPosition';
import { isLikelyValidAnchor } from '@/src/features/reading-session/utils/computeTooltipPosition';
import {
  measureGroupAnchorInWindow,
  resolveWordsFromIds,
  unionCachedLayouts,
} from '@/src/features/reading-session/utils/groupAnchor';
import type { ReadingTextToken } from '@/src/services/selection/tokenizeRecognizedText';

/**
 * Window rect for the tapped word only — classic tooltip above the token.
 * Precise layout anchoring; falls back to null if the ref is missing or measure fails.
 */
export function measureClassicWordAnchor(
  tokenId: string,
  refs: Map<string, Text>,
  onDone: (rect: AnchorRect | null) => void,
): void {
  const ref = refs.get(tokenId);
  if (!ref) {
    onDone(null);
    return;
  }
  requestAnimationFrame(() => {
    ref.measureInWindow((x, y, width, height) => {
      const rect = { x, y, width, height };
      onDone(isLikelyValidAnchor(rect) ? rect : null);
    });
  });
}

/**
 * Union of token rects for the current adjacent phrase selection (grouped_phrase mode).
 */
export function measureGroupedPhraseAnchor(
  groupWordIds: string[],
  tokensByPage: Map<string, ReadingTextToken[]>,
  refs: Map<string, Text>,
  layoutCache: Record<string, AnchorRect>,
  onDone: (rect: AnchorRect | null) => void,
): void {
  const words = resolveWordsFromIds(groupWordIds, tokensByPage);
  if (words.length === 0) {
    onDone(null);
    return;
  }
  measureGroupAnchorInWindow(words, refs, (union) => {
    let anchor: AnchorRect | null = union;
    if (!anchor || !isLikelyValidAnchor(anchor)) {
      anchor = unionCachedLayouts(words, layoutCache);
    }
    onDone(anchor && isLikelyValidAnchor(anchor) ? anchor : null);
  });
}
