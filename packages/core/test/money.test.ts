import { expect, it } from "vitest";
import { billWithTip } from "../src";

it("uses half-up units consistently at either side of a half-cent", () => {
  expect(billWithTip(35.50, 15)).toEqual({ tip: 533, grand: 4083 });
  expect(billWithTip(35.50, 14.9999)).toEqual({ tip: 532, grand: 4082 });
  expect(billWithTip(35.50, 15.0001)).toEqual({ tip: 533, grand: 4083 });
  expect(billWithTip(35.50, 1e-7)).toEqual({ tip: 0, grand: 3550 });
});

it("converts the starting amount to minor units before adding a tip", () => {
  expect(billWithTip(1.005, 0)).toEqual({ tip: 0, grand: 101 });
  expect(billWithTip(2.5, 50, 0)).toEqual({ tip: 2, grand: 5 });
  expect(billWithTip(0.015, 10, 3)).toEqual({ tip: 2, grand: 17 });
  expect(() => billWithTip(20, NaN)).toThrow();
  expect(() => billWithTip(-10, 15)).toThrow();
  expect(() => billWithTip(20, 10, 1.5)).toThrow();
});
