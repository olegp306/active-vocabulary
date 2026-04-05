/**
 * Local review reminders (no server).
 *
 * **Simplified scheduling (v1 trade-off):** We do **not** register one notification per
 * vocabulary card. That would hit iOS’s ~64 pending limit quickly, churn on every review,
 * and be fragile when intervals change. Instead we schedule:
 *
 * 1. **Daily reminder** — repeats at the user’s “daily reminder” time (reliable).
 * 2. **Next due** — a single one-shot at the **earliest future** `nextReviewAt` across all
 *    cards. When the user answers a card or saves new words, we reschedule so this stays
 *    aligned with upcoming work.
 *
 * Overdue cards (nextReviewAt in the past) are not given a separate ping; the daily
 * reminder plus opening the app covers that. Exact per-card times can be added later with
 * a capped queue or background refresh.
 */

import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import type { VocabularyItem } from '@/src/domain/vocabularyItem';
import { getAllVocabulary } from '@/src/storage/vocabularyRepository';
import { getUserSettings } from '@/src/storage/settingsRepository';

/** Fixed IDs so we can replace notifications deterministically. */
export const REVIEW_NOTIFICATION_IDS = {
  daily: 'active-vocab-daily-review',
  nextDue: 'active-vocab-next-due',
} as const;

const ANDROID_CHANNEL_ID = 'review-reminders';

let handlerInstalled = false;

/** Show banners when a notification arrives while the app is foregrounded. */
export function ensureReviewNotificationHandler(): void {
  if (handlerInstalled) return;
  handlerInstalled = true;
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

async function ensureAndroidChannel(): Promise<void> {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync(ANDROID_CHANNEL_ID, {
    name: 'Review reminders',
    importance: Notifications.AndroidImportance.DEFAULT,
  });
}

async function cancelOurScheduled(): Promise<void> {
  await Promise.all([
    Notifications.cancelScheduledNotificationAsync(REVIEW_NOTIFICATION_IDS.daily).catch(() => undefined),
    Notifications.cancelScheduledNotificationAsync(REVIEW_NOTIFICATION_IDS.nextDue).catch(() => undefined),
  ]);
}

function minutesToHourMinute(total: number): { hour: number; minute: number } {
  const clamped = Math.min(1439, Math.max(0, Math.floor(total)));
  return { hour: Math.floor(clamped / 60) % 24, minute: clamped % 60 };
}

/** Earliest future review time, or null if none. */
export function getEarliestFutureNextReviewAt(items: VocabularyItem[], nowMs: number): Date | null {
  let best: number | null = null;
  for (const it of items) {
    const t = new Date(it.nextReviewAt).getTime();
    if (t <= nowMs) continue;
    if (best === null || t < best) best = t;
  }
  if (best === null) return null;
  return new Date(best);
}

/**
 * Re-reads settings and vocabulary, clears our scheduled notifications, then schedules
 * the daily + next-due pair when enabled and permitted.
 */
export async function rescheduleReviewNotifications(): Promise<void> {
  if (Platform.OS === 'web') return;

  await ensureAndroidChannel();
  await cancelOurScheduled();

  const settings = await getUserSettings();
  if (!settings.notificationsEnabled) {
    return;
  }

  const { status } = await Notifications.getPermissionsAsync();
  if (status !== 'granted') {
    return;
  }

  const nowMs = Date.now();
  const { hour, minute } = minutesToHourMinute(settings.dailyReminderMinutesFromMidnight);

  await Notifications.scheduleNotificationAsync({
    identifier: REVIEW_NOTIFICATION_IDS.daily,
    content: {
      title: 'Vocabulary review',
      body: 'Time for your daily check-in — open Active Vocabulary to review.',
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DAILY,
      hour,
      minute,
      ...(Platform.OS === 'android' ? { channelId: ANDROID_CHANNEL_ID } : {}),
    },
  });

  const items = await getAllVocabulary();
  const next = getEarliestFutureNextReviewAt(items, nowMs);
  if (next) {
    const fireAt = next.getTime();
    if (fireAt > nowMs + 10_000) {
      await Notifications.scheduleNotificationAsync({
        identifier: REVIEW_NOTIFICATION_IDS.nextDue,
        content: {
          title: 'Card due',
          body: 'A vocabulary card is ready for review.',
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date: next,
          ...(Platform.OS === 'android' ? { channelId: ANDROID_CHANNEL_ID } : {}),
        },
      });
    }
  }
}

/** Ask for notification permission (call when user enables notifications in Settings). */
export async function requestReviewNotificationPermissions(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  await ensureAndroidChannel();
  const { status: existing } = await Notifications.getPermissionsAsync();
  if (existing === 'granted') return true;
  const { status } = await Notifications.requestPermissionsAsync();
  return status === 'granted';
}
