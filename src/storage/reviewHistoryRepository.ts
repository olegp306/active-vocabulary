import AsyncStorage from '@react-native-async-storage/async-storage';

import type { ReviewHistoryEntry } from '@/src/domain/reviewHistory';

import { STORAGE_KEYS } from './keys';

async function readAll(): Promise<ReviewHistoryEntry[]> {
  const raw = await AsyncStorage.getItem(STORAGE_KEYS.reviewHistory);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as ReviewHistoryEntry[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function writeAll(entries: ReviewHistoryEntry[]): Promise<void> {
  await AsyncStorage.setItem(STORAGE_KEYS.reviewHistory, JSON.stringify(entries));
}

export async function appendReviewHistoryEntry(entry: ReviewHistoryEntry): Promise<void> {
  const all = await readAll();
  all.push(entry);
  await writeAll(all);
}

export async function getAllReviewHistory(): Promise<ReviewHistoryEntry[]> {
  return readAll();
}
