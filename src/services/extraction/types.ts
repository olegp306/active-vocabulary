/**
 * Page extraction output — isolated from UI and vocabulary persistence.
 */

import type { DetectedLine } from '@/src/services/vision/detectLines';
import type { OCRToken } from '@/src/services/ocr/ocrWithBoxes';

export type ExtractionCandidateType = 'word' | 'phrase';

/**
 * Provenance: vision model, geometry pipeline, or merged. `ai` kept for parsed JSON compatibility.
 */
export type ExtractionSourceMethod =
  | 'vision_gpt4o_mini'
  | 'ocr_geometry'
  | 'merged'
  | 'ai'
  | 'fallback_heuristic'
  | 'manual'
  | 'unknown';

export interface ExtractionCandidateItem {
  id: string;
  type: ExtractionCandidateType;
  /** Surface form as shown on the page or chosen by the model. */
  text: string;
  /** Lowercase trimmed for deduping. */
  normalizedText: string;
  /** Best sentence or clause containing the item, from the page. */
  sentenceContext: string;
  /** 0–1 model or heuristic confidence (AI / extraction quality). */
  confidence: number;
  sourceMethod: ExtractionSourceMethod;
  /**
   * Strong signal from OCR+geometry when available; combined with AI hint in merge step.
   */
  isLikelyUnderlined: boolean;
  /** 0–1 combined geometry + model confidence for the underline signal. */
  underlineConfidence: number;
  /** Character offsets into `rawText` when the model supplies them. */
  startIndex?: number;
  endIndex?: number;
  /** Used for ranking (higher = rarer / more interesting as a vocab item). */
  rarityScore?: number;
  phraseScore?: number;
  finalScore?: number;
}

export interface ExtractionResult {
  rawText: string;
  candidateItems: ExtractionCandidateItem[];
}

export type ExtractionFailureCode =
  | 'NO_API_KEY'
  | 'READ_IMAGE_FAILED'
  | 'OPENAI_ERROR'
  | 'INVALID_RESPONSE'
  | 'NETWORK';

/** Optional overlay data for extraction review debug UI. */
export interface ExtractionDebugInfo {
  imageWidth: number;
  imageHeight: number;
  ocrTokens: OCRToken[];
  lines: DetectedLine[];
}

export interface ExtractionPipelineSuccess {
  ok: true;
  result: ExtractionResult;
  /** True when we had no key or API failed and used heuristics / empty list only. */
  usedPartialFallback: boolean;
  warningMessage?: string;
  debugInfo?: ExtractionDebugInfo;
}

export interface ExtractionPipelineFailure {
  ok: false;
  code: ExtractionFailureCode;
  result: ExtractionResult;
  message: string;
}

export type ExtractionPipelineOutcome = ExtractionPipelineSuccess | ExtractionPipelineFailure;
