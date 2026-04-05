import { useMemo, useState } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import type { AnchorRect } from '@/src/features/reading-session/utils/computeTooltipPosition';
import { computeTooltipPosition } from '@/src/features/reading-session/utils/computeTooltipPosition';
import {
  estimateTooltipBubbleHeight,
  estimateTooltipBubbleWidth,
  getTooltipPosition,
} from '@/src/features/reading-session/utils/getTooltipPosition';

const TOOLTIP_MAX_W = 220;
const RECT_GAP_ABOVE = 6;

export type ReadingTooltipAnchor =
  | { kind: 'tap'; pageX: number; pageY: number }
  | { kind: 'rect'; rect: AnchorRect };

type Props = {
  visible: boolean;
  text: string;
  anchor: ReadingTooltipAnchor;
  safeTop: number;
  safeBottom: number;
  scheme: 'light' | 'dark';
};

/**
 * Reading translation bubble: either tap-anchored (anchored_tap) or window-rect (classic_word / grouped_phrase).
 */
export function TranslationTooltip({ visible, text, anchor, safeTop, safeBottom, scheme }: Props) {
  const { width: screenW, height: screenH } = useWindowDimensions();
  const [measured, setMeasured] = useState({ w: 200, h: 44 });

  const estW = useMemo(() => estimateTooltipBubbleWidth(text), [text]);
  const estH = useMemo(() => estimateTooltipBubbleHeight(text), [text]);

  const pos = useMemo(() => {
    if (!visible) return null;
    const bubbleW = measured.w > 0 ? measured.w : estW;
    const bubbleH = measured.h > 0 ? measured.h : estH;

    if (anchor.kind === 'tap') {
      return getTooltipPosition({
        pageX: anchor.pageX,
        pageY: anchor.pageY,
        bubbleW,
        bubbleH,
        screenW,
        screenH,
        safeTop,
        safeBottom,
      });
    }

    return computeTooltipPosition({
      anchor: anchor.rect,
      bubbleW,
      bubbleH,
      screenW,
      screenH,
      safeTop,
      safeBottom,
      gapAbove: RECT_GAP_ABOVE,
    });
  }, [visible, anchor, measured.w, measured.h, estW, estH, screenW, screenH, safeTop, safeBottom]);

  const palette = scheme === 'dark' ? bubbleDark : bubbleLight;

  if (!visible || !pos) return null;

  return (
    <View
      style={[StyleSheet.absoluteFill, styles.layer]}
      pointerEvents="none"
      collapsable={false}
      importantForAccessibility="no-hide-descendants">
      <View
        onLayout={(e) => {
          const { width, height } = e.nativeEvent.layout;
          if (width <= 0 || height <= 0) return;
          if (Math.abs(width - measured.w) > 0.5 || Math.abs(height - measured.h) > 0.5) {
            setMeasured({ w: width, h: height });
          }
        }}
        style={[
          styles.bubble,
          {
            backgroundColor: palette.bg,
            borderColor: palette.border,
            left: pos.left,
            top: pos.top,
            maxWidth: TOOLTIP_MAX_W,
          },
        ]}>
        <Text style={[styles.bubbleText, { color: palette.text }]} numberOfLines={6}>
          {text}
        </Text>
      </View>
    </View>
  );
}

const bubbleLight = {
  bg: '#E8D4D9',
  border: 'rgba(180, 130, 145, 0.35)',
  text: '#2A1F24',
};

const bubbleDark = {
  bg: '#3D3438',
  border: 'rgba(200, 160, 170, 0.25)',
  text: '#F4EAEC',
};

const styles = StyleSheet.create({
  layer: {
    zIndex: 2000,
    elevation: 2000,
  },
  bubble: {
    position: 'absolute',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 3,
  },
  bubbleText: {
    fontSize: 12,
    fontWeight: '500',
    lineHeight: 17,
  },
});
