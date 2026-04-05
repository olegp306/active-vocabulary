import { enqueuePostCreateForItems } from '@/src/features/vocabulary/postCreateQueue';
import { getVocabularyById, upsertManyVocabulary } from '@/src/storage/vocabularyRepository';

export async function retryEnrichmentForItem(id: string): Promise<void> {
  const item = await getVocabularyById(id);
  if (!item) return;
  await upsertManyVocabulary([
    {
      ...item,
      enrichmentStatus: 'pending',
      enrichmentError: undefined,
    },
  ]);
  enqueuePostCreateForItems([id]);
}

export async function retryImageGenerationForItem(id: string): Promise<void> {
  const item = await getVocabularyById(id);
  if (!item) return;
  await upsertManyVocabulary([
    {
      ...item,
      imageStatus: 'pending',
      imageError: undefined,
    },
  ]);
  enqueuePostCreateForItems([id]);
}
