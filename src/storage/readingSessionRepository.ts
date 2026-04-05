import AsyncStorage from '@react-native-async-storage/async-storage';

import type { ReadingPage, ReadingSession } from '@/src/domain/readingSession';
import { nanoid } from '@/src/lib/id';

import { STORAGE_KEYS } from './keys';

function normalizePage(p: unknown, idx: number): ReadingPage | null {
  if (!p || typeof p !== 'object') return null;
  const x = p as Record<string, unknown>;
  if (typeof x.imageUri !== 'string' || x.imageUri.length === 0) return null;
  const st = x.extractionStatus;
  const extractionStatus =
    st === 'success' || st === 'failed' || st === 'pending' ? st : 'pending';
  return {
    id: typeof x.id === 'string' && x.id.length > 0 ? x.id : nanoid(),
    imageUri: x.imageUri,
    pageIndex: typeof x.pageIndex === 'number' && Number.isFinite(x.pageIndex) ? Math.floor(x.pageIndex) : idx,
    recognizedText: typeof x.recognizedText === 'string' ? x.recognizedText : '',
    extractionStatus,
    extractionError: typeof x.extractionError === 'string' ? x.extractionError : undefined,
  };
}

/**
 * Migrates legacy `{ imageUri }` sessions to multi-page shape.
 */
export function normalizeReadingSession(raw: unknown): ReadingSession | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  if (typeof o.id !== 'string' || typeof o.createdAt !== 'string') return null;

  const selectedTokenIds = Array.isArray(o.selectedTokenIds)
    ? (o.selectedTokenIds as unknown[]).filter((x): x is string => typeof x === 'string')
    : [];

  if (Array.isArray(o.pages) && o.pages.length > 0) {
    const pages = (o.pages as unknown[]).map((p, idx) => normalizePage(p, idx)).filter(Boolean) as ReadingPage[];
    if (pages.length === 0) return null;
    return {
      id: o.id,
      createdAt: o.createdAt,
      pages,
      selectedTokenIds,
    };
  }

  if (typeof o.imageUri === 'string' && o.imageUri.length > 0) {
    const page: ReadingPage = {
      id: nanoid(),
      imageUri: o.imageUri,
      pageIndex: 0,
      recognizedText: '',
      extractionStatus: 'pending',
    };
    return {
      id: o.id,
      createdAt: o.createdAt,
      pages: [page],
      selectedTokenIds,
    };
  }

  return null;
}

export async function saveCurrentReadingSession(session: ReadingSession): Promise<void> {
  await AsyncStorage.setItem(STORAGE_KEYS.currentReadingSession, JSON.stringify(session));
}

export async function loadCurrentReadingSession(): Promise<ReadingSession | null> {
  const raw = await AsyncStorage.getItem(STORAGE_KEYS.currentReadingSession);
  if (!raw) return null;
  try {
    return normalizeReadingSession(JSON.parse(raw) as unknown);
  } catch {
    return null;
  }
}

export async function loadCurrentReadingSessionIfId(id: string): Promise<ReadingSession | null> {
  const s = await loadCurrentReadingSession();
  if (!s) return null;
  return s.id === id ? s : null;
}

export async function clearCurrentReadingSession(): Promise<void> {
  await AsyncStorage.removeItem(STORAGE_KEYS.currentReadingSession);
}
