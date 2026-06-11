/**
 * Rough token estimation for DeepSeek models.
 * DeepSeek uses a custom tokenizer, so this is an approximation.
 *
 * Heuristic:
 * - CJK characters: ~1.5 tokens/char
 * - English letters / numbers / spaces / punctuation: ~0.3 tokens/char
 */
export function estimateTokens(text: string): number {
  if (!text) return 0;

  let cjkCount = 0;
  let asciiCount = 0;

  for (const char of text) {
    const code = char.charCodeAt(0);
    // CJK Unified Ideographs, Hiragana, Katakana, Hangul, CJK Extension blocks
    if (
      (code >= 0x4e00 && code <= 0x9fff) ||
      (code >= 0x3040 && code <= 0x309f) ||
      (code >= 0x30a0 && code <= 0x30ff) ||
      (code >= 0xac00 && code <= 0xd7af) ||
      (code >= 0x3400 && code <= 0x4dbf) ||
      (code >= 0x20000 && code <= 0x2a6df)
    ) {
      cjkCount++;
    } else {
      asciiCount++;
    }
  }

  return Math.ceil(cjkCount * 1.5 + asciiCount * 0.3);
}

export const MAX_CONTEXT_TOKENS = 1_000_000;

export function formatTokenCount(count: number): string {
  if (count >= 1_000_000) return `${(count / 1_000_000).toFixed(1)}M`;
  if (count >= 1_000) return `${(count / 1_000).toFixed(1)}k`;
  return String(count);
}
