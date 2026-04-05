import AsyncStorage from '@react-native-async-storage/async-storage';

import { DEFAULT_REVIEW_INTERVALS_MS } from '@/src/domain/reviewDefaults';
import { MAX_VOCABULARY_IMAGES } from '@/src/domain/vocabularyItem';
import type { ReadingTooltipMode, SelectionHighlightStyle, UserSettings } from '@/src/domain/userSettings';

import { STORAGE_KEYS } from './keys';

const DEFAULTS: UserSettings = {
  reviewIntervalsMs: [...DEFAULT_REVIEW_INTERVALS_MS],
  notificationsEnabled: false,
  dailyReminderMinutesFromMidnight: 9 * 60,
  speechRate: 1,
  automaticImageGeneration: true,
  maxImagesPerCard: 3,
  automaticPhraseGeneration: true,
  selectionHighlightStyle: 'clean_block',
  readingTooltipVisibleMs: 5000,
  readingTooltipMode: 'classic_word',
};

/** Always 8 positive durations (ms), matching `REVIEW_INTERVAL_STEP_LABELS`. */
function normalizeIntervals(raw: unknown): number[] {
  const base = [...DEFAULT_REVIEW_INTERVALS_MS];
  if (!Array.isArray(raw) || raw.length === 0) return base;
  const nums = raw.map((x) => Number(x)).filter((n) => Number.isFinite(n) && n > 0);
  if (nums.length === 0) return base;
  for (let i = 0; i < Math.min(base.length, nums.length); i++) {
    base[i] = nums[i]!;
  }
  return base;
}

function clampMinutesFromMidnight(raw: unknown): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return DEFAULTS.dailyReminderMinutesFromMidnight;
  return Math.min(1439, Math.max(0, Math.floor(raw)));
}

function clampSpeechRate(raw: unknown): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return DEFAULTS.speechRate;
  return Math.min(1.5, Math.max(0.5, raw));
}

function clampMaxImages(raw: unknown): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return DEFAULTS.maxImagesPerCard;
  return Math.min(MAX_VOCABULARY_IMAGES, Math.max(1, Math.floor(raw)));
}

function normalizeHighlightStyle(raw: unknown): SelectionHighlightStyle {
  return raw === 'pink_marker' ? 'pink_marker' : 'clean_block';
}

function normalizeReadingTooltipMode(raw: unknown): ReadingTooltipMode {
  if (raw === 'grouped_phrase' || raw === 'anchored_tap') return raw;
  return 'classic_word';
}

function clampTooltipVisibleMs(raw: unknown): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return DEFAULTS.readingTooltipVisibleMs;
  return Math.min(8000, Math.max(800, Math.floor(raw)));
}

function fullDefaults(): UserSettings {
  return {
    reviewIntervalsMs: [...DEFAULTS.reviewIntervalsMs],
    notificationsEnabled: DEFAULTS.notificationsEnabled,
    dailyReminderMinutesFromMidnight: DEFAULTS.dailyReminderMinutesFromMidnight,
    speechRate: DEFAULTS.speechRate,
    automaticImageGeneration: DEFAULTS.automaticImageGeneration,
    maxImagesPerCard: DEFAULTS.maxImagesPerCard,
    automaticPhraseGeneration: DEFAULTS.automaticPhraseGeneration,
    selectionHighlightStyle: DEFAULTS.selectionHighlightStyle,
    readingTooltipVisibleMs: DEFAULTS.readingTooltipVisibleMs,
    readingTooltipMode: DEFAULTS.readingTooltipMode,
  };
}

export async function getUserSettings(): Promise<UserSettings> {
  const stored = await AsyncStorage.getItem(STORAGE_KEYS.userSettings);
  if (!stored) return fullDefaults();
  try {
    const parsed = JSON.parse(stored) as Partial<UserSettings>;
    return {
      reviewIntervalsMs: normalizeIntervals(parsed.reviewIntervalsMs),
      notificationsEnabled:
        typeof parsed.notificationsEnabled === 'boolean'
          ? parsed.notificationsEnabled
          : DEFAULTS.notificationsEnabled,
      dailyReminderMinutesFromMidnight: clampMinutesFromMidnight(parsed.dailyReminderMinutesFromMidnight),
      speechRate: clampSpeechRate(parsed.speechRate),
      automaticImageGeneration:
        typeof parsed.automaticImageGeneration === 'boolean'
          ? parsed.automaticImageGeneration
          : DEFAULTS.automaticImageGeneration,
      maxImagesPerCard: clampMaxImages(parsed.maxImagesPerCard),
      automaticPhraseGeneration:
        typeof parsed.automaticPhraseGeneration === 'boolean'
          ? parsed.automaticPhraseGeneration
          : DEFAULTS.automaticPhraseGeneration,
      selectionHighlightStyle: normalizeHighlightStyle(parsed.selectionHighlightStyle),
      readingTooltipVisibleMs: clampTooltipVisibleMs(parsed.readingTooltipVisibleMs),
      readingTooltipMode: normalizeReadingTooltipMode(parsed.readingTooltipMode),
    };
  } catch {
    return fullDefaults();
  }
}

export async function saveUserSettings(partial: Partial<UserSettings>): Promise<void> {
  const current = await getUserSettings();
  const next: UserSettings = {
    reviewIntervalsMs:
      partial.reviewIntervalsMs !== undefined
        ? normalizeIntervals(partial.reviewIntervalsMs)
        : current.reviewIntervalsMs,
    notificationsEnabled:
      partial.notificationsEnabled !== undefined ? partial.notificationsEnabled : current.notificationsEnabled,
    dailyReminderMinutesFromMidnight:
      partial.dailyReminderMinutesFromMidnight !== undefined
        ? clampMinutesFromMidnight(partial.dailyReminderMinutesFromMidnight)
        : current.dailyReminderMinutesFromMidnight,
    speechRate: partial.speechRate !== undefined ? clampSpeechRate(partial.speechRate) : current.speechRate,
    automaticImageGeneration:
      partial.automaticImageGeneration !== undefined
        ? partial.automaticImageGeneration
        : current.automaticImageGeneration,
    maxImagesPerCard:
      partial.maxImagesPerCard !== undefined ? clampMaxImages(partial.maxImagesPerCard) : current.maxImagesPerCard,
    automaticPhraseGeneration:
      partial.automaticPhraseGeneration !== undefined
        ? partial.automaticPhraseGeneration
        : current.automaticPhraseGeneration,
    selectionHighlightStyle:
      partial.selectionHighlightStyle !== undefined
        ? normalizeHighlightStyle(partial.selectionHighlightStyle)
        : current.selectionHighlightStyle,
    readingTooltipVisibleMs:
      partial.readingTooltipVisibleMs !== undefined
        ? clampTooltipVisibleMs(partial.readingTooltipVisibleMs)
        : current.readingTooltipVisibleMs,
    readingTooltipMode:
      partial.readingTooltipMode !== undefined
        ? normalizeReadingTooltipMode(partial.readingTooltipMode)
        : current.readingTooltipMode,
  };
  await AsyncStorage.setItem(STORAGE_KEYS.userSettings, JSON.stringify(next));
}
