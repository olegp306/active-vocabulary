import { buildManualBaseItem } from '@/src/features/manual-entry/buildManualBaseItem';
import type { UserSettings } from '@/src/domain/userSettings';
import type { VocabularyItem } from '@/src/domain/vocabularyItem';
import type { SelectionCandidate } from '@/src/services/selection/buildSelectionCandidates';
import { nanoid } from '@/src/lib/id';

/**
 * Builds local vocabulary rows from user tap selections; enrichment pipeline runs post-save.
 */
export function vocabularyItemsFromSelectionCandidates(
  candidates: SelectionCandidate[],
  settings: UserSettings,
  nowMs: number,
): VocabularyItem[] {
  return candidates.map((c) => {
    const isPhrase = c.kind === 'phrase';
    const id = nanoid();
    const base = buildManualBaseItem({
      id,
      word: isPhrase ? '' : c.text,
      sentence: c.sentenceContext,
      translation: '',
      pageNumber: c.pageIndex + 1,
      nowMs,
      imageStatus: settings.automaticImageGeneration ? 'pending' : 'idle',
    });
    const highlight = c.text.trim();
    const examples =
      c.sentenceContext.trim().length > 0
        ? [
            {
              id: nanoid(),
              sentence: c.sentenceContext.trim(),
              highlightedText: highlight,
              createdAt: nowMs,
            },
          ]
        : [];
    return {
      ...base,
      word: isPhrase ? '' : c.text,
      phrase: isPhrase ? c.text : '',
      examples,
      sentence: examples[0]?.sentence ?? base.sentence,
      images: [
        {
          id: nanoid(),
          uri: c.pageImageUri,
          rejected: false,
          source: 'import' as const,
        },
      ],
      primaryImageIndex: 0,
      creationSource: 'import' as const,
    };
  });
}
