import type { VocabularyExample, VocabularyImage, VocabularyItem } from '@/src/domain/vocabularyItem';
import { MAX_VOCABULARY_IMAGES } from '@/src/domain/vocabularyItem';
import { nanoid } from '@/src/lib/id';

/** Case-insensitive identity for deduplication (phrases preserved as full string). */
export function vocabularyIdentityKey(item: VocabularyItem): string {
  const text = item.phrase.trim() || item.word.trim();
  return text.toLowerCase();
}

export function getPrimarySentence(item: VocabularyItem): string {
  return item.examples[0]?.sentence ?? item.sentence;
}

export function getPrimaryHighlightedText(item: VocabularyItem): string {
  const fromEx = item.examples[0]?.highlightedText?.trim();
  if (fromEx && fromEx.length > 0) return fromEx;
  return item.phrase.trim() || item.word.trim();
}

export function getWordOrPhraseForEnrichment(item: VocabularyItem): string {
  return item.phrase.trim() || item.word.trim();
}

/**
 * Ensures `examples` exists and `sentence` matches the primary example for legacy consumers.
 */
export function normalizeVocabularyItemExamples(item: VocabularyItem): VocabularyItem {
  let examples = item.examples;
  if (!Array.isArray(examples) || examples.length === 0) {
    const s = item.sentence.trim();
    const h = item.phrase.trim() || item.word.trim();
    examples =
      s.length > 0
        ? [
            {
              id: nanoid(),
              sentence: s,
              highlightedText: h,
              createdAt: Date.now(),
            },
          ]
        : [];
  } else {
    examples = examples.map((ex) => ({
      id: typeof ex.id === 'string' ? ex.id : nanoid(),
      sentence: typeof ex.sentence === 'string' ? ex.sentence : '',
      highlightedText: typeof ex.highlightedText === 'string' ? ex.highlightedText : '',
      createdAt: typeof ex.createdAt === 'number' && Number.isFinite(ex.createdAt) ? ex.createdAt : Date.now(),
    }));
  }
  const sentence = examples[0]?.sentence ?? item.sentence;
  return { ...item, examples, sentence };
}

function exampleSignature(ex: VocabularyExample): string {
  return `${ex.sentence.trim().toLowerCase()}|||${ex.highlightedText.trim().toLowerCase()}`;
}

function mergeExampleLists(incoming: VocabularyExample[], existing: VocabularyExample[]): VocabularyExample[] {
  const combined = [...incoming, ...existing];
  const seen = new Set<string>();
  const out: VocabularyExample[] = [];
  for (const ex of combined) {
    const sig = exampleSignature(ex);
    if (seen.has(sig)) continue;
    seen.add(sig);
    out.push(ex);
  }
  return out;
}

function mergeImageLists(existing: VocabularyImage[], incoming: VocabularyImage[]): VocabularyImage[] {
  const seen = new Set(existing.map((i) => i.uri));
  const out = [...existing];
  for (const img of incoming) {
    if (img.uri.length > 0 && !seen.has(img.uri)) {
      seen.add(img.uri);
      out.push(img);
    }
  }
  return out.slice(0, MAX_VOCABULARY_IMAGES);
}

/**
 * Merges a new import row into an existing card (same identity key).
 */
export function mergeImportIntoExisting(existing: VocabularyItem, incoming: VocabularyItem): VocabularyItem {
  const a = normalizeVocabularyItemExamples(existing);
  const b = normalizeVocabularyItemExamples(incoming);
  const newExamples = mergeExampleLists(b.examples, a.examples);
  const translation =
    a.translation.trim().length > 0 ? a.translation : b.translation.trim().length > 0 ? b.translation : '';
  const images = mergeImageLists(a.images, b.images);
  let primaryImageIndex = a.primaryImageIndex;
  if (primaryImageIndex >= images.length) primaryImageIndex = 0;
  const sentence = newExamples[0]?.sentence ?? a.sentence;
  return {
    ...a,
    examples: newExamples,
    sentence,
    translation,
    images,
    primaryImageIndex,
  };
}

export function mergeVocabularyItems(incoming: VocabularyItem[], existing: VocabularyItem[]): VocabularyItem[] {
  const mergedByKey = new Map<string, VocabularyItem>();
  for (const e of existing) {
    const item = normalizeVocabularyItemExamples(e);
    mergedByKey.set(vocabularyIdentityKey(item), item);
  }

  for (const inc of incoming) {
    const normalized = normalizeVocabularyItemExamples(inc);
    const k = vocabularyIdentityKey(normalized);
    const cur = mergedByKey.get(k);
    if (cur) {
      mergedByKey.set(k, mergeImportIntoExisting(cur, normalized));
    } else {
      mergedByKey.set(k, normalized);
    }
  }

  const initialExistingKeys = new Set(existing.map((e) => vocabularyIdentityKey(normalizeVocabularyItemExamples(e))));
  const out: VocabularyItem[] = [];
  const seenKeys = new Set<string>();

  for (const e of existing) {
    const k = vocabularyIdentityKey(normalizeVocabularyItemExamples(e));
    if (seenKeys.has(k)) continue;
    seenKeys.add(k);
    out.push(mergedByKey.get(k)!);
  }

  for (const inc of incoming) {
    const k = vocabularyIdentityKey(normalizeVocabularyItemExamples(inc));
    if (!initialExistingKeys.has(k) && !seenKeys.has(k)) {
      seenKeys.add(k);
      out.push(mergedByKey.get(k)!);
    }
  }

  return out;
}
