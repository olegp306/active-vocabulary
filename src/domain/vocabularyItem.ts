import type { VocabularyEnrichmentPayload } from '@/src/services/ai/types';

/** Aligns with spaced-repetition ladder index (0 after first save). */
export type ReviewStage = number;

/** Provenance for future real image generation vs import. */
export type VocabularyImageSource = 'import' | 'generated';

/**
 * One image slot on a card (max {@link MAX_VOCABULARY_IMAGES} per item).
 */
export interface VocabularyImage {
  id: string;
  uri: string;
  /** User tapped “Image does not fit” — hidden from rotation until a future reset/sync. */
  rejected: boolean;
  source: VocabularyImageSource;
  /** Optional hook for async generation jobs. */
  generationJobId?: string;
}

export const MAX_VOCABULARY_IMAGES = 5;

export type CreationSource = 'manual' | 'import';

/** AI enrichment lifecycle (post-save). */
export type EnrichmentLifecycleStatus = 'idle' | 'pending' | 'success' | 'partial' | 'failed';

/** Image generation lifecycle (post-save). */
export type ImageLifecycleStatus = 'idle' | 'pending' | 'success' | 'partial' | 'failed';

/** One usage context for a saved word or phrase (newest first in storage). */
export interface VocabularyExample {
  id: string;
  sentence: string;
  /** Surface form as selected (word or phrase); highlighted inside `sentence` in UI. */
  highlightedText: string;
  createdAt: number;
}

export interface VocabularyItem {
  id: string;
  word: string;
  phrase: string;
  /** Kept in sync with `examples[0]?.sentence` for legacy call sites. */
  sentence: string;
  /** Usage contexts; newest appears first. */
  examples: VocabularyExample[];
  translation: string;
  /** Up to {@link MAX_VOCABULARY_IMAGES}; canonical image data for the card. */
  images: VocabularyImage[];
  /** Index into `images` for the primary slot (0-based). */
  primaryImageIndex: number;
  createdAt: string;
  nextReviewAt: string;
  reviewStage: ReviewStage;

  creationSource: CreationSource;
  /** Optional bibliographic context from manual entry or import metadata. */
  bookTitle?: string;
  pageNumber?: number;

  enrichmentStatus: EnrichmentLifecycleStatus;
  enrichmentError?: string;
  /** Populated after successful AI enrichment (validated JSON). */
  enrichment?: VocabularyEnrichmentPayload;
  /** ISO timestamp when enrichment last completed successfully (success or partial). */
  enrichedAt?: string;

  imageStatus: ImageLifecycleStatus;
  imageError?: string;
  /** ISO timestamp when image generation last completed successfully (success or partial). */
  imagesGeneratedAt?: string;

  /**
   * When true, async enrichment must not overwrite these fields (user-provided or edited).
   */
  userEditedTranslation?: boolean;
  userEditedPhrase?: boolean;
  userEditedSentence?: boolean;
}
