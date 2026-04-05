import FontAwesome from '@expo/vector-icons/FontAwesome';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { palette, radii, spacing, typography, type ColorSchemeName } from '@/constants/theme';
import { speakVocabularyText } from '@/src/services/vocabularySpeech';

type ThemeColors = (typeof palette)[ColorSchemeName];

type Props = {
  word: string;
  phrase: string;
  sentence: string;
  speechRate: number;
  colors: ThemeColors;
  /** e.g. while review outcome is saving */
  disabled?: boolean;
};

export function VocabularySpeechControls({
  word,
  phrase,
  sentence,
  speechRate,
  colors,
  disabled = false,
}: Props) {
  const canWord = word.trim().length > 0;
  const canPhrase = phrase.trim().length > 0;
  const canSentence = sentence.trim().length > 0;

  return (
    <View style={[styles.wrap, { borderColor: colors.border, backgroundColor: colors.surface }]}>
      <Text style={[typography.caption, { color: colors.textMuted, marginBottom: spacing.sm }]}>
        Pronunciation
      </Text>
      <View style={styles.row}>
        <SpeechChip
          label="Word"
          disabled={disabled || !canWord}
          colors={colors}
          onPress={() => speakVocabularyText(word, speechRate)}
        />
        <SpeechChip
          label="Phrase"
          disabled={disabled || !canPhrase}
          colors={colors}
          onPress={() => speakVocabularyText(phrase, speechRate)}
        />
        <SpeechChip
          label="Sentence"
          disabled={disabled || !canSentence}
          colors={colors}
          onPress={() => speakVocabularyText(sentence, speechRate)}
        />
      </View>
    </View>
  );
}

function SpeechChip({
  label,
  onPress,
  disabled,
  colors,
}: {
  label: string;
  onPress: () => void;
  disabled: boolean;
  colors: ThemeColors;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.chip,
        {
          borderColor: colors.border,
          backgroundColor: pressed && !disabled ? colors.background : 'transparent',
          opacity: disabled ? 0.4 : pressed ? 0.85 : 1,
        },
      ]}>
      <FontAwesome name="volume-up" size={16} color={disabled ? colors.textMuted : colors.tint} />
      <Text style={[typography.caption, { color: disabled ? colors.textMuted : colors.text, marginTop: 4 }]}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: {
    borderWidth: 1,
    borderRadius: radii.md,
    padding: spacing.md,
    marginTop: spacing.md,
  },
  row: {
    flexDirection: 'row',
    gap: spacing.sm,
    justifyContent: 'space-between',
  },
  chip: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: spacing.sm,
    borderWidth: 1,
    borderRadius: radii.sm,
  },
});
