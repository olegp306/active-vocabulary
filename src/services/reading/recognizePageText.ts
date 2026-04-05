import { prepareVisionImageForOpenAi } from '@/src/services/extraction/prepareVisionImage';
import { getOpenAiApiKey } from '@/src/services/ai/apiKey';

const TRANSCRIBE_PROMPT = `You transcribe English text from a photo of a printed book page.

Return ONLY valid JSON (no markdown) with this exact shape:
{ "rawText": string }

Rules:
- rawText: all readable English text in natural reading order. Use line breaks between paragraphs where visible.
- If no readable text, return rawText: "".
`;

/**
 * Vision-only transcription for reading flow (no candidate extraction).
 */
export async function recognizePageText(
  imageUri: string,
): Promise<{ ok: true; rawText: string } | { ok: false; message: string }> {
  const apiKey = await getOpenAiApiKey();
  if (!apiKey) {
    return { ok: false, message: 'Add an OpenAI API key in Settings to recognize text.' };
  }

  const prepared = await prepareVisionImageForOpenAi(imageUri);
  if (!prepared.ok) {
    return { ok: false, message: prepared.message };
  }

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
        max_tokens: 4096,
        temperature: 0.1,
        messages: [
          { role: 'system', content: TRANSCRIBE_PROMPT },
          {
            role: 'user',
            content: [
              { type: 'text', text: 'Transcribe this page.' },
              { type: 'image_url', image_url: { url: prepared.value.dataUrl, detail: 'low' } },
            ],
          },
        ],
      }),
    });
  } catch {
    return { ok: false, message: 'Network error while contacting OpenAI.' };
  }

  if (!res.ok) {
    const t = await res.text();
    return { ok: false, message: `OpenAI error ${res.status}: ${t.slice(0, 200)}` };
  }

  let data: unknown;
  try {
    data = await res.json();
  } catch {
    return { ok: false, message: 'Invalid response from OpenAI.' };
  }

  const content =
    typeof data === 'object' && data !== null && 'choices' in data
      ? (data as { choices?: { message?: { content?: string } }[] }).choices?.[0]?.message?.content
      : undefined;

  if (typeof content !== 'string') {
    return { ok: false, message: 'Missing transcription from the model.' };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(content) as unknown;
  } catch {
    return { ok: false, message: 'The model did not return valid JSON.' };
  }

  if (!parsed || typeof parsed !== 'object' || typeof (parsed as { rawText?: unknown }).rawText !== 'string') {
    return { ok: false, message: 'Transcription JSON was invalid.' };
  }

  return { ok: true, rawText: (parsed as { rawText: string }).rawText };
}
