const H_MARGIN = 8;
const GAP = 8;

/**
 * Positions a tooltip bubble relative to a tap (pageX/pageY). Centered horizontally on the tap;
 * prefers above the tap; falls back below if not enough room. Clamped to screen + safe areas.
 * No measureInWindow — tap coordinates are the source of truth.
 */
export function getTooltipPosition(params: {
  pageX: number;
  pageY: number;
  bubbleW: number;
  bubbleH: number;
  screenW: number;
  screenH: number;
  safeTop: number;
  safeBottom: number;
}): { left: number; top: number } {
  const { pageX, pageY, bubbleW, bubbleH, screenW, screenH, safeTop, safeBottom } = params;

  let left = pageX - bubbleW / 2;
  left = Math.max(H_MARGIN, Math.min(left, screenW - bubbleW - H_MARGIN));

  const topAbove = pageY - bubbleH - GAP;
  const topBelow = pageY + GAP;

  const minTop = safeTop + 4;
  const maxBottomY = screenH - safeBottom - H_MARGIN;
  const maxTop = maxBottomY - bubbleH;

  let top = topAbove >= minTop ? topAbove : topBelow;
  top = Math.max(minTop, Math.min(top, maxTop));

  return { left, top };
}

/** Rough width for centering before onLayout (7px per char + padding, capped). */
export function estimateTooltipBubbleWidth(text: string, maxW = 220): number {
  const base = 20 + Math.min(text.length, 80) * 6.5;
  return Math.max(72, Math.min(maxW, Math.round(base)));
}

export function estimateTooltipBubbleHeight(text: string, lineHeight = 18, paddingV = 14): number {
  const lines = Math.max(1, Math.ceil(text.length / 36));
  return Math.min(120, paddingV + lines * lineHeight);
}
