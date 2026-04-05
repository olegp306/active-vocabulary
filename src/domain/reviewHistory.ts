export type ReviewOutcome = 'know' | 'hard' | 'dont_know';

/**
 * One review attempt in the session log. Append-only for local analytics / future sync.
 */
export interface ReviewHistoryEntry {
  id: string;
  vocabularyItemId: string;
  /** When the user tapped an outcome. */
  reviewedAt: string;
  outcome: ReviewOutcome;
  reviewStageBefore: number;
  reviewStageAfter: number;
  nextReviewAtBefore: string;
  nextReviewAtAfter: string;
}
