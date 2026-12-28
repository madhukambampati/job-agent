import { expect, test } from "vitest";
import { breakEven, quadratic } from "../src/engine/money2";
import { jsonDiff } from "../src/engine/more3";
import { SPECS } from "../src/specs";

test("compare JSON numbers by exact value and retain digits inside added subtrees", () => {
  for (const [from, to] of [
    ["9007199254740992", "9007199254740993"],
    ["9223372036854775806", "9223372036854775807"],
    ["-0.1234567890123456789", "-0.1234567890123456788"],
  ]) {
    expect(jsonDiff(`{"id":${from}}`, `{"id":${to}}`)).toEqual([{ path: "$.id", kind: "changed", from, to }]);
    expect(jsonDiff("{}", `{"record":[${to}]}`)[0]!.to).toBe(`[${to}]`);
  }
  expect(jsonDiff("[9007199254740993, -0, 2.50]", "[9.007199254740993e15, 0, 25e-1]")).toEqual([]);
  expect(jsonDiff("123", '"123"')).toHaveLength(1);
  expect(jsonDiff('{"rawJSON":"123"}', "123")).toHaveLength(1);
  expect(() => jsonDiff("{}", '{"a":1,"a":2}')).toThrow(/Second JSON.*Duplicate JSON key/);
});

test("perfect decimal squares give one real root and nearby distinct roots retain their signs", () => {
  expect(quadratic(1, -1.4, .49)).toMatchObject({ roots: ["0.7"], discriminant: 0 });
  expect(quadratic(.1, .6, .9)).toMatchObject({ roots: ["-3"], discriminant: 0 });
  expect(quadratic(-.1, -.6, -.9).roots).toEqual(["-3"]);
  expect(quadratic(1, -1.4, .4900000000000001).discriminant).toBe(-4e-16);
  expect(quadratic(1, -1.4, .4899999999999999).discriminant).toBe(4e-16);
});

test("break-even rounds only a fractional unit up, including tiny positive remainders", () => {
  expect(breakEven(100, 19.99, 19.98, 0)).toEqual({ units: 10000, revenue: 199900, each: .01, goalUnits: 10000 });
  expect(breakEven(1000, 100, 99.95, 100)).toMatchObject({ units: 20000, goalUnits: 22000 });
  expect(breakEven(1, .005, .0025, .001)).toMatchObject({ units: 400, goalUnits: 401 });
  expect(breakEven(.01, 1e9, 0, 0).units).toBe(1);
  expect(breakEven(0, 10, 1, 0).units).toBe(0);
});

test("plain and protected text downloads have distinct names", () => {
  const name = SPECS["text-encryptor"]!.file!;
  expect(name({ mode: "lock" })).toBe("locked.txt");
  expect(name({ mode: "unlock" })).toBe("unlocked.txt");
});
