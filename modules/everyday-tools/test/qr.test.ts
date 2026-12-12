import { expect, it } from "vitest";
import { matrix, vector } from "../src/qr/engine";

it("enforces a UTF-8 byte limit and keeps four white modules around the code", () => {
  expect(() => matrix("  ")).toThrow();
  expect(() => matrix("é".repeat(513))).toThrow();
  const code = matrix("é".repeat(512));
  expect(code.length).toBeGreaterThan(21);
  expect(code.every((row, i) => row.length === code.length && row.every((bit, j) =>
    !bit || (Math.min(i, j) >= 4 && Math.max(i, j) < code.length - 4)))).toBe(true);
});
it("only emits geometry, including when the payload contains markup", () => {
  const payload = '<script>alert("hello")</script>';
  const svg = vector(matrix(payload));
  expect(svg).not.toContain(payload);
  expect(svg).not.toMatch(/script|href|foreignObject/i);
  expect(matrix("A")).not.toEqual(matrix("B"));
});
