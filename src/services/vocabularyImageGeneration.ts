import type { VocabularyImage } from '@/src/domain/vocabularyItem';
import { MAX_VOCABULARY_IMAGES } from '@/src/domain/vocabularyItem';
import { clampImagesArray } from '@/src/domain/vocabularyImages';
import { nanoid } from '@/src/lib/id';

/**
 * Input for a future real image API. Keep this stable so a production service can swap in
 * without changing call sites.
 */
export type BuildInitialImagesParams = {
  vocabularyItemId: string;
  word: string;
  phrase: string;
  /** Page photo from import flow. */
  sourcePageUri: string;
};

/**
 * Pluggable image pipeline: mock uses network placeholder URIs; replace with file writes + job ids later.
 */
export interface VocabularyImageGenerationService {
  buildInitialImages(params: BuildInitialImagesParams): Promise<VocabularyImage[]>;
}

/**
 * Mock: first image is the imported page; remaining slots use deterministic placeholder URLs.
 * Swap `VocabularyImageGenerationService` implementation to call your generator API.
 */
export const mockVocabularyImageGenerationService: VocabularyImageGenerationService = {
  async buildInitialImages(params: BuildInitialImagesParams): Promise<VocabularyImage[]> {
    const seed = encodeURIComponent(`${params.vocabularyItemId}-${params.word}`.slice(0, 48));
    const out: VocabularyImage[] = [
      {
        id: nanoid(),
        uri: params.sourcePageUri,
        rejected: false,
        source: 'import',
      },
    ];
    const extra = MAX_VOCABULARY_IMAGES - out.length;
    for (let i = 0; i < extra; i++) {
      out.push({
        id: nanoid(),
        uri: `https://picsum.photos/seed/${seed}-${i}/400/280`,
        rejected: false,
        source: 'generated',
      });
    }
    return clampImagesArray(out);
  },
};
