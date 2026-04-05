/**
 * Default review ladder (matches MASTER_PROMPT: first slot 40 minutes).
 * Used only for initial `nextReviewAt` / `reviewStage` on newly saved cards.
 */
export const DEFAULT_REVIEW_INTERVALS_MS: readonly number[] = [
  40 * 60 * 1000,
  3 * 60 * 60 * 1000,
  8 * 60 * 60 * 1000,
  24 * 60 * 60 * 1000,
  3 * 24 * 60 * 60 * 1000,
  7 * 24 * 60 * 60 * 1000,
  14 * 24 * 60 * 60 * 1000,
  30 * 24 * 60 * 60 * 1000,
];

/** New cards: first review after the first interval; stage 0. */
export function initialNextReviewAt(nowMs: number = Date.now()): string {
  const delay = DEFAULT_REVIEW_INTERVALS_MS[0] ?? 40 * 60 * 1000;
  return new Date(nowMs + delay).toISOString();
}

export const INITIAL_REVIEW_STAGE = 0;

/** Short labels for the 8 default ladder steps (settings UI). */
export const REVIEW_INTERVAL_STEP_LABELS: readonly string[] = [
  '1st (new card / “Don’t know”)',
  '2nd',
  '3rd',
  '4th',
  '5th',
  '6th',
  '7th',
  '8th',
];
