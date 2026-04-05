import { StyleSheet, View } from 'react-native';

import type { ExtractionDebugInfo } from '@/src/services/extraction/types';

type Props = {
  debug: ExtractionDebugInfo;
  layoutW: number;
  layoutH: number;
};

/**
 * Draws OCR word boxes and detected horizontal segments over the page preview (contain-fit).
 */
export function ExtractionDebugOverlay({ debug, layoutW, layoutH }: Props) {
  if (layoutW <= 0 || layoutH <= 0) return null;
  const iw = Math.max(1, debug.imageWidth);
  const ih = Math.max(1, debug.imageHeight);
  const scale = Math.min(layoutW / iw, layoutH / ih);
  const ox = (layoutW - iw * scale) / 2;
  const oy = (layoutH - ih * scale) / 2;

  return (
    <>
      {debug.ocrTokens.map((t, i) => (
        <View
          key={`t-${t.text}-${i}`}
          style={[
            styles.box,
            {
              left: ox + t.bbox.x * scale,
              top: oy + t.bbox.y * scale,
              width: Math.max(1, t.bbox.width * scale),
              height: Math.max(1, t.bbox.height * scale),
            },
          ]}
        />
      ))}
      {debug.lines.map((l, i) => {
        const left = ox + Math.min(l.x1, l.x2) * scale;
        const top = oy + ((l.y1 + l.y2) / 2) * scale - 1;
        const w = Math.max(1, Math.abs(l.x2 - l.x1) * scale);
        return (
          <View
            key={`l-${left}-${top}-${i}`}
            style={[
              styles.line,
              {
                left,
                top,
                width: w,
              },
            ]}
          />
        );
      })}
    </>
  );
}

const styles = StyleSheet.create({
  box: {
    position: 'absolute',
    borderWidth: 1,
    borderColor: 'rgba(0, 200, 255, 0.75)',
    backgroundColor: 'transparent',
  },
  line: {
    position: 'absolute',
    height: 3,
    backgroundColor: 'rgba(255, 100, 0, 0.75)',
  },
});
