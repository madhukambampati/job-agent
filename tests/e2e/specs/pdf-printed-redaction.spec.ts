import { readFile } from "node:fs/promises";
import { PDFDocument, PDFName } from "@cantoo/pdf-lib";
import { pdfRegionPixels, pdfText } from "../../../modules/pdf-tools/test/samples";
import { expect, test } from "./fixtures";

// Chrome's print-to-PDF output can contain Type 3 fonts without ascent or
// descent. Draw our own glyphs to reproduce this on all platforms.
async function printedSample() {
  const doc = await PDFDocument.create({ updateMetadata: false });
  const ctx = doc.context;
  const page = doc.addPage([300, 400]);
  const glyph = (path: string) => ctx.register(ctx.flateStream(`700 0 0 -800 600 200 d1\n${path} f`));
  const font = ctx.register(ctx.obj({
    Type: "Font", Subtype: "Type3", FontBBox: [0, -800, 600, 200],
    FontMatrix: [0.001, 0, 0, -0.001, 0, 0],
    FontDescriptor: { Type: "FontDescriptor", FontName: "InvoiceTest", Flags: 4, ItalicAngle: 0, CapHeight: 800, StemV: 140 },
    Encoding: "WinAnsiEncoding", FirstChar: 73, LastChar: 74, Widths: [700, 700],
    CharProcs: { I: glyph("200 -800 200 800 re"), J: glyph("400 -800 200 1000 re 50 0 350 200 re") },
  }));
  page.node.set(PDFName.of("Resources"), ctx.obj({ Font: { F: font } }));
  page.node.set(PDFName.of("Contents"), ctx.register(ctx.flateStream("BT /F 20 Tf 20 340 Td (IJJI) Tj 0 -60 Td (IIII) Tj ET")));
  return doc.save();
}

test("find and mark masks a printed Type 3 run with missing font metrics", async ({ page }) => {
  const source = await printedSample();
  await page.goto("/redact-pdf");
  await page.getByLabel("Choose a PDF", { exact: true }).setInputFiles({
    name: "printed.pdf", mimeType: "application/pdf", buffer: Buffer.from(source),
  });
  await page.getByLabel("Word or phrase").fill("jj");
  await page.getByRole("button", { name: "Find and mark" }).click();
  await expect(page.getByText("Marked 1 match on page 1.")).toBeVisible();
  await page.getByRole("button", { name: "Redact and save" }).click();
  const [file] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Download redacted.pdf", exact: true }).click(),
  ]);
  const saved = new Uint8Array(await readFile(await file.path()));
  expect(await pdfText(saved)).toEqual([""]);
  const [mask, nextLine] = await pdfRegionPixels(saved, [
    { x: 20, y: 44, width: 56, height: 20 },
    { x: 20, y: 104, width: 56, height: 16 },
  ]);
  expect(mask!.every((n, i) => i % 4 === 3 ? n === 255 : n < 16)).toBe(true);
  expect(nextLine!.some((n, i) => i % 4 === 0 && n < 16)).toBe(true);
  expect(nextLine!.some((n, i) => i % 4 === 0 && n > 240)).toBe(true);
});
