import { useCallback, useLayoutEffect, useRef } from 'react';

import type { TokenPressPayload } from '@/src/features/reading-session/components/SelectableToken';
import { hapticDeselectWord, hapticSelectWord } from '@/src/services/haptics/selectionHaptics';

type Args = {
  selectedSet: Set<string>;
  onSelect: (tokenId: string) => void;
  onDeselect: (tokenId: string) => void;
  /** Fired after a tap that selects a word. `selectedAfterTap` is the selection including the new token. */
  onTapSelectWord: (payload: TokenPressPayload, selectedAfterTap: Set<string>) => void;
};

/**
 * Single-tap toggle: unselected → select + haptics + onTapSelectWord with tap coordinates.
 */
export function useTokenSelection({ selectedSet, onSelect, onDeselect, onTapSelectWord }: Args) {
  const selectedRef = useRef<Set<string>>(new Set(selectedSet));

  useLayoutEffect(() => {
    selectedRef.current = new Set(selectedSet);
  }, [selectedSet]);

  const onTokenPress = useCallback(
    (payload: TokenPressPayload) => {
      const { tokenId } = payload;
      if (!selectedRef.current.has(tokenId)) {
        const next = new Set(selectedRef.current).add(tokenId);
        selectedRef.current = next;
        onSelect(tokenId);
        hapticSelectWord();
        onTapSelectWord(payload, next);
        return;
      }

      const next = new Set(selectedRef.current);
      next.delete(tokenId);
      selectedRef.current = next;
      onDeselect(tokenId);
      hapticDeselectWord();
    },
    [onSelect, onDeselect, onTapSelectWord],
  );

  return { onTokenPress };
}
