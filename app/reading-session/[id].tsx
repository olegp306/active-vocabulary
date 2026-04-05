import { useHeaderHeight } from '@react-navigation/elements';
import { useFocusEffect } from '@react-navigation/native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type Text as RNText,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Screen } from '@/components/layout/Screen';
import { useColorScheme } from '@/components/useColorScheme';
import { SelectableToken, type TokenPressPayload } from '@/src/features/reading-session/components/SelectableToken';
import { TranslationTooltip, type ReadingTooltipAnchor } from '@/src/features/reading-session/components/TranslationTooltip';
import type { ReadingTooltipMode, SelectionHighlightStyle } from '@/src/domain/userSettings';
import { anchorRectFromTap, type AnchorRect } from '@/src/features/reading-session/utils/computeTooltipPosition';
import {
  measureClassicWordAnchor,
  measureGroupedPhraseAnchor,
} from '@/src/features/reading-session/utils/readingTooltipAnchors';
import { useTokenSelection } from '@/src/features/reading-session/hooks/useTokenSelection';
import { READING_PAPER } from '@/src/features/reading-session/constants/readingPaper';
import { palette, radii, spacing, typography, type ColorSchemeName } from '@/constants/theme';
import type { ReadingPage, ReadingSession } from '@/src/domain/readingSession';
import { rescheduleReviewNotifications } from '@/src/services/reviewNotificationScheduler';
import { recognizePageText } from '@/src/services/reading/recognizePageText';
import { translateReadingSelections } from '@/src/services/reading/translateReadingSelection';
import { buildSelectionCandidates } from '@/src/services/selection/buildSelectionCandidates';
import {
  groupAdjacentSelectedWords,
  phraseTranslationForToken,
} from '@/src/services/selection/groupSelectedTokens';
import { tokenizeRecognizedText, type ReadingTextToken } from '@/src/services/selection/tokenizeRecognizedText';
import { vocabularyItemsFromSelectionCandidates } from '@/src/services/selection/vocabularyFromSelection';
import { enqueuePostCreateForItems } from '@/src/features/vocabulary/postCreateQueue';
import {
  clearCurrentReadingSession,
  loadCurrentReadingSessionIfId,
  saveCurrentReadingSession,
} from '@/src/storage/readingSessionRepository';
import { getUserSettings } from '@/src/storage/settingsRepository';
import { mergeVocabularyFromImport } from '@/src/storage/vocabularyRepository';

type ThemeColors = (typeof palette)[ColorSchemeName];

