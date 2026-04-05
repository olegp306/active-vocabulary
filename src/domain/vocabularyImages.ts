import type { VocabularyImage, VocabularyItem } from '@/src/domain/vocabularyItem';
import { MAX_VOCABULARY_IMAGES } from '@/src/domain/vocabularyItem';

export function getVisibleImages(item: VocabularyItem): VocabularyImage[] {
  return item.images.filter((img) => !img.rejected);
}

/**
 * Carousel order: AI-generated images first; original page photo (`import`) last as reference.
 * If there are no generated images, non-rejected images stay in storage order (typically import only).
 */
export function getCarouselDisplayImages(item: VocabularyItem): VocabularyImage[] {
  const visible = getVisibleImages(item);
  const generated = visible.filter((img) => img.source === 'generated');
  const imports = visible.filter((img) => img.source === 'import');
  if (generated.length === 0) {
    return visible;
  }
  return [...generated, ...imports];
}

/** Safe primary index: first non-rejected in array order, or 0. */
export function resolvePrimaryIndex(item: VocabularyItem): number {
  const { images, primaryImageIndex } = item;
  if (images.length === 0) return 0;
  if (
    primaryImageIndex >= 0 &&
    primaryImageIndex < images.length &&
    !images[primaryImageIndex]!.rejected
  ) {
    return primaryImageIndex;
  }
  const first = images.findIndex((img) => !img.rejected);
  return first >= 0 ? first : 0;
}

/**
 * Mark one image rejected; if it was primary, move primary to the next non-rejected slot.
 */
export function rejectImageById(item: VocabularyItem, imageId: string): VocabularyItem {
  const images = item.images.map((img) =>
    img.id === imageId ? { ...img, rejected: true } : img
  );
  let primaryImageIndex = item.primaryImageIndex;
  if (!images[primaryImageIndex] || images[primaryImageIndex]!.rejected) {
    const next = images.findIndex((img) => !img.rejected);
    primaryImageIndex = next >= 0 ? next : 0;
  }
  return { ...item, images, primaryImageIndex };
}

/** Next slot in `visible` (wrap). */
export function nextVisibleSlot(currentSlot: number, visibleCount: number): number {
  if (visibleCount <= 0) return 0;
  return (currentSlot + 1) % visibleCount;
}

/** Index in `visible` list for the item’s primary image, or 0. */
export function visibleSlotForPrimary(item: VocabularyItem): number {
  const visible = getVisibleImages(item);
  if (visible.length === 0) return 0;
  const primaryIdx = resolvePrimaryIndex(item);
  const primaryId = item.images[primaryIdx]?.id;
  if (!primaryId) return 0;
  const v = visible.findIndex((img) => img.id === primaryId);
  return v >= 0 ? v : 0;
}

export function clampImagesArray(images: VocabularyImage[]): VocabularyImage[] {
  return images.slice(0, MAX_VOCABULARY_IMAGES);
}
