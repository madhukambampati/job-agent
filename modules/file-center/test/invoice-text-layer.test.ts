import { decodePDFRawStream, PDFArray, PDFDict, PDFName, PDFRawStream } from "@cantoo/pdf-lib";
import { newPdf, openPdf, savePdf } from "@platform/pdf-tools/engine";
import { describe, expect, it } from "vitest";
import { InvoiceTextLayer } from "../src/invoice/text-layer";

function decoded(stream: unknown) {
  if (!(stream instanceof PDFRawStream)) throw new Error("Expected a saved PDF stream");
  return new TextDecoder().decode(decodePDFRawStream(stream).decode());
}

async function savedLayer(...lines: string[]) {
  const doc = await newPdf();
  const page = doc.addPage([595.28, 841.89]);
  const layer = new InvoiceTextLayer();
  lines.forEach((line, i) => layer.line(line, 48, 48 + 18 * i, 12, Math.min(640, line.length * 6), () => 6));
  layer.attach(page, 794, 1123);
  const saved = await openPdf(await savePdf(doc));
  const node = saved.getPage(0).node;
  const ops = decoded(node.lookup(PDFName.of("Contents"), PDFArray).lookup(0));
  const { Font } = node.normalizedEntries();
  const maps = Font.keys().map(key => decoded(Font.lookup(key, PDFDict).lookup(PDFName.of("ToUnicode"))));
  return { ops, maps };
}

describe("invoice selection layer", () => {
  it("stores Unicode as hex text aligned to the image without executing PDF-like input", async () => {
    const { ops, maps } = await savedLayer("€ ₹ ✓ 😀", ") Tj ET /Unexpected (", "నమూనా नमूना");
    expect(ops).toContain("3 Tr");
    expect(ops).toContain("48.000 57.600 Tm");
    expect(ops).not.toMatch(/Unexpected|NaN|Infinity/);
    expect(ops.match(/<[0-9a-f]+> Tj/g)).toHaveLength(3);
    expect(maps).toHaveLength(1);
    for (const code of ["20AC", "20B9", "2713", "D83DDE00", "0C28", "0928"]) {
      expect(maps[0]).toContain(`<${code}>`);
    }
  });

  it("splits large multilingual alphabets without overflowing a one-byte font or a CMap block", async () => {
    const chars = Array.from({ length: 245 }, (_, i) => String.fromCharCode(0x4e00 + i));
    const { ops, maps } = await savedLayer(...Array.from({ length: 5 }, (_, i) => chars.slice(i * 49, i * 49 + 49).join("")));
    expect(maps).toHaveLength(2);
    const lengths = [...maps.join("\n").matchAll(/(\d+) beginbfchar/g)].map(m => Number(m[1]));
    expect(lengths.every(n => n <= 100)).toBe(true);
    const bytes = [...ops.matchAll(/<([0-9a-f]+)> Tj/g)].flatMap(m => m[1].match(/../g) ?? []);
    expect(bytes).toHaveLength(chars.length);
    for (const char of chars) expect(maps.join("")).toContain(`<${char.charCodeAt(0).toString(16).toUpperCase()}>`);
  });
});
