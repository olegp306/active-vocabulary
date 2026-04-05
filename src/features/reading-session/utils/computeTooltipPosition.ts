/**
 * Window-rect anchoring helpers (OCR layout, reading `classic_word` / `grouped_phrase` tooltips).
 * Tap-only mode uses {@link getTooltipPosition} — see `getTooltipPosition.ts`.
 */
export type AnchorRect = { x: number; y: number; width: number; height: number };

const DEFAULT_GAP = 6;
const H_MARGIN = 8;

/**
 * Places the bubble above the anchor when possible (~{@link DEFAULT_GAP}px gap), else below.
 */
export function computeTooltipPosition(args: {
  anchor: AnchorRect;
  bubbleW: number;
  bubbleH: number;
  screenW: number;
  screenH: number;
  safeTop: number;
  safeBottom: number;
  gapAbove?: number;
}): { left: number; top: number } {
  const gap = args.gapAbove ?? DEFAULT_GAP;
  const { anchor, bubbleW, bubbleH, screenW, screenH, safeTop, safeBottom } = args;

  const centerX = anchor.x + anchor.width / 2;
  let left = centerX - bubbleW / 2;
  left = Math.max(H_MARGIN, Math.min(left, screenW - bubbleW - H_MARGIN));

  const minTop = safeTop + 4;
  const maxBottomY = screenH - safeBottom - H_MARGIN;
  const maxTop = maxBottomY - bubbleH;

  const topIfAbove = anchor.y - gap - bubbleH;
  const topIfBelow = anchor.y + anchor.height + gap;

  let top: number;
  if (topIfAbove >= minTop) {
    top = topIfAbove;
  } else {
    top = topIfBelow;
  }

  if (top < minTop) {
    top = minTop;
  }
  if (top > maxTop) {
    top = maxTop;
  }

  return { left, top };
}

export function isLikelyValidAnchor(rect: AnchorRect): boolean {
  return (
    Number.isFinite(rect.x) &&
    Number.isFinite(rect.y) &&
    Number.isFinite(rect.width) &&
    Number.isFinite(rect.height) &&
    rect.width > 0 &&
    rect.height > 0 &&
    rect.y + rect.height > 0 &&
    rect.x + rect.width > -200
  );
}

/**
 * Last-resort anchor from tap only (no screen-center path). Caller must verify tap coords are finite.
 */
export function anchorRectFromTap(
  pageX: number,
  pageY: number,
  phraseSample: string,
  lineHeight: number,
  screenW: number,
): AnchorRect {
  const estimatedW = Math.max(32, Math.min(240, 12 + phraseSample.length * 8));
  let x = pageX - estimatedW / 2;
  x = Math.max(H_MARGIN, Math.min(x, screenW - estimatedW - H_MARGIN));
  return {
    x,
    y: pageY - lineHeight / 2,
    width: estimatedW,
    height: lineHeight,
  };
}
