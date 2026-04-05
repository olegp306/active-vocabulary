import { getPrimarySentence } from '@/src/domain/vocabularyEntryHelpers';
import type { VocabularyItem } from '@/src/domain/vocabularyItem';
import { nanoid } from '@/src/lib/id';
import type { UserSettings } from '@/src/domain/userSettings';
import type { VocabularyEnrichmentPayload } from '@/src/services/ai/types';

/**
 * True when the card still lacks key learner-facing content after merge.
 */
function mergedCardLooksPartial(item: VocabularyItem, payload: VocabularyEnrichmentPayload): boolean {
  const meaning = payload.shortMeaning.trim();
  const example = getPrimarySentence(item).trim();
  const gloss = item.translation.trim();
  if (!meaning && !gloss) return true;
  if (!example) return true;
  return false;
}

/**
 * Applies validated enrichment onto display fields.
 * Preserves user-edited fields via flags and non-empty manual text where appropriate.
 * Respects `automaticPhraseGeneration` for phrase/collocation.
 */
export function mergeEnrichmentIntoItem(
  item: VocabularyItem,
  payload: VocabularyEnrichmentPayload,
  settings: UserSettings
): VocabularyItem {
  const now = new Date().toISOString();

  const userLockedTranslation = Boolean(item.userEditedTranslation) || item.translation.trim().length > 0;
  const userLockedSentence = Boolean(item.userEditedSentence) || getPrimarySentence(item).trim().length > 0;
  const userLockedPhrase = Boolean(item.userEditedPhrase);

  const phraseFromAi = settings.automaticPhraseGeneration
    ? payload.commonPhraseOrCollocation.trim() || item.phrase
    : item.phrase;

  const nextPhrase = userLockedPhrase ? item.phrase : phraseFromAi;

  const primaryBefore = getPrimarySentence(item);
  const nextSentence = userLockedSentence
    ? primaryBefore
    : payload.exampleSentence.trim() || primaryBefore;

  const translationFromUser = userLockedTranslation;
  const nextTranslation = translationFromUser
    ? item.translation
    : payload.translation.trim() || item.translation;

  const nextWord = payload.normalizedWord.trim() || item.word;

  const highlightBase = item.examples[0]?.highlightedText ?? (item.phrase.trim() || item.word.trim());
  let examples = item.examples;
  if (examples.length > 0) {
    const first = examples[0]!;
    examples = [
      {
        ...first,
        sentence: userLockedSentence ? first.sentence : nextSentence,
        highlightedText: first.highlightedText.trim().length > 0 ? first.highlightedText : highlightBase,
      },
      ...examples.slice(1),
    ];
  } else if (nextSentence.trim().length > 0) {
    examples = [
      {
        id: nanoid(),
        sentence: nextSentence.trim(),
        highlightedText: highlightBase,
        createdAt: Date.now(),
      },
    ];
  }

  const enrichment: VocabularyEnrichmentPayload = {
    ...payload,
    usageNote: payload.usageNote,
  };

  const next: VocabularyItem = {
    ...item,
    word: nextWord,
    phrase: nextPhrase,
    sentence: examples[0]?.sentence ?? nextSentence,
    examples,
    translation: nextTranslation,
    enrichment,
    enrichmentError: undefined,
    enrichedAt: now,
  };

  const partial = mergedCardLooksPartial(next, payload);
  return {
    ...next,
    enrichmentStatus: partial ? 'partial' : 'success',
  };
}
