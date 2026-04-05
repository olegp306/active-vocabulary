import { mergeEnrichmentIntoItem } from '@/src/domain/mergeEnrichment';
import { hasNonRejectedGeneratedImages } from '@/src/domain/vocabularyLifecycle';
import { enrichVocabularyItem } from '@/src/services/ai/enrichVocabularyItem';
import { generateVocabularyImages } from '@/src/services/ai/generateVocabularyImages';
import { getOpenAiApiKey } from '@/src/services/ai/apiKey';
import { getUserSettings } from '@/src/storage/settingsRepository';
import { getVocabularyById, upsertManyVocabulary } from '@/src/storage/vocabularyRepository';

/**
 * Runs enrichment (if pending), then image generation (if pending).
 * Sequential; safe to call from the post-create queue. Updates storage incrementally.
 */
export async function runPostCreatePipeline(itemId: string): Promise<void> {
  let current = await getVocabularyById(itemId);
  if (!current) return;

  const settings = await getUserSettings();
  let apiKey = await getOpenAiApiKey();

  if (current.enrichmentStatus === 'pending') {
    if (!apiKey) {
      await upsertManyVocabulary([
        {
          ...current,
          enrichmentStatus: 'failed',
          enrichmentError: 'No OpenAI API key',
        },
      ]);
    } else {
      const enrichResult = await enrichVocabularyItem(current, settings);
      const after = await getVocabularyById(itemId);
      if (!after) return;
      if (enrichResult.ok) {
        const merged = mergeEnrichmentIntoItem(after, enrichResult.value, settings);
        await upsertManyVocabulary([merged]);
      } else {
        await upsertManyVocabulary([
          {
            ...after,
            enrichmentStatus: 'failed',
            enrichmentError: enrichResult.error.message,
          },
        ]);
      }
    }
    current = (await getVocabularyById(itemId))!;
    if (!current) return;
    apiKey = await getOpenAiApiKey();
  }

  if (current.imageStatus !== 'pending') return;

  if (!apiKey) {
    await upsertManyVocabulary([
      {
        ...current,
        imageStatus: 'failed',
        imageError: 'No OpenAI API key',
      },
    ]);
    return;
  }

  if (current.imageStatus === 'pending' && hasNonRejectedGeneratedImages(current)) {
    await upsertManyVocabulary([
      {
        ...current,
        imageStatus: 'success',
        imagesGeneratedAt: current.imagesGeneratedAt ?? new Date().toISOString(),
        imageError: undefined,
      },
    ]);
    return;
  }

  const force = !settings.automaticImageGeneration;

  const beforeGen = await getVocabularyById(itemId);
  if (!beforeGen) return;

  const imgResult = await generateVocabularyImages(beforeGen, settings, { force });

  const latest = await getVocabularyById(itemId);
  if (!latest) return;

  if (imgResult.ok) {
    const { images, partial } = imgResult.value;
    const hasVisual = images.some((i) => !i.rejected && i.uri.length > 0);
    if (!hasVisual) {
      await upsertManyVocabulary([
        {
          ...latest,
          imageStatus: 'failed',
          imageError: 'No images produced',
        },
      ]);
      return;
    }
    const firstGen = images.findIndex((i) => !i.rejected && i.source === 'generated');
    const primaryImageIndex = firstGen >= 0 ? firstGen : 0;
    await upsertManyVocabulary([
      {
        ...latest,
        images,
        primaryImageIndex,
        imageStatus: partial ? 'partial' : 'success',
        imageError: undefined,
        imagesGeneratedAt: new Date().toISOString(),
      },
    ]);
  } else {
    await upsertManyVocabulary([
      {
        ...latest,
        imageStatus: 'failed',
        imageError: imgResult.error.message,
      },
    ]);
  }
}