export default function ReadingSessionScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const headerHeight = useHeaderHeight();
  const rawId = useLocalSearchParams<{ id?: string | string[] }>().id;
  const sessionId = Array.isArray(rawId) ? rawId[0] : rawId;

  const scheme = useColorScheme() ?? 'light';
  const colors = palette[scheme];
  const schemeName: 'light' | 'dark' = scheme === 'dark' ? 'dark' : 'light';

  const [session, setSession] = useState<ReadingSession | null>(null);
  const [loading, setLoading] = useState(true);
  const [ocrBusy, setOcrBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [wordTranslationMap, setWordTranslationMap] = useState<Record<string, string>>({});
  const [translateLoading, setTranslateLoading] = useState(false);
  const [translateError, setTranslateError] = useState<string | null>(null);
  const translateRunIdRef = useRef(0);
  const [highlightStyle, setHighlightStyle] = useState<SelectionHighlightStyle>('clean_block');
  const [tooltipVisibleMs, setTooltipVisibleMs] = useState(5000);
  const readingTooltipModeRef = useRef<ReadingTooltipMode>('classic_word');
  const { width: screenW } = useWindowDimensions();

  const [tooltip, setTooltip] = useState<{
    visible: boolean;
    text: string;
    anchor: ReadingTooltipAnchor;
  }>({
    visible: false,
    text: '',
    anchor: { kind: 'tap', pageX: 0, pageY: 0 },
  });
  const lastTappedTokenIdRef = useRef<string | null>(null);
  const tokensByPageRef = useRef<Map<string, ReadingTextToken[]>>(new Map());
  const tokenTextRefs = useRef<Map<string, RNText>>(new Map());
  const tokenLayoutCache = useRef<Record<string, AnchorRect>>({});
  const tooltipHideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearTooltipHideTimer = useCallback(() => {
    if (tooltipHideTimerRef.current) {
      clearTimeout(tooltipHideTimerRef.current);
      tooltipHideTimerRef.current = null;
    }
  }, []);

  const scheduleTooltipHide = useCallback(() => {
    clearTooltipHideTimer();
    tooltipHideTimerRef.current = setTimeout(() => {
      setTooltip((t) => ({ ...t, visible: false }));
      lastTappedTokenIdRef.current = null;
      tooltipHideTimerRef.current = null;
    }, tooltipVisibleMs);
  }, [tooltipVisibleMs, clearTooltipHideTimer]);

  useEffect(() => () => clearTooltipHideTimer(), [clearTooltipHideTimer]);

  useFocusEffect(
    useCallback(() => {
      void getUserSettings().then((s) => {
        setHighlightStyle(s.selectionHighlightStyle);
        setTooltipVisibleMs(s.readingTooltipVisibleMs);
        readingTooltipModeRef.current = s.readingTooltipMode;
      });
    }, []),
  );

  useEffect(() => {
    let alive = true;
    void (async () => {
      if (!sessionId) {
        setLoading(false);
        return;
      }
      const s = await loadCurrentReadingSessionIfId(sessionId);
      if (!alive) return;
      setSession(s);
      setLoading(false);

      if (!s) return;
      let current = s;
      const pending = current.pages.filter((p) => p.extractionStatus === 'pending');
      if (pending.length === 0) return;

      setOcrBusy(true);
      try {
        for (const page of pending) {
          if (!alive) return;
          const result = await recognizePageText(page.imageUri);
          if (!alive) return;
          current = {
            ...current,
            pages: current.pages.map((p) =>
              p.id === page.id
                ? result.ok
                  ? { ...p, recognizedText: result.rawText, extractionStatus: 'success' as const }
                  : {
                      ...p,
                      extractionStatus: 'failed' as const,
                      extractionError: result.message,
                    }
                : p,
            ),
          };
          await saveCurrentReadingSession(current);
          setSession({ ...current });
        }
      } finally {
        if (alive) setOcrBusy(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [sessionId]);

  const tokensByPage = useMemo(() => {
    const m = new Map<string, ReadingTextToken[]>();
    if (!session) return m;
    for (const p of session.pages) {
      m.set(p.id, tokenizeRecognizedText(p.id, p.recognizedText));
    }
    return m;
  }, [session]);

  useLayoutEffect(() => {
    tokensByPageRef.current = tokensByPage;
  }, [tokensByPage]);

  useEffect(() => {
    tokenTextRefs.current.clear();
    tokenLayoutCache.current = {};
  }, [sessionId]);

  const registerTextRef = useCallback((id: string, node: RNText | null) => {
    if (node) tokenTextRefs.current.set(id, node);
    else tokenTextRefs.current.delete(id);
  }, []);

  const onTokenLayoutInWindow = useCallback((id: string, rect: AnchorRect) => {
    tokenLayoutCache.current[id] = rect;
  }, []);

  useEffect(() => {
    lastTappedTokenIdRef.current = null;
    clearTooltipHideTimer();
    setTooltip({ visible: false, text: '', anchor: { kind: 'tap', pageX: 0, pageY: 0 } });
  }, [sessionId, clearTooltipHideTimer]);

  const selectedSet = useMemo(() => new Set(session?.selectedTokenIds ?? []), [session?.selectedTokenIds]);

  const selectedCount = selectedSet.size;

  const pageMeta = useMemo(() => {
    const m = new Map<string, { imageUri: string; pageIndex: number; recognizedText: string }>();
    if (!session) return m;
    for (const p of session.pages) {
      m.set(p.id, { imageUri: p.imageUri, pageIndex: p.pageIndex, recognizedText: p.recognizedText });
    }
    return m;
  }, [session]);

  const adjacentGroups = useMemo(() => {
    if (!session || selectedCount === 0) return [];
    return groupAdjacentSelectedWords(tokensByPage, selectedSet);
  }, [session, selectedCount, tokensByPage, selectedSet]);

  const selectionCandidates = useMemo(
    () => (adjacentGroups.length === 0 ? [] : buildSelectionCandidates(adjacentGroups, pageMeta)),
    [adjacentGroups, pageMeta],
  );

  const selectionKey = useMemo(
    () => selectionCandidates.map((c) => c.text).join('\u001f'),
    [selectionCandidates],
  );

  const selectionPreview = useMemo(
    () => selectionCandidates.map((c) => c.text).join(' · '),
    [selectionCandidates],
  );

  useLayoutEffect(() => {
    const id = ++translateRunIdRef.current;
    if (selectedCount === 0) {
      setWordTranslationMap({});
      setTranslateError(null);
      setTranslateLoading(false);
      lastTappedTokenIdRef.current = null;
      clearTooltipHideTimer();
      setTooltip({ visible: false, text: '', anchor: { kind: 'tap', pageX: 0, pageY: 0 } });
      return;
    }

    setWordTranslationMap({});
    setTranslateLoading(true);
    setTranslateError(null);

    const timer = setTimeout(() => {
      void (async () => {
        if (id !== translateRunIdRef.current) return;
        const texts = selectionCandidates.map((c) => c.text);
        if (texts.length === 0) {
          setTranslateLoading(false);
          return;
        }
        const result = await translateReadingSelections(texts);
        if (id !== translateRunIdRef.current) return;
        setTranslateLoading(false);
        if (!result.ok) {
          setTranslateError(result.message);
          setWordTranslationMap({});
          return;
        }
        const next: Record<string, string> = {};
        adjacentGroups.forEach((g, i) => {
          const tr = result.translations[i] ?? '';
          for (const w of g.words) {
            next[w.id] = tr;
          }
        });
        setWordTranslationMap(next);
        setTranslateError(null);
      })();
    }, 380);

    return () => clearTimeout(timer);
  }, [selectedCount, selectionKey, selectionCandidates, adjacentGroups, clearTooltipHideTimer]);

  const onSelect = useCallback((tokenId: string) => {
    setSession((prev) => {
      if (!prev) return prev;
      const next = new Set(prev.selectedTokenIds);
      next.add(tokenId);
      const updated: ReadingSession = { ...prev, selectedTokenIds: [...next] };
      void saveCurrentReadingSession(updated);
      return updated;
    });
  }, []);

  const onDeselect = useCallback(
    (tokenId: string) => {
      clearTooltipHideTimer();
      setTooltip((t) => ({ ...t, visible: false }));
      lastTappedTokenIdRef.current = null;
      setSession((prev) => {
        if (!prev) return prev;
        const next = new Set(prev.selectedTokenIds);
        next.delete(tokenId);
        const updated: ReadingSession = { ...prev, selectedTokenIds: [...next] };
        void saveCurrentReadingSession(updated);
        return updated;
      });
    },
    [clearTooltipHideTimer],
  );

  const onTapSelectWord = useCallback(
    (payload: TokenPressPayload, selectedAfterTap: Set<string>) => {
      lastTappedTokenIdRef.current = payload.tokenId;
      clearTooltipHideTimer();

      const mode = readingTooltipModeRef.current;
      const fallbackRect = (): AnchorRect =>
        anchorRectFromTap(payload.pageX, payload.pageY, payload.text, 26, screenW);

      if (mode === 'anchored_tap') {
        setTooltip({
          visible: true,
          text: 'Translating…',
          anchor: { kind: 'tap', pageX: payload.pageX, pageY: payload.pageY },
        });
        return;
      }

      if (mode === 'classic_word') {
        measureClassicWordAnchor(payload.tokenId, tokenTextRefs.current, (rect) => {
          setTooltip({
            visible: true,
            text: 'Translating…',
            anchor: rect ? { kind: 'rect', rect } : { kind: 'rect', rect: fallbackRect() },
          });
        });
        return;
      }

      const groups = groupAdjacentSelectedWords(tokensByPageRef.current, selectedAfterTap);
      const group = groups.find((g) => g.words.some((w) => w.id === payload.tokenId));
      if (!group) {
        setTooltip({
          visible: true,
          text: 'Translating…',
          anchor: { kind: 'tap', pageX: payload.pageX, pageY: payload.pageY },
        });
        return;
      }
      const ids = group.words.map((w) => w.id);
      measureGroupedPhraseAnchor(
        ids,
        tokensByPageRef.current,
        tokenTextRefs.current,
        tokenLayoutCache.current,
        (rect) => {
          setTooltip({
            visible: true,
            text: 'Translating…',
            anchor: rect ? { kind: 'rect', rect } : { kind: 'rect', rect: fallbackRect() },
          });
        },
      );
    },
    [clearTooltipHideTimer, screenW],
  );

  useEffect(() => {
    if (!tooltip.visible || !lastTappedTokenIdRef.current) return;
    const tid = lastTappedTokenIdRef.current;
    if (translateLoading) {
      clearTooltipHideTimer();
      setTooltip((t) =>
        t.text === 'Translating…' ? t : { ...t, text: 'Translating…' },
      );
      return;
    }
    const phrase = phraseTranslationForToken(adjacentGroups, wordTranslationMap, tid);
    let text = phrase.trim();
    if (translateError) {
      text = translateError.length > 100 ? `${translateError.slice(0, 100)}…` : translateError;
    } else if (!text || text === 'No translation yet') {
      text = 'No translation yet';
    }
    setTooltip((t) => ({ ...t, text }));
    scheduleTooltipHide();
  }, [
    tooltip.visible,
    translateLoading,
    wordTranslationMap,
    translateError,
    adjacentGroups,
    scheduleTooltipHide,
    clearTooltipHideTimer,
  ]);

  const { onTokenPress } = useTokenSelection({
    selectedSet,
    onSelect,
    onDeselect,
    onTapSelectWord,
  });

  const createCards = useCallback(async () => {
    if (!session || selectedCount === 0) return;
    const candidates = selectionCandidates;
    if (candidates.length === 0) return;

    const settings = await getUserSettings();
    const now = Date.now();
    const items = vocabularyItemsFromSelectionCandidates(candidates, settings, now);

    setSaving(true);
    try {
      const { pipelineIds } = await mergeVocabularyFromImport(items);
      enqueuePostCreateForItems(pipelineIds);
      await rescheduleReviewNotifications();
      await clearCurrentReadingSession();
      router.replace('/(tabs)/vocabulary');
    } finally {
      setSaving(false);
    }
  }, [session, selectedCount, selectionCandidates, router]);

  if (!sessionId) {
    return (
      <Screen>
        <Text style={{ color: colors.textMuted }}>Missing session.</Text>
      </Screen>
    );
  }

  if (loading || !session) {
    return (
      <Screen>
        <ActivityIndicator />
        <Text style={[typography.caption, { color: colors.textMuted, marginTop: spacing.sm }]}>Loading…</Text>
      </Screen>
    );
  }

  const tooltipSafeTop = insets.top + headerHeight;

  return (
    <View style={styles.root}>
      <Screen scroll={false}>
        <ScrollView
          contentContainerStyle={[styles.scrollContent, { paddingBottom: 100 + insets.bottom }]}
          keyboardShouldPersistTaps="handled"
        >
          <Text style={[typography.title, { color: colors.text }]}>Reading</Text>
          <Text style={[typography.body, { color: colors.textMuted, marginTop: spacing.xs }]}>
            Tap a word to select; tap again to deselect. Create cards when ready.
          </Text>

          {ocrBusy ? (
            <View style={styles.ocrBanner}>
              <ActivityIndicator />
              <Text style={[typography.caption, { color: colors.textMuted, marginLeft: spacing.sm }]}>
                Recognizing text…
              </Text>
            </View>
          ) : null}

          {session.pages.map((page) => (
            <PageReadingBlock
              key={page.id}
              page={page}
              tokens={tokensByPage.get(page.id) ?? []}
              colors={colors}
              scheme={schemeName}
              paperBackground={schemeName === 'dark' ? READING_PAPER.dark : READING_PAPER.light}
              highlightVariant={highlightStyle}
              selected={selectedSet}
              registerTextRef={registerTextRef}
              onTokenLayoutInWindow={onTokenLayoutInWindow}
              onTokenPress={onTokenPress}
            />
          ))}
        </ScrollView>
      </Screen>

      <TranslationTooltip
        visible={tooltip.visible}
        text={tooltip.text}
        anchor={tooltip.anchor}
        safeTop={tooltipSafeTop}
        safeBottom={insets.bottom}
        scheme={schemeName}
      />

      {translateLoading && selectedCount > 0 ? (
        <View style={[styles.translatingFixed, { top: insets.top + 8 }]} pointerEvents="none">
          <ActivityIndicator size="small" color="#fff" />
          <Text style={styles.translatingFixedText}>Translating…</Text>
        </View>
      ) : null}

      <View
        style={[
          styles.footer,
          {
            paddingBottom: Math.max(insets.bottom, 12),
            borderTopColor: colors.border,
            backgroundColor: colors.surface,
          },
        ]}>
        {selectionPreview.length > 0 ? (
          <Text style={[typography.caption, { color: colors.textMuted, marginBottom: spacing.sm }]} numberOfLines={2}>
            Selected: {selectionPreview}
          </Text>
        ) : null}
        <Text style={[typography.caption, { color: colors.textMuted, marginBottom: spacing.sm }]}>
          {selectedCount} token{selectedCount === 1 ? '' : 's'} selected
          {selectedCount > 0 ? ` · ${adjacentGroups.length} card(s)` : ''}
        </Text>
        <Pressable
          disabled={selectedCount === 0 || saving}
          onPress={() => void createCards()}
          style={({ pressed }) => [
            styles.createBtn,
            {
              backgroundColor: selectedCount > 0 && !saving ? colors.tint : colors.border,
              opacity: pressed && selectedCount > 0 ? 0.9 : 1,
            },
          ]}>
          {saving ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.createBtnText}>Create cards</Text>
          )}
        </Pressable>
      </View>
    </View>
  );
}

function PageReadingBlock({
  page,
  tokens,
  colors,
  scheme,
  paperBackground,
  highlightVariant,
  selected,
  registerTextRef,
  onTokenLayoutInWindow,
  onTokenPress,
}: {
  page: ReadingPage;
  tokens: ReadingTextToken[];
  colors: ThemeColors;
  scheme: 'light' | 'dark';
  paperBackground: string;
  highlightVariant: SelectionHighlightStyle;
  selected: Set<string>;
  registerTextRef: (tokenId: string, node: RNText | null) => void;
  onTokenLayoutInWindow: (tokenId: string, rect: AnchorRect) => void;
  onTokenPress: (payload: TokenPressPayload) => void;
}) {
  return (
    <View style={styles.pageSection}>
      <View style={styles.pageHeader}>
        <Text style={[typography.subtitle, { color: colors.text }]}>Page {page.pageIndex + 1}</Text>
        {page.extractionStatus === 'failed' ? (
          <Text style={[typography.caption, { color: colors.textMuted }]}>
            {page.extractionError ?? 'Could not read this page.'}
          </Text>
        ) : page.extractionStatus === 'pending' ? (
          <Text style={[typography.caption, { color: colors.textMuted }]}>Recognizing…</Text>
        ) : null}
      </View>
      <Image source={{ uri: page.imageUri }} style={styles.thumb} resizeMode="cover" />

      <View style={[styles.readingPaperZone, { backgroundColor: paperBackground }]}>
        <Text
          style={[
            typography.body,
            {
              color: colors.text,
              marginTop: 10,
              lineHeight: 26,
              textAlign: 'justify',
            },
          ]}>
        {tokens.length === 0 && page.extractionStatus === 'success' ? (
          <Text style={{ color: colors.textMuted }}>No text found.</Text>
        ) : (
          tokens.map((t) => {
            if (t.kind === 'word') {
              return (
                <SelectableToken
                  key={t.id}
                  token={t}
                  selected={selected.has(t.id)}
                  highlightVariant={highlightVariant}
                  scheme={scheme}
                  bodyStyle={typography.body}
                  textColor={colors.text}
                  registerTextRef={registerTextRef}
                  onTokenLayoutInWindow={onTokenLayoutInWindow}
                  onPress={onTokenPress}
                />
              );
            }
            return (
              <Text key={t.id} style={[typography.body, { color: colors.text }]}>
                {t.text}
              </Text>
            );
          })
        )}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: spacing.xs,
    paddingTop: spacing.xs,
  },
  ocrBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: spacing.md,
  },
  pageSection: {
    marginTop: spacing.md,
  },
  pageHeader: {
    marginBottom: spacing.sm,
  },
  readingPaperZone: {
    marginTop: spacing.sm,
    paddingHorizontal: spacing.sm,
    paddingBottom: spacing.md,
    borderRadius: radii.sm,
  },
  thumb: {
    width: '100%',
    height: 120,
    borderRadius: radii.sm,
    backgroundColor: '#eee',
  },
  footer: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: spacing.sm,
    paddingTop: spacing.md,
  },
  createBtn: {
    borderRadius: radii.md,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  createBtnText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '700',
  },
  translatingFixed: {
    position: 'absolute',
    right: 12,
    zIndex: 2500,
    elevation: 25,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 12,
    backgroundColor: 'rgba(60, 60, 60, 0.82)',
  },
  translatingFixedText: {
    color: '#fff',
    fontSize: 12,
    marginLeft: 6,
  },
});
