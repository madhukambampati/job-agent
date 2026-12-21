import { describe, expect, it } from "vitest";
import { duplicateSummary } from "../src/engine/duplicates";

const pick = (id: number, name: string, digest = "a", size = 24) => ({
  id, file: { name, size, lastModified: 1700000000000 }, digest,
});

describe("File Inspector selection identity", () => {
  it("shows matching same-name selections without assuming separate disk copies", () => {
    const inputs = [pick(1, "Budget.csv"), pick(2, "Budget.csv", "b"), pick(3, "Budget.csv")];
    expect(duplicateSummary(inputs)).toEqual({
      matches: [{ members: [inputs[0], inputs[2]], possibleRepeat: true }],
      estimatedBytes: 0,
    });
  });

  it("counts each distinct name once per content group and retains selection IDs", () => {
    const inputs = [pick(1, "A"), pick(3, "A"), pick(4, "B"), pick(5, "B", "b"), pick(6, "C", "b")];
    const result = duplicateSummary(inputs);
    expect(result.matches.map(g => g.members.map(m => m.id))).toEqual([[1, 3, 4], [5, 6]]);
    expect(result.matches.map(g => g.possibleRepeat)).toEqual([true, false]);
    expect(result.estimatedBytes).toBe(48);
    expect(duplicateSummary(inputs.slice(1)).matches[0].possibleRepeat).toBe(false);
    expect(duplicateSummary(inputs.slice(2)).estimatedBytes).toBe(24);
  });

  it("conservatively treats canonically equivalent file names as possible repeats", () => {
    const result = duplicateSummary([pick(1, "Résumé.pdf"), pick(2, "Re\u0301sume\u0301.pdf")]);
    expect(result.matches[0].possibleRepeat).toBe(true);
    expect(result.estimatedBytes).toBe(0);
  });

  it("requires size and full digests and ignores missing digests", () => {
    const original = pick(1, "one", "a".repeat(64));
    const result = duplicateSummary([
      original, pick(2, "two", "a".repeat(63) + "b"), pick(3, "three", original.digest, 25),
      pick(4, "four", ""), pick(5, "five", ""),
    ]);
    expect(result).toEqual({ matches: [], estimatedBytes: 0 });
  });

  it("preserves zero-byte matches without overstating the estimate", () => {
    const inputs = [pick(1, "one", "empty", 0), pick(2, "two", "empty", 0)];
    expect(duplicateSummary(inputs)).toEqual({
      matches: [{ members: inputs, possibleRepeat: false }],
      estimatedBytes: 0,
    });
  });
});
