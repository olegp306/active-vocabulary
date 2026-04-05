import { StyleSheet, Text, type TextProps } from 'react-native';

import { typography } from '@/constants/theme';

type Props = {
  sentence: string;
  /** Substring to emphasize (case-insensitive first match). */
  highlight: string;
  textColor: string;
  highlightBackgroundColor: string;
  /** Base text style; defaults to body. */
  textStyle?: TextProps['style'];
};

/**
 * Renders a sentence with the selected word/phrase visually emphasized.
 */
export function HighlightedSentence({
  sentence,
  highlight,
  textColor,
  highlightBackgroundColor,
  textStyle,
}: Props) {
  const h = highlight.trim();
  if (!sentence.trim()) {
    return (
      <Text style={[typography.body, { color: textColor }, textStyle]}>—</Text>
    );
  }
  if (!h) {
    return <Text style={[typography.body, { color: textColor }, textStyle]}>{sentence}</Text>;
  }

  const lower = sentence.toLowerCase();
  const idx = lower.indexOf(h.toLowerCase());
  if (idx < 0) {
    return <Text style={[typography.body, { color: textColor }, textStyle]}>{sentence}</Text>;
  }

  const actual = sentence.slice(idx, idx + h.length);
  const before = sentence.slice(0, idx);
  const after = sentence.slice(idx + actual.length);

  return (
    <Text style={[typography.body, { color: textColor }, textStyle]}>
      {before}
      <Text style={[styles.hl, { backgroundColor: highlightBackgroundColor }]}>{actual}</Text>
      {after}
    </Text>
  );
}

const styles = StyleSheet.create({
  hl: {
    fontWeight: '600',
  },
});
