/** Reading screen: word highlight appearance (persisted). */
export type SelectionHighlightStyle = 'clean_block' | 'pink_marker';

/**
 * Reading translation tooltip positioning / grouping behavior.
 * - classic_word: one tooltip per tap, anchored to that token’s window rect (word-first).
 * - grouped_phrase: phrase-level translation + anchor over the selected phrase union.
 * - anchored_tap: tap coordinates only (debug / fallback style).
 */
export type ReadingTooltipMode = 'classic_word' | 'grouped_phrase' | 'anchored_tap';

/**
 * Persisted preferences. Intervals drive spaced repetition scheduling.
 * Length should match the number of ladder steps you want (default 8).
 */
export interface UserSettings {
  /** Delay after a successful review at each `reviewStage` (milliseconds). */
  reviewIntervalsMs: number[];
  /** Local notifications for review reminders (device permission required). */
  notificationsEnabled: boolean;
  /** Local time: minutes from midnight (0–1439), e.g. 540 = 09:00. */
  dailyReminderMinutesFromMidnight: number;
  /**
   * Text-to-speech rate (`expo-speech`). `1.0` is normal; clamped in storage/UI.
   * @default 1
   */
  speechRate: number;
  /** When true, run DALL·E after enrichment (non-blocking for card save). */
  automaticImageGeneration: boolean;
  /** Clamped 1–5 to match max images per card. */
  maxImagesPerCard: number;
  /** When false, enrichment merge keeps the user’s phrase field as-is. */
  automaticPhraseGeneration: boolean;
  /** Tap selection highlight on the reading screen. */
  selectionHighlightStyle: SelectionHighlightStyle;
  /** How long the inline translation bubble stays visible (ms). */
  readingTooltipVisibleMs: number;
  /** How the reading screen positions the translation tooltip. Default: word-level classic tooltip. */
  readingTooltipMode: ReadingTooltipMode;
}
