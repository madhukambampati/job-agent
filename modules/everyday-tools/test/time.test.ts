import { expect, it } from "vitest";
import { stopwatchText, timerText, untilParts } from "../src/time/engine";

it("formats times", () => {
  expect(stopwatchText(0)).toBe("00:00.00");
  expect(stopwatchText(61_239)).toBe("01:01.23");
  expect(stopwatchText(3_600_000)).toBe("1:00:00.00");
  expect(timerText(299_001)).toBe("05:00");
  expect(timerText(-5)).toBe("00:00");
  expect(timerText(3_661_000)).toBe("1:01:01");
  expect(untilParts(90_061_000)).toEqual([1, 1, 1, 1]);
});
