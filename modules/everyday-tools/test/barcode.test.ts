import { describe, expect, it } from "vitest";
import { bars, barcode, checkDigit, fileName, FORMATS, normalise } from "../src/barcode/engine";

describe("barcodes", () => {
  it("adds and checks GS1 check digits", () => {
    // Published examples: GS1 EAN-13 and EAN-8, UPC-A (Kleenex), ITF-14.
    expect(normalise("590123412345", "EAN13")).toBe("5901234123457");
    expect(normalise("9638507", "EAN8")).toBe("96385074");
    expect(normalise("03600029145", "UPC")).toBe("036000291452");
    expect(normalise("1540014128876", "ITF14")).toBe("15400141288763");
    expect(checkDigit("978316148410")).toBe("0");
    expect(() => normalise("5901234123450", "EAN13")).toThrow("should be 7");
    expect(() => normalise("12345", "EAN13")).toThrow("12 or 13 digits");
  });
  it("reads ISBN-13 and ISBN-10", () => {
    expect(normalise("ISBN 978-3-16-148410-0", "ISBN")).toBe("9783161484100");
    expect(normalise("0-8044-2957-X", "ISBN")).toBe("9780804429573");
    expect(() => normalise("0-8044-2957-1", "ISBN")).toThrow("check digit");
    expect(() => normalise("9783161484101", "ISBN")).toThrow("check digit");
  });
  it("matches the bar pattern in the EAN-13 standard", () => {
    // 5901234123457: guard 101, left half LGGLLG after the leading 5, centre 01010, right half, guard 101.
    expect(bars("5901234123457", "EAN13")).toBe("101" + "0001011" + "0100111" + "0110011" + "0010011" + "0111101" + "0011101" + "01010" + "1100110" + "1101100" + "1000010" + "1011100" + "1001110" + "1000100" + "101");
  });
  it("encodes every example and refuses other scripts and lengths", () => {
    for (const f of FORMATS) expect(barcode(f.sample, f.id, { scale: 2, height: 60, label: true }).bars.length, f.id).toBeGreaterThan(40);
    expect(() => normalise("తెలుగు", "CODE128")).toThrow("QR code");
    expect(() => normalise("x".repeat(81), "CODE128")).toThrow("80");
    expect(() => normalise("a_b", "CODE39")).toThrow("A to Z");
    expect(() => normalise("A123", "codabar")).toThrow("stop letter");
    expect(() => normalise("  ", "CODE128")).toThrow("Enter");
  });
  it("escapes the label and makes safe file names", () => {
    const { svg } = barcode('<a href="x">&\'', "CODE128", { scale: 2, height: 60, label: true });
    expect(svg).not.toContain("<a ");
    expect(svg).toContain("&#60;a href=&#34;x&#34;&#62;&#38;&#39;");
    expect(fileName("../a b/c")).toBe("barcode-.._a_b_c");
  });
});
