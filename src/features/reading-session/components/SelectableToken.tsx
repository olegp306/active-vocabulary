import { useCallback, useRef } from 'react';
import { Text, type GestureResponderEvent, type TextStyle } from 'react-native';

import type { SelectionHighlightStyle } from '@/src/features/reading-session/constants/highlightStyles';
import { getSelectableTokenHighlightStyle } from '@/src/features/reading-session/constants/highlightStyles';
import type { AnchorRect } from '@/src/features/reading-session/utils/computeTooltipPosition';
import { isLikelyValidAnchor } from '@/src/features/reading-session/utils/computeTooltipPosition';
import type { ReadingTextToken } from '@/src/services/selection/tokenizeRecognizedText';

const TOKEN_LINE_HEIGHT = 26;

export type TokenPressPayload = {
  tokenId: string;
  text: string;
  pageX: number;
  pageY: number;
};

type Props = {
  token: ReadingTextToken;
  selected: boolean;
  highlightVariant: SelectionHighlightStyle;
  scheme: 'light' | 'dark';
  bodyStyle: TextStyle;
  textColor: string;
  registerTextRef: (tokenId: string, node: Text | null) => void;
  /** Updates layout cache for grouped phrase union fallback (measureInWindow on layout). */
  onTokenLayoutInWindow: (tokenId: string, rect: AnchorRect) => void;
  onPress: (payload: TokenPressPayload) => void;
};

/**
 * Selectable word token. Ref + layout support measure-based tooltip modes (classic / grouped).
 */
export function SelectableToken({
  token,
  selected,
  highlightVariant,
  scheme,
  bodyStyle,
  textColor,
  registerTextRef,
  onTokenLayoutInWindow,
  onPress,
}: Props) {
  const localRef = useRef<Text | null>(null);

  const setTextRef = useCallback(
    (node: Text | null) => {
      localRef.current = node;
      registerTextRef(token.id, node);
    },
    [registerTextRef, token.id],
  );

  const reportLayout = useCallback(() => {
    requestAnimationFrame(() => {
      localRef.current?.measureInWindow((x, y, width, height) => {
        const rect = { x, y, width, height };
        if (isLikelyValidAnchor(rect)) {
          onTokenLayoutInWindow(token.id, rect);
        }
      });
    });
  }, [onTokenLayoutInWindow, token.id]);

  const highlight = getSelectableTokenHighlightStyle(highlightVariant, selected, scheme);

  return (
    <Text
      ref={setTextRef}
      suppressHighlighting
      onLayout={reportLayout}
      onPress={(e: GestureResponderEvent) => {
        const { pageX, pageY } = e.nativeEvent;
        onPress({ tokenId: token.id, text: token.text, pageX, pageY });
      }}
      style={[bodyStyle, { color: textColor, lineHeight: TOKEN_LINE_HEIGHT }, highlight]}>
      {token.text}
    </Text>
  );
}
