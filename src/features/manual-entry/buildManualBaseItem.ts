import { INITIAL_REVIEW_STAGE, initialNextReviewAt } from '@/src/domain/reviewDefaults';
import type { ImageLifecycleStatus, VocabularyItem } from '@/src/domain/vocabularyItem';
import { nanoid } from '@/src/lib/id';

export function buildManualBaseItem(params: {
  id: string;
  word: string;
  sentence: string;
  translation: string;
  bookTitle?: string;
  pageNumber?: number;
  nowMs: number;
  /** When false, images are not queued until the user retries from the card. */
  imageStatus?: ImageLifecycleStatus;
}): VocabularyItem {
  const translation = params.translation.trim();
  const sentence = params.sentence.trim();
  const word = params.word.trim();
  const examples =
    sentence.length > 0
      ? [
          {
            id: nanoid(),
            sentence,
            highlightedText: word,
            createdAt: params.nowMs,
          },
        ]
      : [];
  return {
    id: params.id,
    word,
    phrase: '',
    sentence: examples[0]?.sentence ?? sentence,
    examples,
    translation,
    images: [],
    primaryImageIndex: 0,
    createdAt: new Date(params.nowMs).toISOString(),
    nextReviewAt: initialNextReviewAt(params.nowMs),
    reviewStage: INITIAL_REVIEW_STAGE,
    creationSource: 'manual',
    bookTitle: params.bookTitle?.trim() || undefined,
    pageNumber:
      params.pageNumber !== undefined && Number.isFinite(params.pageNumber)
        ? Math.max(0, Math.floor(params.pageNumber))
        : undefined,
    enrichmentStatus: 'pending',
    imageStatus: params.imageStatus ?? 'pending',
    userEditedTranslation: translation.length > 0,
    userEditedSentence: sentence.length > 0,
  };
}
