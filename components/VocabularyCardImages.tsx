import FontAwesome from '@expo/vector-icons/FontAwesome';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { palette, radii, spacing, typography, type ColorSchemeName } from '@/constants/theme';
import type { VocabularyItem } from '@/src/domain/vocabularyItem';
import {
  getCarouselDisplayImages,
  nextVisibleSlot,
  rejectImageById,
} from '@/src/domain/vocabularyImages';

type ThemeColors = (typeof palette)[ColorSchemeName];

type Props = {
  item: VocabularyItem;
  colors: ThemeColors;
  onItemUpdated: (next: VocabularyItem) => void | Promise<void>;
  disabled?: boolean;
  onRetryImages?: () => void | Promise<void>;
};

export function VocabularyCardImages({ item, colors, onItemUpdated, disabled, onRetryImages }: Props) {
  const visible = useMemo(() => getCarouselDisplayImages(item), [item.images]);
  const [slot, setSlot] = useState(0);
  const [pageW, setPageW] = useState(0);
  const [fullscreenUri, setFullscreenUri] = useState<string | null>(null);
  const scrollRef = useRef<ScrollView>(null);

  const visibleSig = useMemo(() => visible.map((v) => v.id).join(','), [visible]);

  useEffect(() => {
    setSlot(0);
  }, [item.id]);

  useEffect(() => {
    setSlot((s) => (visible.length === 0 ? 0 : Math.min(s, visible.length - 1)));
  }, [visible.length]);

  const safeSlot = visible.length === 0 ? 0 : Math.min(slot, visible.length - 1);

  useEffect(() => {
    if (pageW <= 0 || visible.length === 0) return;
    scrollRef.current?.scrollTo({ x: safeSlot * pageW, animated: false });
  }, [pageW, visibleSig, item.id, safeSlot, visible.length]);

  const current = visible[safeSlot];
  const showPlaceholder = visible.length === 0;
  const canCycle = visible.length > 1;

  const goNext = () => {
    if (!canCycle || pageW <= 0) return;
    const next = nextVisibleSlot(safeSlot, visible.length);
    scrollRef.current?.scrollTo({ x: next * pageW, animated: true });
  };

  const onDoesNotFit = () => {
    if (!current || disabled) return;
    void Promise.resolve(onItemUpdated(rejectImageById(item, current.id)));
  };

  const onScrollEnd = (x: number) => {
    if (pageW <= 0) return;
    const i = Math.round(x / pageW);
    setSlot(Math.max(0, Math.min(i, visible.length - 1)));
  };

  const imgPending = item.imageStatus === 'pending';
  const imgFailed = item.imageStatus === 'failed';
  const imgIdle = item.imageStatus === 'idle';

  return (
    <View style={styles.wrap}>
      <View
        style={[styles.imageWrap, { backgroundColor: colors.background, borderColor: colors.border }]}
        onLayout={(e) => setPageW(e.nativeEvent.layout.width)}>
        {showPlaceholder ? (
          <View style={styles.placeholderInner}>
            {imgPending ? (
              <>
                <ActivityIndicator size="large" color={colors.tint} />
                <Text style={[typography.subtitle, { color: colors.textMuted, marginTop: spacing.sm }]}>
                  Generating images…
                </Text>
                <Text style={[typography.caption, { color: colors.textMuted, marginTop: spacing.xs, textAlign: 'center' }]}>
                  You can leave this screen; progress saves in the background.
                </Text>
              </>
            ) : imgFailed ? (
              <>
                <FontAwesome name="exclamation-triangle" size={36} color={colors.textMuted} />
                <Text style={[typography.subtitle, { color: colors.textMuted, marginTop: spacing.sm }]}>
                  Images unavailable
                </Text>
                <Text style={[typography.caption, { color: colors.textMuted, marginTop: spacing.xs, textAlign: 'center' }]}>
                  {item.imageError ?? 'Generation failed.'}
                </Text>
                {onRetryImages ? (
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => void Promise.resolve(onRetryImages())}
                    style={({ pressed }) => [
                      styles.retryBtn,
                      { borderColor: colors.tint, opacity: pressed ? 0.85 : 1 },
                    ]}>
                    <Text style={[typography.subtitle, { color: colors.tint }]}>Retry images</Text>
                  </Pressable>
                ) : null}
              </>
            ) : (
              <>
                <FontAwesome name="picture-o" size={40} color={colors.textMuted} />
                <Text style={[typography.subtitle, { color: colors.textMuted, marginTop: spacing.sm }]}>
                  {imgIdle ? 'No AI images' : 'No images'}
                </Text>
                <Text style={[typography.caption, { color: colors.textMuted, marginTop: spacing.xs, textAlign: 'center' }]}>
                  {imgIdle
                    ? 'Automatic image generation is off in Settings, or images are not generated yet.'
                    : 'All images were hidden or not generated yet.'}
                </Text>
                {onRetryImages && imgIdle ? (
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => void Promise.resolve(onRetryImages())}
                    style={({ pressed }) => [
                      styles.retryBtn,
                      { borderColor: colors.tint, opacity: pressed ? 0.85 : 1 },
                    ]}>
                    <Text style={[typography.subtitle, { color: colors.tint }]}>Generate images</Text>
                  </Pressable>
                ) : null}
              </>
            )}
          </View>
        ) : pageW > 0 ? (
          <ScrollView
            ref={scrollRef}
            horizontal
            pagingEnabled
            nestedScrollEnabled
            showsHorizontalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            onMomentumScrollEnd={(e) => onScrollEnd(e.nativeEvent.contentOffset.x)}
            onScrollEndDrag={(e) => onScrollEnd(e.nativeEvent.contentOffset.x)}
            scrollEventThrottle={16}>
            {visible.map((img) => (
              <Pressable
                key={img.id}
                accessibilityRole="button"
                accessibilityLabel="View image fullscreen"
                onPress={() => setFullscreenUri(img.uri)}
                style={{ width: pageW }}>
                <Image source={{ uri: img.uri }} style={styles.image} resizeMode="contain" />
              </Pressable>
            ))}
          </ScrollView>
        ) : (
          <View style={styles.placeholderInner}>
            <ActivityIndicator color={colors.tint} />
          </View>
        )}
      </View>

      {!showPlaceholder ? (
        <Text style={[typography.caption, { color: colors.textMuted, marginTop: spacing.xs }]}>
          Image {slot + 1} of {visible.length}
        </Text>
      ) : null}

      <View style={styles.actions}>
        {canCycle ? (
          <Pressable
            accessibilityRole="button"
            disabled={disabled}
            onPress={goNext}
            hitSlop={10}
            style={({ pressed }) => [{ opacity: disabled ? 0.4 : pressed ? 0.65 : 1, alignSelf: 'flex-start' }]}>
            <Text style={[typography.caption, { color: colors.textMuted }]}>Next image ›</Text>
          </Pressable>
        ) : null}

        {!showPlaceholder ? (
          <Pressable
            accessibilityRole="button"
            disabled={disabled}
            onPress={onDoesNotFit}
            style={({ pressed }) => [
              styles.secondaryBtn,
              { borderColor: colors.border, opacity: disabled ? 0.45 : pressed ? 0.85 : 1 },
            ]}>
            <Text style={[typography.subtitle, { color: colors.text }]}>Image does not fit</Text>
          </Pressable>
        ) : null}
      </View>

      <Modal
        visible={fullscreenUri != null}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={() => setFullscreenUri(null)}>
        <Pressable style={styles.fsBackdrop} onPress={() => setFullscreenUri(null)}>
          {fullscreenUri ? (
            <Image source={{ uri: fullscreenUri }} style={styles.fsImage} resizeMode="contain" />
          ) : null}
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    marginBottom: spacing.xs,
  },
  imageWrap: {
    borderWidth: 1,
    borderRadius: radii.sm,
    overflow: 'hidden',
    minHeight: 200,
    alignItems: 'stretch',
    justifyContent: 'center',
  },
  image: {
    width: '100%',
    height: 220,
  },
  placeholderInner: {
    padding: spacing.xl,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 200,
  },
  retryBtn: {
    marginTop: spacing.md,
    borderWidth: 2,
    borderRadius: radii.md,
    paddingVertical: 10,
    paddingHorizontal: spacing.lg,
  },
  actions: {
    marginTop: spacing.sm,
    gap: spacing.sm,
  },
  secondaryBtn: {
    borderWidth: 2,
    borderRadius: radii.md,
    paddingVertical: 10,
    alignItems: 'center',
  },
  fsBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.92)',
    justifyContent: 'center',
  },
  fsImage: {
    width: '100%',
    height: '100%',
  },
});
