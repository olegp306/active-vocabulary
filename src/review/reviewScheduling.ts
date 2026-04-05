import type { ReviewOutcome } from '@/src/domain/reviewHistory';

/**
 * Computes the next `reviewStage` and `nextReviewAt` after a single answer.
 *
 * Rules (easy to tweak):
 * - **Know**: move one step up the ladder (capped at the top step). Schedule after `intervals[newStage]`.
 * - **Hard**: keep the same stage; schedule sooner — half of the current step’s interval, never below the first step.
 * - **Don’t know**: reset to stage 0; schedule after `intervals[0]`.
 */
export function computeNextReviewState(
  intervalsMs: readonly number[],
  nowMs: number,
  stageBefore: number,
  outcome: ReviewOutcome
): { reviewStage: number; nextReviewAtIso: string } {
  if (intervalsMs.length === 0) {
    throw new Error('reviewIntervalsMs must not be empty');
  }

  const n = intervalsMs.length;
  const clampStage = (s: number) => Math.min(Math.max(0, s), n - 1);
  const stage = clampStage(stageBefore);

  switch (outcome) {
    case 'know': {
      const newStage = clampStage(stage + 1);
      const delayMs = intervalsMs[newStage] ?? intervalsMs[n - 1];
      return {
        reviewStage: newStage,
        nextReviewAtIso: new Date(nowMs + delayMs).toISOString(),
      };
    }
    case 'hard': {
      const idx = stage;
      const currentMs = intervalsMs[idx] ?? intervalsMs[0];
      const halfMs = Math.max(intervalsMs[0], Math.floor(currentMs / 2));
      return {
        reviewStage: stage,
        nextReviewAtIso: new Date(nowMs + halfMs).toISOString(),
      };
    }
    case 'dont_know': {
      const delayMs = intervalsMs[0];
      return {
        reviewStage: 0,
        nextReviewAtIso: new Date(nowMs + delayMs).toISOString(),
      };
    }
  }
}
