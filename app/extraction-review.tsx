import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';

import { ExtractionDebugOverlay } from '@/components/extraction/ExtractionDebugOverlay';
import { Screen } from '@/components/layout/Screen';
import { useColorScheme } from '@/components/useColorScheme';
import { palette, radii, spacing, typography, type ColorSchemeName } from '@/constants/theme';
import {
  candidatesToReviewRows,
  createManualRow,
  type ReviewEditableRow,
} from '@/src/features/extraction-review/reviewState';
import { INITIAL_REVIEW_STAGE, initialNextReviewAt } from '@/src/domain/reviewDefaults';
import type { ReadingSession } from '@/src/domain/readingSession';
import type { VocabularyItem } from '@/src/domain/vocabularyItem';
import { extractPageContent } from '@/src/services/extraction/extractPageContent';
import type { ExtractionDebugInfo } from '@/src/services/extraction/types';
import { rescheduleReviewNotifications } from '@/src/services/reviewNotificationScheduler';
import { enqueuePostCreateForItems } from '@/src/features/vocabulary/postCreateQueue';
import { clearCurrentReadingSession, loadCurrentReadingSessionIfId } from '@/src/storage/readingSessionRepository';
import { getUserSettings } from '@/src/storage/settingsRepository';
import { mergeVocabularyFromImport } from '@/src/storage/vocabularyRepository';
import { nanoid } from '@/src/lib/id';

type ThemeColors = (typeof palette)[ColorSchemeName];

function primaryPageImageUri(s: ReadingSession): string | undefined {
  return s.pages?.[0]?.imageUri ?? s.imageUri;
}

