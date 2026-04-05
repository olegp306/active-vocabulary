import { getPrimarySentence, getWordOrPhraseForEnrichment } from '@/src/domain/vocabularyEntryHelpers';
import type { VocabularyItem } from '@/src/domain/vocabularyItem';
import type { UserSettings } from '@/src/domain/userSettings';
import { err, ok, type Result } from '@/src/lib/result';
import { getOpenAiApiKey } from '@/src/services/ai/apiKey';
import { buildEnrichmentUserPayload, ENRICHMENT_SYSTEM_PROMPT } from '@/src/services/ai/prompts';
import { parseVocabularyEnrichmentPayload } from '@/src/services/ai/schemas';
import type { VocabularyEnrichmentPayload } from '@/src/services/ai/types';

/**
 * Calls OpenAI chat completions with JSON mode. Returns validated payload or error.
 * Does not persist; caller merges and saves.
 */
export async function enrichVocabularyItem(
  item: VocabularyItem,
  settings: UserSettings
): Promise<Result<VocabularyEnrichmentPayload, Error>> {
  const apiKey = await getOpenAiApiKey();
  if (!apiKey) {
    return err(new Error('No OpenAI API key configured'));
  }

  const userContent = buildEnrichmentUserPayload({
    wordOrPhrase: getWordOrPhraseForEnrichment(item),
    sentenceContext: getPrimarySentence(item),
    translationHint: item.translation,
    bookTitle: item.bookTitle,
    pageNumber: item.pageNumber,
    creationSource: item.creationSource,
    automaticPhraseGeneration: settings.automaticPhraseGeneration,
  });

  let res: Response;
  try {
    res = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: 'gpt-4o-mini',
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: ENRICHMENT_SYSTEM_PROMPT },
          { role: 'user', content: userContent },
        ],
        temperature: 0.4,
      }),
    });
  } catch (e) {
    return err(e instanceof Error ? e : new Error(String(e)));
  }

  if (!res.ok) {
    const text = await res.text();
    return err(new Error(`OpenAI chat ${res.status}: ${text.slice(0, 240)}`));
  }

  let data: unknown;
  try {
    data = await res.json();
  } catch (e) {
    return err(e instanceof Error ? e : new Error('Invalid JSON from OpenAI'));
  }

  const content =
    typeof data === 'object' && data !== null && 'choices' in data
      ? (data as { choices?: { message?: { content?: string } }[] }).choices?.[0]?.message?.content
      : undefined;

  if (typeof content !== 'string') {
    return err(new Error('Missing message content from OpenAI'));
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(content) as unknown;
  } catch {
    return err(new Error('Enrichment response was not valid JSON'));
  }

  const validated = parseVocabularyEnrichmentPayload(parsed);
  if (!validated) {
    return err(new Error('Enrichment JSON failed schema validation'));
  }

  return ok(validated);
}
