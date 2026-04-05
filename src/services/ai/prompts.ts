/**
 * Centralized prompts for OpenAI enrichment. Tune here without touching call sites.
 */

export const ENRICHMENT_SYSTEM_PROMPT = `You are a vocabulary assistant for English learners whose native language may be Russian.
Return ONLY valid JSON matching this exact shape (no markdown fences):
{
  "normalizedWord": string,
  "translation": string,
  "transcription": string,
  "partOfSpeech": string,
  "commonPhraseOrCollocation": string,
  "exampleSentence": string,
  "shortMeaning": string,
  "usageNote": string,
  "imagePrompts": string[]
}
Rules:
- normalizedWord: clean headword or phrase in English.
- translation: concise Russian gloss (or English if unclear); may be empty only if shortMeaning fully covers the sense.
- transcription: IPA for the headword if practical, else empty string.
- partOfSpeech: e.g. noun, verb, phrase.
- commonPhraseOrCollocation: one useful collocation; use empty string if the client disables phrase suggestions or if redundant.
- exampleSentence: one natural English example using the word/phrase.
- shortMeaning: one short English definition.
- usageNote: optional short note (register, nuance, false friends); use empty string if nothing useful.
- imagePrompts: up to 5 short, concrete, safe prompts for illustrating the concept for flashcards (no text in image). Use fewer if unsure.`;

export function buildEnrichmentUserPayload(input: {
  wordOrPhrase: string;
  sentenceContext?: string;
  translationHint?: string;
  bookTitle?: string;
  pageNumber?: number;
  creationSource: 'manual' | 'import';
  automaticPhraseGeneration: boolean;
}): string {
  return JSON.stringify(
    {
      task: 'enrich_vocabulary_item',
      wordOrPhrase: input.wordOrPhrase,
      sentenceContext: input.sentenceContext ?? '',
      translationHint: input.translationHint ?? '',
      bookTitle: input.bookTitle ?? '',
      pageNumber: input.pageNumber ?? null,
      creationSource: input.creationSource,
      automaticPhraseGeneration: input.automaticPhraseGeneration,
    },
    null,
    0
  );
}
