export type Id = string;

export type PageExtractionStatus = 'pending' | 'success' | 'failed';

/**
 * One photographed page in a reading session.
 */
export interface ReadingPage {
  id: string;
  imageUri: string;
  pageIndex: number;
  /** Filled after OCR / vision transcription. */
  recognizedText: string;
  extractionStatus: PageExtractionStatus;
  extractionError?: string;
}

/**
 * Multi-page reading session: user selects words from recognized text to create cards.
 */
export interface ReadingSession {
  id: Id;
  createdAt: string;
  /** Ordered pages (0-based pageIndex). */
  pages: ReadingPage[];
  /**
   * Selected tappable token ids (format `${pageId}:w${wordIndex}`).
   * Persisted while the user works through the reading screen.
   */
  selectedTokenIds: string[];
  /**
   * @deprecated Legacy single image; migrated to `pages` on load.
   */
  imageUri?: string;
}
