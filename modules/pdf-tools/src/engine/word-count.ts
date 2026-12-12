/** Word runs include vowel signs, combining accents and Indic join controls. */
export function countWords(s: string): number {
  return (s.match(/[\p{L}\p{N}][\p{L}\p{N}\p{M}\u200c\u200d]*(?:['’-][\p{L}\p{N}][\p{L}\p{N}\p{M}\u200c\u200d]*)*/gu) ?? []).length;
}
