import type { VocabularyItem } from '@/src/domain/vocabularyItem';

/** Non-rejected generated images with a local URI. */
export function hasNonRejectedGeneratedImages(item: VocabularyItem): boolean {
  return item.images.some((i) => i.source === 'generated' && !i.rejected && i.uri.length > 0);
}

export function isEnrichmentBusy(item: VocabularyItem): boolean {
  return item.enrichmentStatus === 'pending';
}

export function isImageGenerationBusy(item: VocabularyItem): boolean {
  return item.imageStatus === 'pending';
}

export function isPostCreatePipelineBusy(item: VocabularyItem): boolean {
  return isEnrichmentBusy(item) || isImageGenerationBusy(item);
}
