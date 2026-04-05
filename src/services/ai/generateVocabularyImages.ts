import * as FileSystem from 'expo-file-system/legacy';

import { hasNonRejectedGeneratedImages } from '@/src/domain/vocabularyLifecycle';
import type { VocabularyItem } from '@/src/domain/vocabularyItem';
import { MAX_VOCABULARY_IMAGES, type VocabularyImage } from '@/src/domain/vocabularyItem';
import { clampImagesArray } from '@/src/domain/vocabularyImages';
import type { UserSettings } from '@/src/domain/userSettings';
import { err, ok, type Result } from '@/src/lib/result';
import { getOpenAiApiKey } from '@/src/services/ai/apiKey';
import { nanoid } from '@/src/lib/id';

const DALLE_MODEL = 'dall-e-2';
const DALLE_SIZE = '256x256';

export type VocabularyImageGenerationResult = {
  images: VocabularyImage[];
  /** True when fewer images were produced than requested (or some steps failed). */
  partial: boolean;
};

/**
 * Generates up to `settings.maxImagesPerCard` images (DALL·E 2 @ 256²).
 * Appends to existing non-rejected images (e.g. import photo), clamps to {@link MAX_VOCABULARY_IMAGES}.
 * With `force: false`, skips API calls when usable generated images already exist.
 */
export async function generateVocabularyImages(
  item: VocabularyItem,
  settings: UserSettings,
  options?: { force?: boolean }
): Promise<Result<VocabularyImageGenerationResult, Error>> {
  if (!settings.automaticImageGeneration && !options?.force) {
    return ok({ images: item.images, partial: false });
  }

  const apiKey = await getOpenAiApiKey();
  if (!apiKey) {
    return err(new Error('No OpenAI API key for image generation'));
  }

  if (!FileSystem.documentDirectory) {
    return err(new Error('Local file storage is not available on this platform'));
  }

  if (hasNonRejectedGeneratedImages(item) && !options?.force) {
    return ok({ images: item.images, partial: false });
  }

  const maxGen = Math.min(settings.maxImagesPerCard, MAX_VOCABULARY_IMAGES);
  const promptsFromEnrichment = item.enrichment?.imagePrompts ?? [];
  const prompts: string[] = [];
  if (promptsFromEnrichment.length > 0) {
    for (let i = 0; i < Math.min(maxGen, promptsFromEnrichment.length); i++) {
      prompts.push(promptsFromEnrichment[i]!);
    }
  } else {
    for (let i = 0; i < maxGen; i++) {
      prompts.push(
        `Simple flashcard illustration for the English word or phrase "${item.word}". Variation ${i + 1}. No letters or text in the image.`
      );
    }
  }

  const baseDir = `${FileSystem.documentDirectory ?? ''}vocabulary-images/${item.id}`;
  await FileSystem.makeDirectoryAsync(baseDir, { intermediates: true }).catch(() => undefined);

  const generated: VocabularyImage[] = [];
  let anyApiFailure = false;

  for (const prompt of prompts) {
    let res: Response;
    try {
      res = await fetch('https://api.openai.com/v1/images/generations', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model: DALLE_MODEL,
          prompt: prompt.slice(0, 1000),
          n: 1,
          size: DALLE_SIZE,
        }),
      });
    } catch {
      anyApiFailure = true;
      continue;
    }

    if (!res.ok) {
      anyApiFailure = true;
      continue;
    }

    let data: { data?: { url?: string }[] };
    try {
      data = (await res.json()) as { data?: { url?: string }[] };
    } catch {
      anyApiFailure = true;
      continue;
    }

    const url = data.data?.[0]?.url;
    if (!url) {
      anyApiFailure = true;
      continue;
    }

    const path = `${baseDir}/${nanoid()}.png`;
    try {
      await FileSystem.downloadAsync(url, path);
    } catch {
      anyApiFailure = true;
      continue;
    }

    generated.push({
      id: nanoid(),
      uri: path,
      rejected: false,
      source: 'generated',
    });
  }

  const keepExisting = item.images.filter((img) => img.uri.length > 0);
  const importImages = keepExisting.filter((img) => img.source === 'import');
  const otherExisting = keepExisting.filter((img) => img.source !== 'import');
  const combined = clampImagesArray([...generated, ...otherExisting, ...importImages]);

  const partial = anyApiFailure || generated.length < prompts.length || generated.length < maxGen;

  if (generated.length === 0 && !keepExisting.some((i) => i.source === 'import')) {
    return err(new Error('Image generation produced no images'));
  }

  if (generated.length === 0 && keepExisting.length > 0) {
    return ok({ images: combined, partial: true });
  }

  return ok({ images: combined, partial });
}
