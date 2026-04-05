import { useFocusEffect } from '@react-navigation/native';
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { HighlightedSentence } from '@/components/HighlightedSentence';
import { Screen } from '@/components/layout/Screen';
import { VocabularyCardImages } from '@/components/VocabularyCardImages';
import { VocabularySpeechControls } from '@/components/VocabularySpeechControls';
import { useColorScheme } from '@/components/useColorScheme';
import { palette, radii, spacing, typography, type ColorSchemeName } from '@/constants/theme';
import type { ReviewOutcome } from '@/src/domain/reviewHistory';
import { getPrimaryHighlightedText, getPrimarySentence } from '@/src/domain/vocabularyEntryHelpers';
import type { VocabularyItem } from '@/src/domain/vocabularyItem';
import { computeNextReviewState } from '@/src/review/reviewScheduling';
import { rescheduleReviewNotifications } from '@/src/services/reviewNotificationScheduler';
import { stopVocabularySpeech } from '@/src/services/vocabularySpeech';
import { appendReviewHistoryEntry } from '@/src/storage/reviewHistoryRepository';
import { getUserSettings } from '@/src/storage/settingsRepository';
import { getDueForReview, upsertManyVocabulary } from '@/src/storage/vocabularyRepository';
import { nanoid } from '@/src/lib/id';

type ThemeColors = (typeof palette)[ColorSchemeName];

