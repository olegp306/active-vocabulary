import * as Speech from 'expo-speech';

/** Default voice for English learning content (IETF BCP 47). */
const DEFAULT_LANGUAGE = 'en-US';

/**
 * Normalizes user setting; `expo-speech` uses 1.0 as normal rate.
 */
export function clampSpeechRate(rate: number): number {
  if (!Number.isFinite(rate)) return 1;
  return Math.min(1.5, Math.max(0.5, rate));
}

function normalizedText(text: string | undefined | null): string | null {
  if (text == null) return null;
  const t = String(text).trim();
  return t.length > 0 ? t : null;
}

/**
 * Speaks non-empty text after stopping any current speech. No-ops on empty/whitespace.
 */
export function speakVocabularyText(
  text: string | undefined | null,
  speechRate: number
): void {
  const t = normalizedText(text);
  if (!t) return;
  const rate = clampSpeechRate(speechRate);
  void Speech.stop().then(() => {
    Speech.speak(t, {
      rate,
      language: DEFAULT_LANGUAGE,
    });
  });
}

export async function stopVocabularySpeech(): Promise<void> {
  await Speech.stop();
}