export default function ExtractionReviewScreen() {
  const router = useRouter();
  const rawSessionId = useLocalSearchParams<{ sessionId?: string | string[] }>().sessionId;
  const sessionId = Array.isArray(rawSessionId) ? rawSessionId[0] : rawSessionId;

  const scheme = useColorScheme() ?? 'light';
  const colors = palette[scheme];

  const [session, setSession] = useState<ReadingSession | null>(null);
  const [sessionLoading, setSessionLoading] = useState(true);
  const [extracting, setExtracting] = useState(false);
  const [extractError, setExtractError] = useState<string | null>(null);
  const [extractWarning, setExtractWarning] = useState<string | null>(null);
  const [manualMode, setManualMode] = useState(false);
  const [rawText, setRawText] = useState('');
  const [saving, setSaving] = useState(false);
  const [rows, setRows] = useState<ReviewEditableRow[]>([]);
  const [debugInfo, setDebugInfo] = useState<ExtractionDebugInfo | null>(null);
  const [showDebugOverlay, setShowDebugOverlay] = useState(false);
  const [previewLayout, setPreviewLayout] = useState({ w: 0, h: 0 });

  const runExtraction = useCallback(async (imageUri: string) => {
    setExtracting(true);
    setExtractError(null);
    setExtractWarning(null);
    setManualMode(false);
    setDebugInfo(null);
    setShowDebugOverlay(false);
    try {
      const outcome = await extractPageContent(imageUri);
      if (!outcome.ok) {
        setExtractError(outcome.message);
        setRawText(outcome.result.rawText);
        setRows([]);
        return;
      }
      setRawText(outcome.result.rawText);
      setRows(candidatesToReviewRows(outcome.result.candidateItems));
      setDebugInfo(outcome.debugInfo ?? null);
      if (outcome.warningMessage) {
        setExtractWarning(outcome.warningMessage);
      }
    } finally {
      setExtracting(false);
    }
  }, []);

  useEffect(() => {
    let alive = true;
    void (async () => {
      try {
        if (!sessionId) {
          if (alive) setSessionLoading(false);
          return;
        }
        const s = await loadCurrentReadingSessionIfId(sessionId);
        if (!alive) return;
        setSession(s);
        if (s) {
          const uri = primaryPageImageUri(s);
          if (uri) await runExtraction(uri);
        }
      } finally {
        if (alive) setSessionLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [sessionId, runExtraction]);

  const selectedCount = useMemo(() => rows.filter((r) => r.selected).length, [rows]);

  const updateRow = useCallback((id: string, patch: Partial<ReviewEditableRow>) => {
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  }, []);

  const removeRow = useCallback((id: string) => {
    setRows((prev) => prev.filter((r) => r.id !== id));
  }, []);

  const addCandidate = useCallback(() => {
    setRows((prev) => [...prev, createManualRow()]);
  }, []);

  const enterManualOnly = useCallback(() => {
    setExtractError(null);
    setExtractWarning(null);
    setManualMode(true);
    setDebugInfo(null);
    setShowDebugOverlay(false);
    setRows((prev) => (prev.length > 0 ? prev : [createManualRow()]));
  }, []);

  const retryExtraction = useCallback(() => {
    if (!session) return;
    const uri = primaryPageImageUri(session);
    if (uri) void runExtraction(uri);
  }, [session, runExtraction]);

  const canSave = useMemo(() => {
    if (saving || !session) return false;
    const chosen = rows.filter((r) => r.selected);
    if (chosen.length === 0) return false;
    return chosen.every((r) => r.text.trim().length > 0);
  }, [rows, saving, session]);

  const buildItemsToSave = useCallback(async (): Promise<VocabularyItem[]> => {
    if (!session) return [];
    const settings = await getUserSettings();
    const nowLabel = Date.now();
    const selected = rows.filter((r) => r.selected && r.text.trim().length > 0);
    return Promise.all(
      selected.map(async (r) => {
        const id = nanoid();
        const term = r.text.trim();
        const sentence = r.sentenceContext.trim();
        const translation = r.translation.trim();
        const pageUri = primaryPageImageUri(session);
        const images = [
          {
            id: nanoid(),
            uri: pageUri ?? '',
            rejected: false,
            source: 'import' as const,
          },
        ];
        const createdAt = new Date(nowLabel).toISOString();
        const isPhrase = r.type === 'phrase';
        const examples =
          sentence.length > 0
            ? [
                {
                  id: nanoid(),
                  sentence,
                  highlightedText: term,
                  createdAt: nowLabel,
                },
              ]
            : [];
        return {
          id,
          word: isPhrase ? '' : term,
          phrase: isPhrase ? term : '',
          sentence: examples[0]?.sentence ?? sentence,
          examples,
          translation,
          images,
          primaryImageIndex: 0,
          createdAt,
          nextReviewAt: initialNextReviewAt(Date.now()),
          reviewStage: INITIAL_REVIEW_STAGE,
          creationSource: 'import' as const,
          enrichmentStatus: 'pending' as const,
          imageStatus: settings.automaticImageGeneration ? ('pending' as const) : ('idle' as const),
          userEditedTranslation: translation.length > 0,
          userEditedSentence: sentence.length > 0,
        };
      })
    );
  }, [rows, session]);

  const saveAndNavigate = useCallback(
    async (to: 'vocabulary' | 'home') => {
      if (!canSave) return;
      const items = await buildItemsToSave();
      if (items.length === 0) return;
      setSaving(true);
      try {
        const { pipelineIds } = await mergeVocabularyFromImport(items);
        enqueuePostCreateForItems(pipelineIds);
        await rescheduleReviewNotifications();
        await clearCurrentReadingSession();
        if (to === 'vocabulary') {
          router.replace('/(tabs)/vocabulary');
        } else {
          router.replace('/');
        }
      } finally {
        setSaving(false);
      }
    },
    [buildItemsToSave, canSave, router]
  );

  return (
    <Screen scroll>
      <Text style={[typography.title, { color: colors.text }]}>Extraction review</Text>
      <Text style={[typography.body, { color: colors.textMuted, marginTop: spacing.xs }]}>
        Review or edit candidates from the page, then save. You can always add or fix entries manually.
      </Text>

      {sessionLoading || (session && extracting && !extractError && !manualMode) ? (
        <View style={styles.center}>
          <ActivityIndicator />
          <Text style={[typography.caption, { color: colors.textMuted }]}>
            {sessionLoading ? 'Loading session…' : 'Extracting text and candidates from the page…'}
          </Text>
        </View>
      ) : null}

      {!sessionLoading && !session ? (
        <View style={styles.center}>
          <Text style={[typography.body, { color: colors.textMuted }]}>
            Missing session. Go back and pick an image first.
          </Text>
          <Pressable onPress={() => router.back()} style={({ pressed }) => [{ marginTop: spacing.md, opacity: pressed ? 0.75 : 1 }]}>
            <Text style={[typography.subtitle, { color: colors.tint }]}>← Back</Text>
          </Pressable>
        </View>
      ) : null}

      {session && !sessionLoading && !extracting ? (
        <>
          {extractError ? (
            <View style={[styles.banner, { borderColor: colors.border, backgroundColor: colors.surface }]}>
              <Text style={[typography.body, { color: colors.text }]}>{extractError}</Text>
              <View style={styles.bannerActions}>
                <Pressable
                  onPress={retryExtraction}
                  style={({ pressed }) => [styles.bannerBtn, { backgroundColor: colors.tint, opacity: pressed ? 0.9 : 1 }]}>
                  <Text style={styles.bannerBtnText}>Retry</Text>
                </Pressable>
                <Pressable
                  onPress={enterManualOnly}
                  style={({ pressed }) => [
                    styles.bannerBtnOutline,
                    { borderColor: colors.tint, opacity: pressed ? 0.85 : 1 },
                  ]}>
                  <Text style={[typography.subtitle, { color: colors.tint }]}>Enter manually</Text>
                </Pressable>
                <Pressable
                  onPress={() => router.push('/(tabs)/settings')}
                  style={({ pressed }) => [{ opacity: pressed ? 0.75 : 1 }]}>
                  <Text style={[typography.caption, { color: colors.textMuted }]}>Open settings (API key)</Text>
                </Pressable>
              </View>
            </View>
          ) : null}

          {extractWarning ? (
            <View style={[styles.warnBanner, { borderColor: colors.border, backgroundColor: colors.surface }]}>
              <Text style={[typography.caption, { color: colors.textMuted }]}>{extractWarning}</Text>
            </View>
          ) : null}

          {debugInfo ? (
            <View style={[styles.debugToggleRow, { marginTop: spacing.sm }]}>
              <Text style={[typography.caption, { color: colors.text, flex: 1 }]}>Show OCR boxes & lines</Text>
              <Switch
                value={showDebugOverlay}
                onValueChange={setShowDebugOverlay}
                trackColor={{ false: colors.border, true: colors.tint }}
              />
            </View>
          ) : null}
          <View
            style={[styles.previewWrap, { borderColor: colors.border, backgroundColor: colors.surface }]}
            onLayout={(e) => {
              const { width, height } = e.nativeEvent.layout;
              setPreviewLayout({ w: width, h: height });
            }}>
            <Image
              source={{ uri: primaryPageImageUri(session) ?? '' }}
              style={styles.preview}
              resizeMode="contain"
            />
            {showDebugOverlay && debugInfo && previewLayout.w > 0 ? (
              <View style={StyleSheet.absoluteFill} pointerEvents="none">
                <ExtractionDebugOverlay
                  debug={debugInfo}
                  layoutW={previewLayout.w}
                  layoutH={previewLayout.h}
                />
              </View>
            ) : null}
          </View>

          <FieldLabel colors={colors} label="Page text (from extraction — edit if needed)" />
          <TextInput
            value={rawText}
            onChangeText={setRawText}
            placeholder="Transcribed page text appears here. You can paste or fix it."
            placeholderTextColor={colors.textMuted}
            multiline
            style={[styles.input, styles.inputMulti, styles.rawText, { color: colors.text, borderColor: colors.border }]}
          />

          <Text style={[typography.subtitle, { color: colors.text, marginTop: spacing.lg }]}>
            Candidates ({selectedCount} selected)
          </Text>

          {!extractError && rows.length === 0 ? (
            <Text style={[typography.caption, { color: colors.textMuted, marginTop: spacing.sm }]}>
              No automatic candidates. Use “Add candidate” below or paste text above and add terms yourself.
            </Text>
          ) : null}

          {rows.map((r) => (
            <View
              key={r.id}
              style={[styles.card, { borderColor: colors.border, backgroundColor: colors.surface }]}>
              <View style={styles.cardHeader}>
                <Text style={[typography.caption, { color: colors.textMuted }]}>Include</Text>
                <Switch
                  value={r.selected}
                  onValueChange={(v) => updateRow(r.id, { selected: v })}
                  trackColor={{ false: colors.border, true: colors.tint }}
                />
              </View>
              <View style={styles.typeRow}>
                <Text style={[typography.caption, { color: colors.textMuted }]}>Type</Text>
                <View style={styles.typeChips}>
                  <Pressable
                    onPress={() => updateRow(r.id, { type: 'word' })}
                    style={[
                      styles.chip,
                      r.type === 'word' && { backgroundColor: colors.tint },
                      { borderColor: colors.border },
                    ]}>
                    <Text style={[typography.caption, { color: r.type === 'word' ? '#fff' : colors.text }]}>Word</Text>
                  </Pressable>
                  <Pressable
                    onPress={() => updateRow(r.id, { type: 'phrase' })}
                    style={[
                      styles.chip,
                      r.type === 'phrase' && { backgroundColor: colors.tint },
                      { borderColor: colors.border },
                    ]}>
                    <Text style={[typography.caption, { color: r.type === 'phrase' ? '#fff' : colors.text }]}>Phrase</Text>
                  </Pressable>
                </View>
              </View>
              <View style={styles.underlineBlock}>
                <View style={styles.underlineMeta}>
                  {(r.userUnderlineOverride !== null ? r.userUnderlineOverride : Boolean(r.isLikelyUnderlined)) ? (
                    <View style={[styles.badge, { borderColor: colors.tint, backgroundColor: colors.surface }]}>
                      <Text style={[typography.caption, { color: colors.tint, fontWeight: '600' }]}>
                        Likely underlined
                      </Text>
                    </View>
                  ) : (
                    <Text style={[typography.caption, { color: colors.textMuted }]}>Not marked as underlined</Text>
                  )}
                  {typeof r.underlineConfidence === 'number' ? (
                    <Text style={[typography.caption, { color: colors.textMuted, marginTop: 2 }]}>
                      Signal {(r.underlineConfidence * 100).toFixed(0)}%
                      {r.sourceMethod ? ` · ${r.sourceMethod}` : ''}
                    </Text>
                  ) : null}
                </View>
                <View style={styles.overrideRow}>
                  <Text style={[typography.caption, { color: colors.textMuted }]}>Count as underlined</Text>
                  <Switch
                    value={
                      r.userUnderlineOverride !== null ? r.userUnderlineOverride : Boolean(r.isLikelyUnderlined)
                    }
                    onValueChange={(v) => updateRow(r.id, { userUnderlineOverride: v })}
                    trackColor={{ false: colors.border, true: colors.tint }}
                  />
                </View>
              </View>
              <FieldLabel colors={colors} label="Term" />
              <TextInput
                value={r.text}
                onChangeText={(t) => updateRow(r.id, { text: t })}
                placeholder="Word or phrase"
                placeholderTextColor={colors.textMuted}
                style={[styles.input, { color: colors.text, borderColor: colors.border }]}
              />
              <FieldLabel colors={colors} label="Sentence context" />
              <TextInput
                value={r.sentenceContext}
                onChangeText={(t) => updateRow(r.id, { sentenceContext: t })}
                placeholder="Sentence from the page"
                placeholderTextColor={colors.textMuted}
                multiline
                style={[styles.input, styles.inputMulti, { color: colors.text, borderColor: colors.border }]}
              />
              <FieldLabel colors={colors} label="Translation (optional)" />
              <TextInput
                value={r.translation}
                onChangeText={(t) => updateRow(r.id, { translation: t })}
                placeholder="Translation"
                placeholderTextColor={colors.textMuted}
                multiline
                style={[styles.input, styles.inputMulti, { color: colors.text, borderColor: colors.border }]}
              />
              <Pressable onPress={() => removeRow(r.id)} style={({ pressed }) => [{ marginTop: spacing.sm, opacity: pressed ? 0.75 : 1 }]}>
                <Text style={[typography.caption, { color: colors.textMuted }]}>Remove candidate</Text>
              </Pressable>
            </View>
          ))}

          <Pressable
            onPress={addCandidate}
            style={({ pressed }) => [
              styles.addBtn,
              { borderColor: colors.tint, opacity: pressed ? 0.85 : 1 },
            ]}>
            <Text style={[typography.subtitle, { color: colors.tint }]}>+ Add candidate</Text>
          </Pressable>

          <Text style={[typography.caption, { color: colors.textMuted, marginTop: spacing.md }]}>
            New cards get the default first review interval and review stage 0. Enrichment runs in the background after save.
          </Text>

          <Pressable
            disabled={!canSave}
            onPress={() => void saveAndNavigate('vocabulary')}
            style={({ pressed }) => [
              styles.primaryBtn,
              {
                backgroundColor: canSave ? colors.tint : colors.border,
                opacity: pressed && canSave ? 0.85 : 1,
              },
            ]}>
            {saving ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.primaryBtnText}>Save selected → Vocabulary</Text>
            )}
          </Pressable>

          <Pressable
            disabled={!canSave || saving}
            onPress={() => void saveAndNavigate('home')}
            style={({ pressed }) => [
              styles.secondaryBtn,
              { borderColor: colors.tint, opacity: pressed ? 0.8 : 1 },
            ]}>
            <Text style={[typography.subtitle, { color: colors.tint }]}>Save selected → Home</Text>
          </Pressable>

          <Pressable onPress={() => router.back()} style={({ pressed }) => [{ marginTop: spacing.md, opacity: pressed ? 0.75 : 1 }]}>
            <Text style={[typography.subtitle, { color: colors.textMuted }]}>← Back without saving</Text>
          </Pressable>
        </>
      ) : null}
    </Screen>
  );
}

function FieldLabel({ label, colors }: { label: string; colors: ThemeColors }) {
  return (
    <Text style={[typography.caption, { color: colors.textMuted, marginTop: spacing.sm, marginBottom: spacing.xs }]}>
      {label}
    </Text>
  );
}

const styles = StyleSheet.create({
  center: {
    marginTop: spacing.xl,
    alignItems: 'center',
    gap: spacing.sm,
  },
  banner: {
    marginTop: spacing.md,
    borderWidth: 1,
    borderRadius: radii.md,
    padding: spacing.md,
    gap: spacing.sm,
  },
  bannerActions: {
    gap: spacing.sm,
  },
  bannerBtn: {
    borderRadius: radii.md,
    paddingVertical: 12,
    alignItems: 'center',
  },
  bannerBtnText: {
    color: '#fff',
    fontWeight: '700',
  },
  bannerBtnOutline: {
    borderRadius: radii.md,
    paddingVertical: 12,
    alignItems: 'center',
    borderWidth: 2,
  },
  warnBanner: {
    marginTop: spacing.md,
    borderWidth: 1,
    borderRadius: radii.md,
    padding: spacing.md,
  },
  debugToggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  underlineBlock: {
    marginBottom: spacing.sm,
    gap: spacing.sm,
  },
  underlineMeta: {
    flex: 1,
  },
  badge: {
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderRadius: radii.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
  },
  overrideRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: spacing.xs,
  },
  previewWrap: {
    marginTop: spacing.md,
    borderWidth: 1,
    borderRadius: radii.md,
    overflow: 'hidden',
    position: 'relative',
  },
  preview: {
    width: '100%',
    height: 200,
  },
  rawText: {
    minHeight: 100,
  },
  card: {
    marginTop: spacing.md,
    borderWidth: 1,
    borderRadius: radii.md,
    padding: spacing.md,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.xs,
  },
  typeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.sm,
  },
  typeChips: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  chip: {
    borderWidth: 1,
    borderRadius: radii.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
  },
  input: {
    borderWidth: 1,
    borderRadius: radii.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: 10,
    fontSize: 16,
  },
  inputMulti: {
    minHeight: 72,
    textAlignVertical: 'top',
  },
  addBtn: {
    marginTop: spacing.md,
    borderRadius: radii.md,
    paddingVertical: 12,
    alignItems: 'center',
    borderWidth: 2,
    borderStyle: 'dashed',
  },
  primaryBtn: {
    marginTop: spacing.lg,
    borderRadius: radii.md,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '700',
  },
  secondaryBtn: {
    marginTop: spacing.sm,
    borderRadius: radii.md,
    paddingVertical: 14,
    alignItems: 'center',
    borderWidth: 2,
  },
});
