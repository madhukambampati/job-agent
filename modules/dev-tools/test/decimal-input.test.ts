import { describe, expect, it } from "vitest";
import { numberFormats, numberToWords } from "../src/engine";

describe("localized number tools", () => {
  it("reads grouped decimals without losing the spoken fractional digits", () => {
    expect(numberToWords("1,234.50")).toBe("one thousand two hundred and thirty-four point five zero");
    expect(numberToWords("१,२३,४५६.७०", "indian")).toBe("one lakh twenty-three thousand four hundred and fifty-six point seven zero");
    expect(numberToWords("-0.005")).toBe("minus zero point zero zero five");
    expect(numberToWords("999999999999999.0010")).toMatch(/ point zero zero one zero$/);
  });

  it("still accepts valid grouping and scientific notation in the formatter", () => {
    expect(Object.fromEntries(numberFormats("1,234.50"))["European style"]).toBe("1.234,5");
    expect(Object.fromEntries(numberFormats("6.02e23"))["Scientific notation"]).toBe("6.02 × 10^23");
  });

  it.each(["25,5", "1,2,3", "2,5,5", "1.23.4", "1 2", "1_2", "1,2e3", "1e2e3"])("rejects %s as malformed English", raw => {
    expect(() => numberFormats(raw)).toThrow();
    expect(() => numberToWords(raw)).toThrow();
  });
});
