import AsyncStorage from '@react-native-async-storage/async-storage';

import type {
  VocabularyImage,
  VocabularyItem,
  VocabularyExample,
  EnrichmentLifecycleStatus,
  ImageLifecycleStatus,
} from '@/src/domain/vocabularyItem';
import { normalizeVocabularyItemExamples, mergeVocabularyItems, vocabularyIdentityKey } from '@/src/domain/vocabularyEntryHelpers';
import { clampImagesArray } from '@/src/domain/vocabularyImages';
import { parseVocabularyEnrichmentPayload } from '@/src/services/ai/schemas';

import { STORAGE_KEYS } from './keys';
import { nanoid } from '@/src/lib/id';

type LegacyRow = Partial<VocabularyItem> & {
  sourceImageUri?: string;
  /** Legacy field name */
  imageGenerationStatus?: unknown;
  imageGenerationError?: unknown;
};

function normalizeImage(img: unknown): VocabularyImage {
  const i = img as Partial<VocabularyImage>;
  return {
    id: typeof i.id === 'string' ? i.id : nanoid(),
    uri: typeof i.uri === 'string' ? i.uri : '',
    rejected: Boolean(i.rejected),
    source: i.source === 'generated' ? 'generated' : 'import',
    generationJobId: typeof i.generationJobId === 'string' ? i.generationJobId : undefined,
  };
}

function migrateEnrichmentStatus(raw: unknown): EnrichmentLifecycleStatus {
  if (raw === 'idle' || raw === 'pending' || raw === 'success' || raw === 'partial' || raw === 'failed') {
    return raw;
  }
  if (raw === 'complete') return 'success';
  if (raw === 'skipped') return 'failed';
  if (raw === 'none') return 'idle';
  return 'idle';
}

function migrateImageStatus(raw: unknown): ImageLifecycleStatus {
  if (raw === 'idle' || raw === 'pending' || raw === 'success' || raw === 'partial' || raw === 'failed') {
    return raw;
  }
  if (raw === 'complete') return 'success';
  if (raw === 'skipped') return 'idle';
  return 'idle';
}

function parseEnrichment(raw: unknown): VocabularyItem['enrichment'] {
  if (!raw || typeof raw !== 'object') return undefined;
  return parseVocabularyEnrichmentPayload(raw) ?? undefined;
}

function migrateItem(raw: unknown): VocabularyItem | null {
  const r = raw as LegacyRow;
  if (!r || typeof r.id !== 'string') return null;

  let images: VocabularyImage[] = Array.isArray(r.images) ? r.images.map(normalizeImage) : [];
  if (images.length === 0 && typeof r.sourceImageUri === 'string' && r.sourceImageUri.length > 0) {
    images = [
      {
        id: nanoid(),
        uri: r.sourceImageUri,
        rejected: false,
        source: 'import',
      },
    ];
  }
  images = clampImagesArray(images.filter((img) => img.uri.length > 0));

  let primaryImageIndex = typeof r.primaryImageIndex === 'number' ? r.primaryImageIndex : 0;
  if (images.length === 0) {
    primaryImageIndex = 0;
  } else if (primaryImageIndex >= images.length) {
    primaryImageIndex = 0;
  }
  if (images[primaryImageIndex]?.rejected) {
    const n = images.findIndex((img) => !img.rejected);
    primaryImageIndex = n >= 0 ? n : 0;
  }

  const creationSource =
    r.creationSource === 'manual' || r.creationSource === 'import' ? r.creationSource : 'import';

  const enrichment = parseEnrichment(r.enrichment);

  const legacyImageStatus = r.imageStatus ?? r.imageGenerationStatus;
  const imageStatus = migrateImageStatus(legacyImageStatus);

  const enrichmentStatus = migrateEnrichmentStatus(r.enrichmentStatus);

  const imageError =
    typeof r.imageError === 'string'
      ? r.imageError
      : typeof r.imageGenerationError === 'string'
        ? r.imageGenerationError
        : undefined;

  const sentence = typeof r.sentence === 'string' ? r.sentence : '';
  const word = typeof r.word === 'string' ? r.word : '';
  const phrase = typeof r.phrase === 'string' ? r.phrase : '';

  let examples: VocabularyExample[] = [];
  const rawEx = (r as { examples?: unknown }).examples;
  if (Array.isArray(rawEx)) {
    for (const x of rawEx) {
      if (!x || typeof x !== 'object') continue;
      const o = x as Record<string, unknown>;
      const s = typeof o.sentence === 'string' ? o.sentence : '';
      const ht = typeof o.highlightedText === 'string' ? o.highlightedText : '';
      const id = typeof o.id === 'string' ? o.id : nanoid();
      const createdAt =
        typeof o.createdAt === 'number' && Number.isFinite(o.createdAt) ? o.createdAt : Date.now();
      if (s.length > 0) {
        examples.push({ id, sentence: s, highlightedText: ht || phrase || word, createdAt });
      }
    }
  }
  if (examples.length === 0 && sentence.trim().length > 0) {
    examples = [
      {
        id: nanoid(),
        sentence: sentence.trim(),
        highlightedText: phrase.trim() || word.trim(),
        createdAt: Date.now(),
      },
    ];
  }

  const normalizedSentence = examples[0]?.sentence ?? sentence;

  return {
    id: r.id,
    word,
    phrase,
    sentence: normalizedSentence,
    examples,
    translation: typeof r.translation === 'string' ? r.translation : '',
    images,
    primaryImageIndex,
    createdAt: typeof r.createdAt === 'string' ? r.createdAt : new Date().toISOString(),
    nextReviewAt: typeof r.nextReviewAt === 'string' ? r.nextReviewAt : new Date().toISOString(),
    reviewStage: typeof r.reviewStage === 'number' ? r.reviewStage : 0,
    creationSource,
    bookTitle: typeof r.bookTitle === 'string' && r.bookTitle.trim().length > 0 ? r.bookTitle : undefined,
    pageNumber:
      typeof r.pageNumber === 'number' && Number.isFinite(r.pageNumber) ? Math.floor(r.pageNumber) : undefined,
    enrichmentStatus,
    enrichmentError: typeof r.enrichmentError === 'string' ? r.enrichmentError : undefined,
    enrichment,
    enrichedAt: typeof r.enrichedAt === 'string' ? r.enrichedAt : undefined,
    imageStatus,
    imageError,
    imagesGeneratedAt: typeof r.imagesGeneratedAt === 'string' ? r.imagesGeneratedAt : undefined,
    userEditedTranslation: typeof r.userEditedTranslation === 'boolean' ? r.userEditedTranslation : undefined,
    userEditedPhrase: typeof r.userEditedPhrase === 'boolean' ? r.userEditedPhrase : undefined,
    userEditedSentence: typeof r.userEditedSentence === 'boolean' ? r.userEditedSentence : undefined,
  };
}

