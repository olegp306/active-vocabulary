import { nanoid } from '@/src/lib/id';

import type { ExtractionCandidateItem } from '@/src/services/extraction/types';

export type ReviewEditableRow = {
  id: string;
  selected: boolean;
  type: 'word' | 'phrase';
  /** Main term to study. */
  text: string;
  sentenceContext: string;
  translation: string;
  confidence?: number;
  isLikelyUnderlined?: boolean;
  underlineConfidence?: number;
  sourceMethod?: string;
  /** When set, overrides detected underline signal for this row. */
  userUnderlineOverride?: boolean | null;
};

export function candidatesToReviewRows(items: ExtractionCandidateItem[]): ReviewEditableRow[] {
  return items.map((c) => ({
    id: c.id,
    selected: true,
    type: c.type,
    text: c.text,
    sentenceContext: c.sentenceContext,
    translation: '',
    confidence: c.confidence,
    isLikelyUnderlined: c.isLikelyUnderlined,
    underlineConfidence: c.underlineConfidence,
    sourceMethod: c.sourceMethod,
    userUnderlineOverride: null,
  }));
}

export function createManualRow(): ReviewEditableRow {
  return {
    id: nanoid(),
    selected: true,
    type: 'word',
    text: '',
    sentenceContext: '',
    translation: '',
    sourceMethod: 'manual',
    underlineConfidence: 0,
    isLikelyUnderlined: false,
    userUnderlineOverride: null,
  };
}
