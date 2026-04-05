import FontAwesome from '@expo/vector-icons/FontAwesome';
import { useFocusEffect } from '@react-navigation/native';
import { useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { HighlightedSentence } from '@/components/HighlightedSentence';
import { Screen } from '@/components/layout/Screen';
import { useColorScheme } from '@/components/useColorScheme';
import { palette, radii, spacing, typography } from '@/constants/theme';
import { getPrimaryHighlightedText, getPrimarySentence } from '@/src/domain/vocabularyEntryHelpers';
import type { VocabularyItem } from '@/src/domain/vocabularyItem';
import { describeEnrichmentStatus, describeImageStatus } from '@/src/services/ai/updateVocabularyStatuses';
import { deleteVocabularyById, getAllVocabulary } from '@/src/storage/vocabularyRepository';

export default function VocabularyScreen() {
  const router = useRouter();
  const scheme = useColorScheme() ?? 'light';
  const colors = palette[scheme];

  const [items, setItems] = useState<VocabularyItem[]>([]);
  const [loading, setLoading] = useState(true);

  const onDeleteItem = useCallback(
    (id: string) => {
      void (async () => {
        await deleteVocabularyById(id);
        setItems((prev) => prev.filter((i) => i.id !== id));
      })();
    },
    []
  );

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      setLoading(true);
      void getAllVocabulary().then((list) => {
        if (!cancelled) {
          setItems(list);
          setLoading(false);
        }
      });
      return () => {
        cancelled = true;
      };
    }, [])
  );

  return (
    <Screen scroll>
      <Text style={[typography.title, { color: colors.text }]}>Vocabulary</Text>
      <Text style={[typography.body, { color: colors.textMuted, marginTop: spacing.xs }]}>
        Words and phrases you have saved. Tap a row for card details.
      </Text>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator />
        </View>
      ) : items.length === 0 ? (
        <Text style={[typography.body, { color: colors.textMuted, marginTop: spacing.lg }]}>
          Nothing here yet. Import a page and save candidates from Extraction review.
        </Text>
      ) : (
        items.map((item) => {
          const title = item.phrase.trim().length > 0 ? item.phrase : item.word;
          const hlBg = scheme === 'light' ? '#dbeafe' : '#1e3a5f';
          return (
            <View
              key={item.id}
              style={[
                styles.row,
                {
                  borderColor: colors.border,
                  backgroundColor: colors.surface,
                },
              ]}>
              <Pressable
                accessibilityRole="button"
                onPress={() => router.push(`/card/${item.id}`)}
                style={({ pressed }) => [styles.rowMain, { opacity: pressed ? 0.85 : 1 }]}>
                <Text style={[typography.subtitle, { color: colors.text }]} numberOfLines={2}>
                  {title || '—'}
                </Text>
                <View style={{ marginTop: spacing.xs }}>
                  <HighlightedSentence
                    sentence={getPrimarySentence(item)}
                    highlight={getPrimaryHighlightedText(item)}
                    textColor={colors.textMuted}
                    highlightBackgroundColor={hlBg}
                    textStyle={typography.caption}
                  />
                </View>
                <Text style={[typography.caption, { color: colors.textMuted, marginTop: spacing.xs }]} numberOfLines={1}>
                  {describeEnrichmentStatus(item.enrichmentStatus)} · {describeImageStatus(item.imageStatus)}
                </Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Remove vocabulary item"
                hitSlop={12}
                onPress={() => onDeleteItem(item.id)}
                style={({ pressed }) => [styles.deleteBtn, { opacity: pressed ? 0.6 : 1 }]}>
                <FontAwesome name="times" size={18} color={colors.textMuted} />
              </Pressable>
            </View>
          );
        })
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  center: {
    marginTop: spacing.xl,
    alignItems: 'center',
  },
  row: {
    marginTop: spacing.md,
    borderWidth: 1,
    borderRadius: radii.md,
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  rowMain: {
    flex: 1,
    padding: spacing.md,
    paddingRight: spacing.xs,
  },
  deleteBtn: {
    padding: spacing.md,
    paddingLeft: spacing.xs,
  },
});
