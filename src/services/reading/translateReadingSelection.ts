import { getOpenAiApiKey } from '@/src/services/ai/apiKey';

/**
 * Translates one or more English selections (word or phrase) for inline reading preview.
 * Uses Russian as the learner target language (matches typical card enrichment).
 */
export async function translateReadingSelections(
  englishTexts: string[],
): Promise<{ ok: true; translations: string[] } | { ok: false; message: string }> {
  const trimmed = englishTexts.map((t) => t.trim()).filter((t) => t.length > 0);
  if (trimmed.length === 0) {
    return { ok: true, translations: [] };
  }

  const apiKey = await getOpenAiApiKey();
  if (!apiKey) {
    return { ok: false, message: 'Add an OpenAI API key in Settings to see translations.' };
  }

  const system = `You translate English vocabulary for a learner into Russian.
Return ONLY valid JSON: { "translations": string[] }
Rules:
- Same length and order as the input items.
- Each string is the Russian translation only (no quotes, no extra words).
- For multi-word spans (phrases, collocations, idioms, sentence fragments), produce one natural Russian equivalent for the whole selected span. Prefer phrase-level meaning over word-by-word glosses when the English is clearly idiomatic or compositional.
- When the user selected adjacent words together, treat each line as a single translation unit.`;

  const user =
    trimmed.length === 1
      ? `Translate this English to Russian:\n${trimmed[0]}`
      : `Translate each English line to Russian in order (JSON array "translations"):\n${trimmed.map((t, i) => `${i + 1}. ${t}`).join('\n')}`;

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
        max_tokens: 400,
        temperature: 0.2,
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: user },
        ],
      }),
    });
  } catch {
    return { ok: false, message: 'Network error while translating.' };
  }

  if (!res.ok) {
    const t = await res.text();
    return { ok: false, message: `Translation failed (${res.status}): ${t.slice(0, 120)}` };
  }

  let data: unknown;
  try {
    data = await res.json();
  } catch {
    return { ok: false, message: 'Invalid response from translator.' };
  }

  const content =
    typeof data === 'object' && data !== null && 'choices' in data
      ? (data as { choices?: { message?: { content?: string } }[] }).choices?.[0]?.message?.content
      : undefined;

  if (typeof content !== 'string') {
    return { ok: false, message: 'No translation content.' };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(content) as unknown;
  } catch {
    return { ok: false, message: 'Could not parse translation JSON.' };
  }

  if (!parsed || typeof parsed !== 'object' || !Array.isArray((parsed as { translations?: unknown }).translations)) {
    return { ok: false, message: 'Unexpected translation shape.' };
  }

  const arr = (parsed as { translations: unknown[] }).translations;
  const translations = arr.map((x) => (typeof x === 'string' ? x.trim() : ''));
  while (translations.length < trimmed.length) translations.push('');
  return { ok: true, translations: translations.slice(0, trimmed.length) };
}
