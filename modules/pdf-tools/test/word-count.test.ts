import { expect, test } from "vitest";
import { countWords } from "../src/engine/word-count";
test("word count keeps combining marks in the word", () => {
  expect(countWords("one two తెలుగు భాష हिन्दी शब्द")).toBe(6);
  expect(countWords("e\u0301lan don’t co-operate 2026")).toBe(4);
});
