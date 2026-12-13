import { expect, it } from "vitest";
import { reviewCandidates } from "../src/ocr";

it("maps suggestions to exact positions, bounds the work and refuses misaligned text", () => {
  const row = (word: string, score = 70) => ["5",1,1,1,1,1,4,6,120,20,score,word].join("\t");
  const word = "మాట";
  const many = Array<string>(12).fill(word);
  const text = many.join("\n");
  const tsv = many.map(w => row(w)).join("\n");
  expect(reviewCandidates(text, tsv)).toHaveLength(6);
  expect(reviewCandidates(text, tsv)[1]!.start).toBe(word.length + 1);
  expect(reviewCandidates("other " + text, tsv)).toEqual([]);
  expect(reviewCandidates(word, row(word, 96))).toEqual([]);
  expect(reviewCandidates(word, row(word).replace("\t120\t", "\t12345\t"))).toEqual([]);
});
