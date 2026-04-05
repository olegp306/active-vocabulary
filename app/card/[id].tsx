import { HeaderBackButton } from '@react-navigation/elements';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import type { ComponentProps } from 'react';
import { useCallback, useEffect, useLayoutEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { HighlightedSentence } from '@/components/HighlightedSentence';
import { Screen } from '@/components/layout/Screen';
import { VocabularyCardImages } from '@/components/VocabularyCardImages';
import { VocabularySpeechControls } from '@/components/VocabularySpeechControls';
import { useColorScheme } from '@/components/useColorScheme';
import { palette, radii, spacing, typography } from '@/constants/theme';
import { isPostCreatePipelineBusy } from '@/src/domain/vocabularyLifecycle';
import { getPrimarySentence } from '@/src/domain/vocabularyEntryHelpers';
import type { VocabularyItem } from '@/src/domain/vocabularyItem';
import { retryImageGenerationForItem, retryEnrichmentForItem } from '@/src/features/vocabulary/retryActions';
import { describeEnrichmentStatus, describeImageStatus } from '@/src/services/ai/updateVocabularyStatuses';
import { stopVocabularySpeech } from '@/src/services/vocabularySpeech';
import { getUserSettings } from '@/src/storage/settingsRepository';
import { getVocabularyById, upsertManyVocabulary } from '@/src/storage/vocabularyRepository';

export default function CardDetailScreen() {
  const router = useRouter();
  const navigation = useNavigation();
  const { id } = useLocalSearchParams<{ id: string }>();
  const scheme = useColorScheme() ?? 'light';
  const colors = palette[scheme];

  const goBack = useCallback(() => {
    if (navigation.canGoBack()) {
      navigation.goBack();
    } else {
      router.replace('/(tabs)/vocabulary');
    }
  }, [navigation, router]);

  useLayoutEffect(() => {
    navigation.setOptions({
      headerLeft: (props: ComponentProps<typeof HeaderBackButton>) => (
        <HeaderBackButton {...props} onPress={goBack} />
      ),
    });
  }, [navigation, goBack]);

  const cardId = Array.isArray(id) ? id[0] : id;

  const [item, setItem] = useState<VocabularyItem | null | undefined>(undefined);
  const [speechRate, setSpeechRate] = useState(1);
  const [retryBusy, setRetryBusy] = useState(false);

  const load = useCallback(async () => {
    if (!cardId) {
      setItem(null);
      return;
    }
    const [v, settings] = await Promise.all([getVocabularyById(cardId), getUserSettings()]);
    setItem(v);
    setSpeechRate(settings.speechRate);
  }, [cardId]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load])
  );

  const pipelinePending = item ? isPostCreatePipelineBusy(item) : false;

  useEffect(() => {
    if (!pipelinePending || !cardId) return;
    const t = setInterval(() => void load(), 2500);
    return () => clearInterval(t);
  }, [pipelinePending, cardId, load]);

  useEffect(() => {
    return () => {
      void stopVocabularySpeech();
    };
  }, []);

  const onRetryEnrichment = useCallback(async () => {
    if (!cardId) return;
    setRetryBusy(true);
    try {
      await retryEnrichmentForItem(cardId);
      await load();
    } finally {
      setRetryBusy(false);
    }
  }, [cardId, load]);

  const onRetryImages = useCallback(async () => {
    if (!cardId) return;
    setRetryBusy(true);
    try {
      await retryImageGenerationForItem(cardId);
      await load();
    } finally {
      setRetryBusy(false);
    }
  }, [cardId, load]);

  if (item === undefined) {
    return (
      <Screen scroll>
        <View style={styles.center}>
          <ActivityIndicator />
          <Text style={[typography.caption, { color: colors.textMuted, marginTop: spacing.sm }]}>Loading card…</Text>
        </View>
      </Screen>
    );
  }

  if (!item) {
    return (
      <Screen scroll>
        <Text style={[typography.title, { color: colors.text }]}>Card details</Text>
        <Text style={[typography.body, { color: colors.textMuted, marginTop: spacing.md }]}>
          No card found for this id. It may have been removed.
        </Text>
        <Pressable onPress={goBack} style={({ pressed }) => [{ marginTop: spacing.lg, opacity: pressed ? 0.75 : 1 }]}>
          <Text style={[typography.subtitle, { color: colors.tint }]}>← Back</Text>
        </Pressable>
      </Screen>
    );
  }

  const headword = item.phrase.trim().length > 0 ? item.phrase : item.word;
  const wordDisplay = headword.trim().length > 0 ? headword : '—';
  const highlightBg = scheme === 'light' ? '#dbeafe' : '#1e3a5f';
  const en = item.enrichment;

  const showImageRetry =
    item.imageStatus === 'failed' ||
    (item.imageStatus === 'idle' && item.images.filter((i) => i.source === 'generated' && !i.rejected).length === 0);

  return (
    <Screen scroll={false}>
      <View style={styles.screenColumn}>
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={[styles.scrollContent, { backgroundColor: colors.background }]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          nestedScrollEnabled>
          <Text style={[typography.title, { color: colors.text }]}>Card details</Text>

          <Text style={[typography.caption, { color: colors.textMuted, marginTop: spacing.sm }]}>
            {describeEnrichmentStatus(item.enrichmentStatus)}
            {item.enrichedAt ? ` · ${new Date(item.enrichedAt).toLocaleString()}` : ''}
          </Text>
          <Text style={[typography.caption, { color: colors.textMuted, marginTop: spacing.xs }]}>
            {describeImageStatus(item.imageStatus)}
            {item.imagesGeneratedAt ? ` · ${new Date(item.imagesGeneratedAt).toLocaleString()}` : ''}
          </Text>

          {item.enrichmentStatus === 'pending' ? (
            <View style={[styles.banner, { borderColor: colors.border, backgroundColor: colors.surface }]}>
              <ActivityIndicator color={colors.tint} />
              <Text style={[typography.caption, { color: colors.textMuted, marginLeft: spacing.sm, flex: 1 }]}>
                Enriching with AI…
              </Text>
            </View>
          ) : null}

          {item.imageStatus === 'pending' ? (
            <View style={[styles.banner, { borderColor: colors.border, backgroundColor: colors.surface, marginTop: spacing.sm }]}>
              <ActivityIndicator color={colors.tint} />
              <Text style={[typography.caption, { color: colors.textMuted, marginLeft: spacing.sm, flex: 1 }]}>
                Generating images…
              </Text>
            </View>
          ) : null}

          {item.enrichmentStatus === 'failed' ? (
            <View style={{ marginTop: spacing.sm }}>
              <Text style={[typography.caption, { color: colors.textMuted }]}>
                Enrichment failed: {item.enrichmentError ?? 'Unknown error'}. Your original text is kept.
              </Text>
              <Pressable
                disabled={retryBusy}
                onPress={() => void onRetryEnrichment()}
                style={({ pressed }) => [{ marginTop: spacing.sm, opacity: pressed ? 0.8 : 1 }]}>
                <Text style={[typography.subtitle, { color: colors.tint }]}>Retry enrichment</Text>
              </Pressable>
            </View>
          ) : null}

          {item.enrichmentStatus === 'partial' ? (
            <Text style={[typography.caption, { color: colors.textMuted, marginTop: spacing.sm }]}>
              Enrichment is partial — some fields may be missing. You can edit content later when editing is added.
            </Text>
          ) : null}

          <View style={[styles.card, { borderColor: colors.border, backgroundColor: colors.surface }]}>
            <VocabularyCardImages
              item={item}
              colors={colors}
              onItemUpdated={async (next) => {
                await upsertManyVocabulary([next]);
                setItem(next);
              }}
              onRetryImages={showImageRetry ? () => void onRetryImages() : undefined}
            />

            <Text style={[typography.title, { color: colors.text, marginTop: spacing.md }]}>{wordDisplay}</Text>

            {en ? (
              <View style={styles.enrichBlock}>
                {en.transcription.trim().length > 0 ? (
                  <Text style={[typography.caption, { color: colors.textMuted }]}>
                    /{en.transcription}/ · {en.partOfSpeech}
                  </Text>
                ) : (
                  <Text style={[typography.caption, { color: colors.textMuted }]}>{en.partOfSpeech}</Text>
                )}
                {en.shortMeaning.trim().length > 0 ? (
                  <Text style={[typography.body, { color: colors.text, marginTop: spacing.xs }]}>{en.shortMeaning}</Text>
                ) : null}
                {en.usageNote && en.usageNote.trim().length > 0 ? (
                  <Text style={[typography.caption, { color: colors.textMuted, marginTop: spacing.sm }]}>{en.usageNote}</Text>
                ) : null}
              </View>
            ) : null}

            <VocabularySpeechControls
              word={item.word}
              phrase={item.phrase}
              sentence={getPrimarySentence(item)}
              speechRate={speechRate}
              colors={colors}
            />

            <Text style={[typography.caption, { color: colors.textMuted, marginTop: spacing.md }]}>Translation</Text>
            <Text style={[typography.body, { color: colors.text }]}>
              {item.translation.trim().length > 0 ? item.translation : '—'}
            </Text>

            <Text style={[typography.caption, { color: colors.textMuted, marginTop: spacing.md }]}>Examples</Text>
            {item.examples.length > 0 ? (
              item.examples.map((ex) => (
                <View key={ex.id} style={{ marginTop: spacing.sm }}>
                  <HighlightedSentence
                    sentence={ex.sentence}
                    highlight={ex.highlightedText}
                    textColor={colors.text}
                    highlightBackgroundColor={highlightBg}
                  />
                </View>
              ))
            ) : (
              <HighlightedSentence
                sentence={item.sentence}
                highlight={item.phrase.trim() || item.word}
                textColor={colors.text}
                highlightBackgroundColor={highlightBg}
              />
            )}

            {(item.bookTitle || item.pageNumber != null) && (
              <Text style={[typography.caption, { color: colors.textMuted, marginTop: spacing.md }]}>
                {item.bookTitle ? item.bookTitle : ''}
                {item.bookTitle && item.pageNumber != null ? ' · ' : ''}
                {item.pageNumber != null ? `p. ${item.pageNumber}` : ''}
              </Text>
            )}
          </View>
        </ScrollView>

        <View style={[styles.footerNav, { borderTopColor: colors.border }]}>
          <Pressable
            accessibilityRole="button"
            onPress={goBack}
            hitSlop={12}
            style={({ pressed }) => [styles.footerBackBtn, { opacity: pressed ? 0.75 : 1 }]}>
            <Text style={[typography.caption, { color: colors.tint }]}>← Back</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push('/(tabs)/vocabulary')}
            hitSlop={12}
            style={({ pressed }) => [{ opacity: pressed ? 0.75 : 1 }]}>
            <Text style={[typography.caption, { color: colors.tint }]}>Vocabulary (tabs)</Text>
          </Pressable>
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  screenColumn: {
    flex: 1,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    paddingBottom: spacing.lg,
  },
  center: {
    marginTop: spacing.xl,
    alignItems: 'center',
  },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: spacing.md,
    padding: spacing.md,
    borderWidth: 1,
    borderRadius: radii.md,
  },
  card: {
    marginTop: spacing.md,
    borderWidth: 1,
    borderRadius: radii.md,
    padding: spacing.md,
  },
  enrichBlock: {
    marginTop: spacing.sm,
  },
  footerNav: {
    flexShrink: 0,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  footerBackBtn: {
    paddingVertical: spacing.sm,
    paddingRight: spacing.sm,
  },
});