export default function ReviewSessionScreen() {
  const router = useRouter();
  const scheme = useColorScheme() ?? 'light';
  const colors = palette[scheme];

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [queue, setQueue] = useState<VocabularyItem[]>([]);
  const [index, setIndex] = useState(0);
  const [speechRate, setSpeechRate] = useState(1);

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      setLoading(true);
      void (async () => {
        try {
          const [due, settings] = await Promise.all([getDueForReview(), getUserSettings()]);
          if (!cancelled) {
            setQueue(due);
            setIndex(0);
            setSpeechRate(settings.speechRate);
          }
        } finally {
          if (!cancelled) setLoading(false);
        }
      })();
      return () => {
        cancelled = true;
      };
    }, [])
  );

  useEffect(() => {
    return () => {
      void stopVocabularySpeech();
    };
  }, []);

  useEffect(() => {
    void stopVocabularySpeech();
  }, [index]);

  const current = queue[index];
  const total = queue.length;
  const done = total > 0 && index >= total;
  const progressLabel = total > 0 ? `Card ${Math.min(index + 1, total)} of ${total}` : '';

  const handleOutcome = async (outcome: ReviewOutcome) => {
    if (!current || busy) return;
    setBusy(true);
    try {
      const settings = await getUserSettings();
      const nowMs = Date.now();
      const { reviewStage, nextReviewAtIso } = computeNextReviewState(
        settings.reviewIntervalsMs,
        nowMs,
        current.reviewStage,
        outcome
      );

      const updated: VocabularyItem = {
        ...current,
        reviewStage,
        nextReviewAt: nextReviewAtIso,
      };

      await upsertManyVocabulary([updated]);
      await appendReviewHistoryEntry({
        id: nanoid(),
        vocabularyItemId: current.id,
        reviewedAt: new Date().toISOString(),
        outcome,
        reviewStageBefore: current.reviewStage,
        reviewStageAfter: reviewStage,
        nextReviewAtBefore: current.nextReviewAt,
        nextReviewAtAfter: nextReviewAtIso,
      });

      await rescheduleReviewNotifications();

      setIndex((i) => i + 1);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen scroll>
      <Text style={[typography.title, { color: colors.text }]}>Review session</Text>
      <Text style={[typography.body, { color: colors.textMuted, marginTop: spacing.xs }]}>
        Answer each card, then move on automatically. Intervals come from Settings (defaults until you edit them).
      </Text>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator />
          <Text style={[typography.caption, { color: colors.textMuted, marginTop: spacing.sm }]}>
            Loading due cards…
          </Text>
        </View>
      ) : total === 0 ? (
        <View style={[styles.empty, { borderColor: colors.border, backgroundColor: colors.surface }]}>
          <Text style={[typography.subtitle, { color: colors.text }]}>Nothing due right now</Text>
          <Text style={[typography.body, { color: colors.textMuted, marginTop: spacing.sm }]}>
            When a card’s next review time is reached, it will appear here.
          </Text>
        </View>
      ) : done ? (
        <View style={[styles.empty, { borderColor: colors.border, backgroundColor: colors.surface }]}>
          <Text style={[typography.subtitle, { color: colors.text }]}>Session complete</Text>
          <Text style={[typography.body, { color: colors.textMuted, marginTop: spacing.sm }]}>
            You reviewed {total} {total === 1 ? 'card' : 'cards'}.
          </Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => router.back()}
            style={({ pressed }) => [{ marginTop: spacing.lg, opacity: pressed ? 0.75 : 1 }]}>
            <Text style={[typography.subtitle, { color: colors.tint }]}>← Back</Text>
          </Pressable>
        </View>
      ) : (
        <>
          <Text style={[typography.caption, { color: colors.textMuted, marginTop: spacing.md }]}>{progressLabel}</Text>

          <View style={[styles.card, { borderColor: colors.border, backgroundColor: colors.surface }]}>
            <VocabularyCardImages
              item={current}
              colors={colors}
              disabled={busy}
              onItemUpdated={async (next) => {
                await upsertManyVocabulary([next]);
                setQueue((prev) => prev.map((it) => (it.id === next.id ? next : it)));
              }}
            />

            <Text style={[typography.title, { color: colors.text, marginTop: spacing.md }]}>
              {current.phrase.trim().length > 0 ? current.phrase : current.word}
            </Text>

            <VocabularySpeechControls
              word={current.word}
              phrase={current.phrase}
              sentence={getPrimarySentence(current)}
              speechRate={speechRate}
              colors={colors}
              disabled={busy}
            />

            <Text style={[typography.caption, { color: colors.textMuted, marginTop: spacing.md }]}>Translation</Text>
            <Text style={[typography.body, { color: colors.text }]}>{current.translation}</Text>

            <Text style={[typography.caption, { color: colors.textMuted, marginTop: spacing.md }]}>Example</Text>
            <HighlightedSentence
              sentence={getPrimarySentence(current)}
              highlight={getPrimaryHighlightedText(current)}
              textColor={colors.text}
              highlightBackgroundColor={scheme === 'light' ? '#dbeafe' : '#1e3a5f'}
            />
          </View>

          <View style={styles.actions}>
            <OutcomeButton
              label="Know"
              disabled={busy}
              onPress={() => void handleOutcome('know')}
              colors={colors}
              variant="positive"
            />
            <OutcomeButton
              label="Hard"
              disabled={busy}
              onPress={() => void handleOutcome('hard')}
              colors={colors}
              variant="neutral"
            />
            <OutcomeButton
              label="Don’t know"
              disabled={busy}
              onPress={() => void handleOutcome('dont_know')}
              colors={colors}
              variant="negative"
            />
          </View>

          {busy ? (
            <View style={styles.center}>
              <ActivityIndicator />
            </View>
          ) : null}

          <Pressable
            accessibilityRole="button"
            onPress={() => router.back()}
            style={({ pressed }) => [{ marginTop: spacing.lg, opacity: pressed ? 0.75 : 1 }]}>
            <Text style={[typography.caption, { color: colors.tint }]}>← Leave session</Text>
          </Pressable>
        </>
      )}
    </Screen>
  );
}

function OutcomeButton({
  label,
  onPress,
  disabled,
  colors,
  variant,
}: {
  label: string;
  onPress: () => void;
  disabled: boolean;
  colors: ThemeColors;
  variant: 'positive' | 'neutral' | 'negative';
}) {
  const bg =
    variant === 'positive'
      ? '#15803d'
      : variant === 'negative'
        ? '#b91c1c'
        : colors.tint;
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.outcomeBtn,
        {
          backgroundColor: bg,
          opacity: disabled ? 0.45 : pressed ? 0.88 : 1,
        },
      ]}>
      <Text style={styles.outcomeBtnText}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  center: {
    marginTop: spacing.lg,
    alignItems: 'center',
  },
  empty: {
    marginTop: spacing.lg,
    borderWidth: 1,
    borderRadius: radii.md,
    padding: spacing.lg,
  },
  card: {
    marginTop: spacing.md,
    borderWidth: 1,
    borderRadius: radii.md,
    padding: spacing.md,
  },
  actions: {
    marginTop: spacing.lg,
    gap: spacing.sm,
  },
  outcomeBtn: {
    borderRadius: radii.md,
    paddingVertical: 14,
    alignItems: 'center',
  },
  outcomeBtnText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '700',
  },
});
