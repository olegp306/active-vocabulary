import { StyleSheet, type TextStyle } from 'react-native';

import type { SelectionHighlightStyle } from '@/src/domain/userSettings';

export type { SelectionHighlightStyle };

/**
 * Clean block: subtle rounded rectangle.
 * Pink marker: soft translucent highlighter wash (no transform — keeps taps reliable).
 */
export function getSelectableTokenHighlightStyle(
  variant: SelectionHighlightStyle,
  selected: boolean,
  scheme: 'light' | 'dark',
): TextStyle {
  if (!selected) {
    return { backgroundColor: 'transparent' };
  }

  if (variant === 'pink_marker') {
    const washLight = 'rgba(255, 130, 190, 0.45)';
    const washDark = 'rgba(255, 140, 200, 0.38)';
    return {
      backgroundColor: scheme === 'dark' ? washDark : washLight,
      borderTopLeftRadius: 12,
      borderTopRightRadius: 9,
      borderBottomLeftRadius: 8,
      borderBottomRightRadius: 14,
      paddingHorizontal: 5,
      paddingVertical: 2,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: scheme === 'dark' ? 'rgba(255, 182, 220, 0.35)' : 'rgba(219, 39, 119, 0.28)',
    };
  }

  const softBgLight = 'rgba(0, 122, 255, 0.14)';
  const softBgDark = 'rgba(100, 180, 255, 0.22)';
  return {
    backgroundColor: scheme === 'dark' ? softBgDark : softBgLight,
    borderRadius: 12,
    paddingHorizontal: 6,
    paddingVertical: 3,
    overflow: 'hidden',
  };
}
