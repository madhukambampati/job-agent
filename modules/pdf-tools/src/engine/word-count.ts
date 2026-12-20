/** Word runs include vowel signs, combining accents and Indic join controls. */
export function countWords(s: string): number {
  // Count a decimal or grouped amount as a single token. Retain punctuation
  // between words so that e.g. "one,two" still contributes two words.
  const text = s.replace(/(\p{Nd})[.,\u066b\u066c](?=\p{Nd})/gu, "$1");
  return (text.match(/[\p{L}\p{N}][\p{L}\p{N}\p{M}\u200c\u200d]*(?:['’-][\p{L}\p{N}][\p{L}\p{N}\p{M}\u200c\u200d]*)*/gu) ?? []).length;
}
