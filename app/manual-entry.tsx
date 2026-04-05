import { useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { Screen } from '@/components/layout/Screen';
import { useColorScheme } from '@/components/useColorScheme';
import { palette, radii, spacing, typography, type ColorSchemeName } from '@/constants/theme';

type ThemeColors = (typeof palette)[ColorSchemeName];
import { buildManualBaseItem } from '@/src/features/manual-entry/buildManualBaseItem';
import { enqueuePostCreateForItems } from '@/src/features/vocabulary/postCreateQueue';
import { rescheduleReviewNotifications } from '@/src/services/reviewNotificationScheduler';
import { getUserSettings } from '@/src/storage/settingsRepository';
import { mergeVocabularyFromImport } from '@/src/storage/vocabularyRepository';
import { nanoid } from '@/src/lib/id';

export default function ManualEntryScreen() {
  const router = useRouter();
  const scheme = useColorScheme() ?? 'light';
  const colors = palette[scheme];

  const [word, setWord] = useState('');
  const [sentence, setSentence] = useState('');
  const [translation, setTranslation] = useState('');
  const [bookTitle, setBookTitle] = useState('');
  const [pageNumber, setPageNumber] = useState('');
  const [saving, setSaving] = useState(false);

  const canSave = word.trim().length > 0 && !saving;

  const save = useCallback(async () => {
    if (!canSave) return;
    const page =
      pageNumber.trim().length > 0 ? parseInt(pageNumber, 10) : undefined;
    if (pageNumber.trim().length > 0 && !Number.isFinite(page)) {
      Alert.alert('Invalid page', 'Enter a valid page number or leave it empty.');
      return;
    }
    setSaving(true);
    try {
      const settings = await getUserSettings();
      const id = nanoid();
      const item = buildManualBaseItem({
        id,
        word: word.trim(),
        sentence: sentence.trim(),
        translation: translation.trim(),
        bookTitle: bookTitle.trim() || undefined,
        pageNumber: page,
        nowMs: Date.now(),
        imageStatus: settings.automaticImageGeneration ? 'pending' : 'idle',
      });
      const { pipelineIds, resolved } = await mergeVocabularyFromImport([item]);
      await rescheduleReviewNotifications();
      enqueuePostCreateForItems(pipelineIds);
      router.replace(`/card/${resolved[0]!.id}`);
    } catch {
      Alert.alert('Error', 'Could not save the card. Please try again.');
    } finally {
      setSaving(false);
    }
  }, [bookTitle, canSave, pageNumber, router, sentence, translation, word]);

  return (
    <Screen scroll>
      <Text style={[typography.title, { color: colors.text }]}>Add manually</Text>
      <Text style={[typography.body, { color: colors.textMuted, marginTop: spacing.xs }]}>
        Enter what you know. AI enrichment and images run in the background if configured in Settings.
      </Text>

      <FieldLabel colors={colors} label="Word or phrase *" />
      <TextInput
        value={word}
        onChangeText={setWord}
        placeholder="e.g. serendipity"
        placeholderTextColor={colors.textMuted}
        style={[styles.input, { color: colors.text, borderColor: colors.border }]}
      />

      <FieldLabel colors={colors} label="Sentence / context (optional)" />
      <TextInput
        value={sentence}
        onChangeText={setSentence}
        placeholder="Where you saw it"
        placeholderTextColor={colors.textMuted}
        multiline
        style={[styles.input, styles.inputMulti, { color: colors.text, borderColor: colors.border }]}
      />

      <FieldLabel colors={colors} label="Translation (optional override)" />
      <TextInput
        value={translation}
        onChangeText={setTranslation}
        placeholder="Leave empty to let AI suggest"
        placeholderTextColor={colors.textMuted}
        style={[styles.input, { color: colors.text, borderColor: colors.border }]}
      />

      <FieldLabel colors={colors} label="Book title (optional)" />
      <TextInput
        value={bookTitle}
        onChangeText={setBookTitle}
        placeholderTextColor={colors.textMuted}
        style={[styles.input, { color: colors.text, borderColor: colors.border }]}
      />

      <FieldLabel colors={colors} label="Page (optional)" />
      <TextInput
        value={pageNumber}
        onChangeText={setPageNumber}
        keyboardType="number-pad"
        placeholderTextColor={colors.textMuted}
        style={[styles.input, { color: colors.text, borderColor: colors.border }]}
      />

      <Pressable
        disabled={!canSave}
        onPress={() => void save()}
        style={({ pressed }) => [
          styles.primaryBtn,
          {
            backgroundColor: canSave ? colors.tint : colors.border,
            opacity: pressed && canSave ? 0.88 : 1,
          },
        ]}>
        {saving ? (
          <ActivityIndicator color="#fff" />
        ) : (
          <Text style={styles.primaryBtnText}>Save card</Text>
        )}
      </Pressable>

      <Pressable onPress={() => router.back()} style={({ pressed }) => [{ marginTop: spacing.md, opacity: pressed ? 0.75 : 1 }]}>
        <Text style={[typography.subtitle, { color: colors.textMuted }]}>← Back</Text>
      </Pressable>
    </Screen>
  );
}

function FieldLabel({ label, colors }: { label: string; colors: ThemeColors }) {
  return (
    <Text style={[typography.caption, { color: colors.textMuted, marginTop: spacing.md, marginBottom: spacing.xs }]}>
      {label}
    </Text>
  );
}

const styles = StyleSheet.create({
  input: {
    borderWidth: 1,
    borderRadius: radii.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: 10,
    fontSize: 16,
  },
  inputMulti: {
    minHeight: 88,
    textAlignVertical: 'top',
  },
  primaryBtn: {
    marginTop: spacing.lg,
    borderRadius: radii.md,
    paddingVertical: 14,
    alignItems: 'center',
  },
  primaryBtnText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '700',
  },
});
