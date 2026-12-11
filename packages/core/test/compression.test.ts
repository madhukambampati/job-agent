import { expect, it } from "vitest";
import { compressionStats } from "../src";

it("reports actual savings and an exact target boundary", () => {
  expect(compressionStats(1000, 750, 750)).toMatchObject({ savedBytes: 250, percentSaved: 25, smaller: true, grew: false, targetReached: true });
  expect(compressionStats(1000, 751, 750).targetReached).toBe(false);
  expect(compressionStats(1000, 100, 750, 101).targetReached).toBe(false);
  expect(compressionStats(1000, 101, 750, 101).targetReached).toBe(true);
});

it("distinguishes growth, unchanged output and a missed target from success", () => {
  expect(compressionStats(1049, 10545)).toMatchObject({ savedBytes: -9496, smaller: false, grew: true, targetReached: undefined });
  expect(compressionStats(1000, 1000)).toMatchObject({ savedBytes: 0, percentSaved: 0, smaller: false, grew: false });
  expect(compressionStats(1000, 900, 500)).toMatchObject({ smaller: true, targetReached: false });
});

it("refuses empty output and invalid size/target values", () => {
  for (const bad of [0, -1, NaN, Infinity, 1.5]) {
    expect(() => compressionStats(100, bad)).toThrow();
    expect(() => compressionStats(bad, 100)).toThrow();
    expect(() => compressionStats(100, 50, bad)).toThrow();
  }
});
