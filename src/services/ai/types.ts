/**
 * Strict shape returned by the enrichment model (JSON).
 * Stored on {@link import('@/src/domain/vocabularyItem').VocabularyItem} after validation.
 */
export type VocabularyEnrichmentPayload = {
  normalizedWord: string;
  translation: string;
  /** IPA or similar; may be empty */
  transcription: string;
  partOfSpeech: string;
  commonPhraseOrCollocation: string;
  exampleSentence: string;
  shortMeaning: string;
  /** Optional learner note (register, nuance, etc.) */
  usageNote?: string;
  /** Up to max from settings; may be shorter if model omits prompts */
  imagePrompts: string[];
};
