export type MockExtractedCandidate = {
  id: string;
  word: string;
  phrase: string;
  sentence: string;
  translation: string;
};

function delay(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

/**
 * Mock extraction. Replace with OCR/LLM later.
 * `imageUri` is unused; data is deterministic but reads like real candidates.
 */
export async function mockExtractWords(_imageUri: string): Promise<MockExtractedCandidate[]> {
  await delay(450);
  return [
    {
      id: 'c1',
      word: 'serendipity',
      phrase: 'a stroke of serendipity',
      sentence: 'Finding that café was pure serendipity.',
      translation: 'счастливая случайность; неожиданная удача',
    },
    {
      id: 'c2',
      word: 'meticulous',
      phrase: 'meticulous attention to detail',
      sentence: 'She kept meticulous notes on every chapter.',
      translation: 'дотошный, скрупулёзный',
    },
    {
      id: 'c3',
      word: 'ubiquitous',
      phrase: 'ubiquitous in everyday life',
      sentence: 'Smartphones have become ubiquitous.',
      translation: 'всепроникающий, повсеместный',
    },
    {
      id: 'c4',
      word: 'in hindsight',
      phrase: 'in hindsight, it was obvious',
      sentence: 'In hindsight, we should have left earlier.',
      translation: 'оглядываясь назад; по зрелому размышлению',
    },
    {
      id: 'c5',
      word: 'make do with',
      phrase: 'make do with less',
      sentence: 'We had to make do with instant coffee.',
      translation: 'обходиться чем-л.; смириться с',
    },
    {
      id: 'c6',
      word: 'reluctant',
      phrase: 'reluctant to admit',
      sentence: 'He was reluctant to share his draft.',
      translation: 'неохотный, вынужденный',
    },
  ];
}