async function readAll(): Promise<VocabularyItem[]> {
  const raw = await AsyncStorage.getItem(STORAGE_KEYS.vocabulary);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown[];
    if (!Array.isArray(parsed)) return [];
    return parsed.map(migrateItem).filter((x): x is VocabularyItem => x !== null);
  } catch {
    return [];
  }
}

async function writeAll(items: VocabularyItem[]): Promise<void> {
  await AsyncStorage.setItem(STORAGE_KEYS.vocabulary, JSON.stringify(items));
}

export async function getAllVocabulary(): Promise<VocabularyItem[]> {
  return readAll();
}

export async function getVocabularyById(id: string): Promise<VocabularyItem | null> {
  const all = await readAll();
  return all.find((i) => i.id === id) ?? null;
}

export async function upsertManyVocabulary(items: VocabularyItem[]): Promise<void> {
  const existing = await readAll();
  const map = new Map(existing.map((i) => [i.id, i]));
  for (const it of items) {
    map.set(it.id, normalizeVocabularyItemExamples(it));
  }
  await writeAll([...map.values()]);
}

/**
 * Dedupes by case-insensitive word/phrase identity: merges new contexts and images into existing rows.
 * Returns ids that should run the post-create pipeline (new vocabulary rows only).
 */
export async function mergeVocabularyFromImport(incoming: VocabularyItem[]): Promise<{
  pipelineIds: string[];
  resolved: VocabularyItem[];
}> {
  const existing = await readAll();
  const keysBefore = new Set(existing.map((e) => vocabularyIdentityKey(normalizeVocabularyItemExamples(e))));
  const keysSeenInBatch = new Set<string>();
  const merged = mergeVocabularyItems(incoming, existing).map(normalizeVocabularyItemExamples);
  await writeAll(merged);

  const pipelineIds: string[] = [];
  for (const inc of incoming) {
    const k = vocabularyIdentityKey(normalizeVocabularyItemExamples(inc));
    if (!keysBefore.has(k) && !keysSeenInBatch.has(k)) {
      keysSeenInBatch.add(k);
      const row = merged.find((i) => vocabularyIdentityKey(i) === k);
      if (row) pipelineIds.push(row.id);
    }
  }

  const resolved = incoming.map((inc) => {
    const k = vocabularyIdentityKey(normalizeVocabularyItemExamples(inc));
    return merged.find((i) => vocabularyIdentityKey(i) === k)!;
  });

  return { pipelineIds, resolved };
}

export async function deleteVocabularyById(id: string): Promise<void> {
  const existing = await readAll();
  await writeAll(existing.filter((i) => i.id !== id));
}

/** Items whose `nextReviewAt` is at or before `nowMs`, oldest due first. */
export async function getDueForReview(nowMs: number = Date.now()): Promise<VocabularyItem[]> {
  const all = await readAll();
  const due = all.filter((i) => new Date(i.nextReviewAt).getTime() <= nowMs);
  due.sort((a, b) => new Date(a.nextReviewAt).getTime() - new Date(b.nextReviewAt).getTime());
  return due;
}
