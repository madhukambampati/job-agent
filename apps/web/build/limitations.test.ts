import { describe, expect, it } from "vitest";
import { withoutDetails } from "./limitations";

describe("tool details", () => {
  it("empties the later fields and keeps the rest", () => {
    const code = `const knownLimitations = ["a"];\nexport const t = [{ id: "x", dependencies: [A, "b"], knownLimitations: [...x, "it's, [odd]"], offline: true }, { knownLimitations, name: "n" }];`;
    expect(withoutDetails(code)).toBe(`const knownLimitations = ["a"];\nexport const t = [{ id: "x", dependencies: [], knownLimitations: [], offline: true }, { knownLimitations: [], name: "n" }];`);
  });
});
