import { expect, test } from "vitest";
import { countWords } from "../src/engine/word-count";
test("word count keeps combining marks in the word", () => {
  expect(countWords("one two తెలుగు భాష हिन्दी शब्द")).toBe(6);
  expect(countWords("e\u0301lan don’t co-operate 2026")).toBe(4);
});
test("monetary amounts count once without joining adjacent words", () => {
  expect(countWords("Invoice total is $276.10 due today.")).toBe(6);
  expect(countWords("1,234.50 3.1415 1.234,50 ١٬٢٥٠٫٠٠")).toBe(4);
  expect(countWords("one,two three. four")).toBe(4);
});
