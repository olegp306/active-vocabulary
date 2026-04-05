import type { VocabularyEnrichmentPayload } from '@/src/services/ai/types';

function isNonEmptyString(x: unknown): x is string {
  return typeof x === 'string' && x.trim().length > 0;
}

function isString(x: unknown): x is string {
  return typeof x === 'string';
}

function isStringArray(x: unknown, maxLen: number): x is string[] {
  if (!Array.isArray(x)) return false;
  return x.length <= maxLen && x.every((e) => typeof e === 'string');
}

/**
 * Validates and normalizes parsed JSON from the model. Returns null if invalid.
 */
export function parseVocabularyEnrichmentPayload(raw: unknown): VocabularyEnrichmentPayload | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;

  const normalizedWord = o.normalizedWord;
  const translation = o.translation;
  const transcription = o.transcription;
  const partOfSpeech = o.partOfSpeech;
  const commonPhraseOrCollocation = o.commonPhraseOrCollocation;
  const exampleSentence = o.exampleSentence;
  const shortMeaning = o.shortMeaning;
  const usageNote = o.usageNote;
  const imagePrompts = o.imagePrompts;

  if (!isNonEmptyString(normalizedWord)) return null;
  if (!isString(translation)) return null;
  if (!isString(transcription)) return null;
  if (!isString(partOfSpeech)) return null;
  if (!isString(commonPhraseOrCollocation)) return null;
  if (!isString(exampleSentence)) return null;
  if (!isString(shortMeaning)) return null;
  if (usageNote !== undefined && typeof usageNote !== 'string') return null;
  if (!isStringArray(imagePrompts, 5)) return null;

  const prompts = imagePrompts.map((s) => s.trim()).filter((s) => s.length > 0).slice(0, 5);

  return {
    normalizedWord: normalizedWord.trim(),
    translation: translation.trim(),
    transcription: transcription.trim(),
    partOfSpeech: partOfSpeech.trim(),
    commonPhraseOrCollocation: commonPhraseOrCollocation.trim(),
    exampleSentence: exampleSentence.trim(),
    shortMeaning: shortMeaning.trim(),
    usageNote: typeof usageNote === 'string' && usageNote.trim().length > 0 ? usageNote.trim() : undefined,
    imagePrompts: prompts,
  };
}
