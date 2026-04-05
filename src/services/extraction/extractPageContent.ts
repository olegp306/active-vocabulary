import { refineCandidates, heuristicCandidatesFromRawText } from '@/src/services/extraction/candidateSelection';
import { mergeGeometryAndAiCandidates } from '@/src/services/extraction/mergeGeometryAndAi';
import { parseExtractionJson } from '@/src/services/extraction/parseExtractionResponse';
import { prepareVisionImageForOpenAi } from '@/src/services/extraction/prepareVisionImage';
import { PAGE_EXTRACTION_SYSTEM_PROMPT } from '@/src/services/extraction/prompts';
import { matchLinesToOcrTokens } from '@/src/services/extraction/underlineMatching';
import type {
  ExtractionFailureCode,
  ExtractionPipelineOutcome,
  ExtractionResult,
} from '@/src/services/extraction/types';
import { getOpenAiApiKey } from '@/src/services/ai/apiKey';
import { buildFakeOcrTokensFromText, extractOcrWithBoxes, getImageDimensionsForOcr } from '@/src/services/ocr/ocrWithBoxes';
import {
  detectUnderlineCandidateLines,
  scaleLinesToImageSpace,
  type DetectLinesResult,
} from '@/src/services/vision/detectLines';

function emptyResult(): ExtractionResult {
  return { rawText: '', candidateItems: [] };
}

async function drainLineJob(p: Promise<DetectLinesResult>): Promise<void> {
  await p.catch(() => undefined);
}

/**
 * Reads a local page photo and runs OCR+geometry underline hints, then vision JSON extraction,
 * merges, and ranks. OpenAI remains the primary source for text and candidates; geometry is additive.
 */
export async function extractPageContent(imageUri: string): Promise<ExtractionPipelineOutcome> {
  const apiKey = await getOpenAiApiKey();
  if (!apiKey) {
    return {
      ok: false,
      code: 'NO_API_KEY',
      result: emptyResult(),
      message: 'Add an OpenAI API key in Settings to run automatic extraction.',
    };
  }

  const prepared = await prepareVisionImageForOpenAi(imageUri);
  if (!prepared.ok) {
    return {
      ok: false,
      code: 'READ_IMAGE_FAILED',
      result: emptyResult(),
      message: prepared.message,
    };
  }
  const dataUrl = prepared.value.dataUrl;

  const dims = await getImageDimensionsForOcr(imageUri).catch(() => ({ width: 900, height: 1200 }));

  await extractOcrWithBoxes(imageUri);

  const linePackPromise = detectUnderlineCandidateLines(imageUri);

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
        temperature: 0.2,
        messages: [
          { role: 'system', content: PAGE_EXTRACTION_SYSTEM_PROMPT },
          {
            role: 'user',
            content: [
              { type: 'text', text: 'Analyze this book page photo and produce the JSON structure.' },
              { type: 'image_url', image_url: { url: dataUrl, detail: 'low' } },
            ],
          },
        ],
      }),
    });
  } catch {
    await drainLineJob(linePackPromise);
    return {
      ok: false,
      code: 'NETWORK',
      result: emptyResult(),
      message: 'Network error while contacting OpenAI.',
    };
  }

  if (!res.ok) {
    const t = await res.text();
    await drainLineJob(linePackPromise);
    return {
      ok: false,
      code: 'OPENAI_ERROR',
      result: emptyResult(),
      message: `OpenAI error ${res.status}: ${t.slice(0, 200)}`,
    };
  }

  let data: unknown;
  try {
    data = await res.json();
  } catch {
    await drainLineJob(linePackPromise);
    return {
      ok: false,
      code: 'INVALID_RESPONSE',
      result: emptyResult(),
      message: 'Invalid response from OpenAI.',
    };
  }

  const content =
    typeof data === 'object' && data !== null && 'choices' in data
      ? (data as { choices?: { message?: { content?: string } }[] }).choices?.[0]?.message?.content
      : undefined;

  if (typeof content !== 'string') {
    await drainLineJob(linePackPromise);
    return {
      ok: false,
      code: 'INVALID_RESPONSE',
      result: emptyResult(),
      message: 'Missing JSON content from the model.',
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(content) as unknown;
  } catch {
    await drainLineJob(linePackPromise);
    return {
      ok: false,
      code: 'INVALID_RESPONSE',
      result: emptyResult(),
      message: 'The model did not return valid JSON.',
    };
  }

  const extracted = parseExtractionJson(parsed);
  if (!extracted) {
    await drainLineJob(linePackPromise);
    return {
      ok: false,
      code: 'INVALID_RESPONSE',
      result: emptyResult(),
      message: 'Extraction JSON did not match the expected shape.',
    };
  }

  const linePack = await linePackPromise;
  const scaledLines = scaleLinesToImageSpace(
    linePack.lines,
    linePack.bitmapWidth,
    linePack.bitmapHeight,
    dims.width,
    dims.height,
  );

  const ocrLayout = buildFakeOcrTokensFromText(extracted.rawText, dims.width, dims.height);
  const geoByNorm = matchLinesToOcrTokens(ocrLayout.tokens, scaledLines, dims.width, dims.height);
  const merged = mergeGeometryAndAiCandidates(extracted, geoByNorm, extracted.rawText);

  let usedPartialFallback = false;
  let warningMessage: string | undefined;

  let refined = refineCandidates(merged);

  if (refined.candidateItems.length === 0 && refined.rawText.trim().length > 40) {
    const heur = heuristicCandidatesFromRawText(refined.rawText);
    if (heur.length > 0) {
      refined = refineCandidates({
        rawText: refined.rawText,
        candidateItems: heur,
      });
      usedPartialFallback = true;
      warningMessage =
        'Automatic candidate picking was thin; added simple guesses from the transcribed text. Review and edit.';
    }
  }

  const debugInfo = {
    imageWidth: dims.width,
    imageHeight: dims.height,
    ocrTokens: ocrLayout.tokens,
    lines: scaledLines,
  };

  return {
    ok: true,
    result: refined,
    usedPartialFallback,
    warningMessage,
    debugInfo,
  };
}

export function codeToShortMessage(code: ExtractionFailureCode): string {
  switch (code) {
    case 'NO_API_KEY':
      return 'No API key';
    case 'READ_IMAGE_FAILED':
      return 'Could not read image';
    case 'OPENAI_ERROR':
      return 'OpenAI error';
    case 'INVALID_RESPONSE':
      return 'Bad response';
    case 'NETWORK':
      return 'Network error';
    default:
      return 'Unknown error';
  }
}
