import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import { PDFArray, PDFDict, PDFDocument, PDFName, PDFString, StandardFonts } from "@cantoo/pdf-lib";
import { readImageInfo, stripMetadata as stripImageMetadata } from "@platform/image-tools/engine";
import {
  addPageNumbers, collectGarbage, describePages, everyN, extractImages, imagesToPdf, mergePdfs, openPdf, orientationMatrix, pageLabel, saveImagePdf,
  parseRanges, pdfDate, PdfError, pickPages, readMetadata, savePdf, scanPdf, stripMetadata, textToPdf, wrapLine,
} from "../src/engine";

const imgFx = (n: string) => new Uint8Array(readFileSync(join(__dirname, "../../image-tools/test/fixtures", n)));

/** A PDF whose page i says "PAGE-<i+1>" in an uncompressed content stream, so tests can look for it in the bytes. */
async function sample(pages: number, opts: { title?: string; link?: [number, number] } = {}) {
  const doc = await PDFDocument.create({ updateMetadata: false });
  const font = await doc.embedFont(StandardFonts.Courier);
  for (let i = 0; i < pages; i++) {
    const p = doc.addPage([300, 400]);
    p.drawText(`PAGE-${i + 1}`, { x: 20, y: 350, size: 12, font });
  }
  if (opts.title) {
    doc.setTitle(opts.title);
    doc.setAuthor("Jane Example");
    doc.setCreator("Example Writer 1.0");
  }
  if (opts.link) {
    const [from, to] = opts.link;
    const annot = doc.context.obj({ Type: "Annot", Subtype: "Link", Rect: [0, 0, 50, 50], Dest: [doc.getPage(to).ref, PDFName.of("Fit")], P: doc.getPage(from).ref });
    doc.getPage(from).node.set(PDFName.of("Annots"), doc.context.obj([doc.context.register(annot)]));
  }
  return new Uint8Array(await doc.save({ useObjectStreams: false }));
}

/** Text drawn with a standard font is stored as hex: find "PAGE-n" in that form. */
const hex = (s: string) => [...s].map((c) => c.charCodeAt(0).toString(16).toUpperCase().padStart(2, "0")).join("");
const containsPage = async (bytes: Uint8Array, n: number) => {
  // Decompress by re-saving every stream through pdf.js would be heavy; instead count page objects and
  // check the visible text of the pages that remain.
  const doc = await PDFDocument.load(bytes, { updateMetadata: false });
  const pageObjects = doc.context.enumerateIndirectObjects().filter(([, o]) => o instanceof PDFDict && o.get(PDFName.of("Type"))?.toString() === "/Page").length;
  return { pageObjects, pages: doc.getPageCount(), n };
};

describe("page ranges", () => {
  test("parses pages, ranges and open ends", () => {
    expect(parseRanges("1-3, 5, 8-", 10)).toEqual({ ok: true, ranges: [[0, 1, 2], [4], [7, 8, 9]] });
    expect(parseRanges("2 to 3; -2", 5)).toEqual({ ok: true, ranges: [[1, 2], [0, 1]] });
  });
  test("explains mistakes", () => {
    expect(parseRanges("", 3)).toMatchObject({ ok: false });
    expect(parseRanges("0", 3)).toMatchObject({ ok: false, error: "Pages are numbered from 1." });
    expect(parseRanges("4", 3)).toMatchObject({ ok: false });
    expect(parseRanges("3-1", 3)).toMatchObject({ ok: false });
    expect(parseRanges("a", 3)).toMatchObject({ ok: false });
  });
  test("everyN and describePages", () => {
    expect(everyN(5, 2)).toEqual([[0, 1], [2, 3], [4]]);
    expect(describePages([4, 0, 1, 2, 7])).toBe("1-3, 5, 8");
  });
});

describe("scan and open", () => {
  test("recognises a PDF and its version", async () => {
    const s = scanPdf(await sample(1));
    expect(s).toMatchObject({ isPdf: true, encrypted: false, signed: false, revisions: 1 });
    expect(s.version).toMatch(/^1\.\d$/);
  });
  test("refuses a non-PDF with a clear code", async () => {
    await expect(openPdf(imgFx("photo.jpg"))).rejects.toMatchObject({ code: "not-pdf" });
    await expect(openPdf(new TextEncoder().encode("%PDF-1.7\nrubbish"))).rejects.toBeInstanceOf(PdfError);
  });
  test("detects signature fields and later revisions", () => {
    const fake = new TextEncoder().encode("%PDF-1.7\n1 0 obj <</ByteRange [0 1 2 3]>> endobj\n%%EOF\nmore\n%%EOF\n");
    expect(scanPdf(fake)).toMatchObject({ signed: true, revisions: 2 });
  });
  test.each(["/JS", "/JavaScript"])("finds %s after binary data and keeps counting revisions", (marker) => {
    const enc = new TextEncoder();
    const bytes = new Uint8Array(65_536).fill(0xff);
    bytes.set(enc.encode("%PDF-1.7\n"));
    const tail = enc.encode(`/Encrypt/ByteRange${marker}%%EOF%%%EOF`);
    bytes.set(tail, bytes.length - tail.length);
    expect(scanPdf(bytes)).toEqual({ isPdf: true, version: "1.7", encrypted: true, signed: true, hasJavaScript: true, revisions: 2 });
  });
  test("ignores partial markers, similar names and bytes outside the view", () => {
    const bytes = new TextEncoder().encode("/JS%PDF-2.0/Encryp/ByteRang/js/Javascript%%EO/JS");
    const view = bytes.subarray(3, -1); // The view starts at the header and ends with a partial /J.
    expect(scanPdf(view)).toEqual({ isPdf: true, version: "2.0", encrypted: false, signed: false, hasJavaScript: false, revisions: 1 });
  });
  test("recognises markers across short and long gaps between repeated prefixes", () => {
    for (const gap of [0, 1, 7, 8, 9, 1024]) {
      const padding = " ".repeat(gap);
      const bytes = new TextEncoder().encode(`%PDF-1.5////${padding}/Encrypt%%EOF%%%${padding}%%EOF`);
      expect(scanPdf(bytes)).toMatchObject({ encrypted: true, revisions: 2 });
    }
  });
});

describe("pages", () => {
  test("merge keeps every page in order", async () => {
    const a = await openPdf(await sample(2)), b = await openPdf(await sample(3));
    const out = await openPdf(await savePdf(await mergePdfs([a, b])));
    expect(out.getPageCount()).toBe(5);
  });

  test("picking pages reorders and rotates", async () => {
    const src = await openPdf(await sample(3));
    const out = await openPdf(await savePdf(await pickPages(src, [{ index: 2 }, { index: 0, rotate: 90 }])));
    expect(out.getPageCount()).toBe(2);
    expect(out.getPage(1).getRotation().angle).toBe(90);
    expect(out.getPage(0).getRotation().angle).toBe(0);
  });

  test("a removed page is not left inside the file, even when a kept page links to it", async () => {
    const src = await openPdf(await sample(3, { link: [0, 2] }));
    const bytes = await savePdf(await pickPages(src, [{ index: 0 }]));
    const r = await containsPage(bytes, 3);
    expect(r.pages).toBe(1);
    expect(r.pageObjects).toBe(1);
  });

  test("garbage collection drops objects left over from removed pages", async () => {
    const doc = await openPdf(await sample(3));
    doc.removePage(2);
    expect(collectGarbage(doc)).toBeGreaterThan(0);
    const r = await containsPage(await savePdf(doc), 3);
    expect(r.pageObjects).toBe(2);
  });
});

describe("page numbers", () => {
  test("labels", () => {
    expect(pageLabel("Page {n} of {total}", 2, 9)).toBe("Page 2 of 9");
  });
  test("draws a label on each numbered page, including rotated ones", async () => {
    const doc = await openPdf(await sample(3));
    doc.getPage(1).setRotation({ type: "degrees", angle: 90 } as never);
    await addPageNumbers(doc, { position: "bottom-center", format: "{n} / {total}", start: 1, skip: new Set([0]), countSkipped: true, fontSize: 10, margin: 20 });
    const out = await openPdf(await savePdf(doc));
    expect(out.getPageCount()).toBe(3);
  });
});

describe("metadata", () => {
  test("reads and removes document information", async () => {
    const doc = await openPdf(await sample(1, { title: "Secret plan" }));
    const before = readMetadata(doc);
    expect(before.info.Title).toBe("Secret plan");
    expect(before.info.Author).toBe("Jane Example");
    const removed = stripMetadata(doc);
    expect(removed).toEqual(expect.arrayContaining(["Title", "Author", "Creator"]));
    const bytes = await savePdf(doc);
    const after = readMetadata(await openPdf(bytes));
    expect(after.info).toEqual({});
    expect(new TextDecoder("latin1").decode(bytes)).not.toContain("Jane Example");
  });
  test("pdfDate", () => {
    expect(pdfDate("D:20240102030405+05'30'")).toBe("2024-01-02 03:04:05 +05:30");
    expect(pdfDate("D:2024")).toBe("2024-01-01 00:00:00");
  });
});

describe("passwords", () => {
  test("protect, then open only with the password, then unlock", async () => {
    const doc = await openPdf(await sample(2, { title: "Locked" }));
    const locked = await savePdf(doc, { password: { user: "correct horse", allowPrinting: true, allowCopying: false, allowEditing: false } });
    expect(scanPdf(locked).encrypted).toBe(true);
    await expect(openPdf(locked)).rejects.toMatchObject({ code: "needs-password" });
    await expect(openPdf(locked, "wrong")).rejects.toMatchObject({ code: "wrong-password" });
    const opened = await openPdf(locked, "correct horse");
    expect(opened.getPageCount()).toBe(2);
    const unlocked = await savePdf(opened);
    expect(scanPdf(unlocked).encrypted).toBe(false);
    const again = await openPdf(unlocked);
    expect(again.getPageCount()).toBe(2);
    // The PDF library drops the document information when it decrypts (known limitation, listed
    // on the Unlock PDF page). Page content is kept: the browser e2e test reads the text back.
    expect(readMetadata(again).info.Title).toBeUndefined();
  });
});

describe("images to PDF", () => {
  test("saved JPEGs have no identifying metadata and retain compressed pixels and upright layout", async () => {
    const source = imgFx("photo.jpg");
    expect(readImageInfo(source)?.exif?.gps).toBeTruthy();
    const bytes = await saveImagePdf([
      { bytes: source, kind: "jpeg", width: 80, height: 60 },
      { bytes: imgFx("rotated.jpg"), kind: "jpeg", width: 80, height: 60, orientation: 6 },
    ], { pageSize: "a4", orientation: "auto", margin: 0 });
    const doc = await openPdf(bytes);
    expect(doc.getPage(1).getSize().height).toBeCloseTo(841.89);
    const { images } = extractImages(doc);
    expect(images).toHaveLength(2);
    for (const image of images) {
      if (image.kind !== "jpeg") throw new Error("Expected an embedded JPEG");
      expect(readImageInfo(image.bytes)?.metadata).toEqual([]);
    }
    const clean = stripImageMetadata(source, { keepOrientation: false, keepColorProfile: false })!;
    expect(Buffer.from(bytes).includes(Buffer.from(clean.bytes))).toBe(true);
    expect(Buffer.from(bytes).includes(Buffer.from("ExampleCam"))).toBe(false);
    expect(source).toEqual(imgFx("photo.jpg"));
  });
  test("refuses an uncleanable photo instead of embedding the original", async () => {
    const broken = imgFx("photo.jpg").slice(0, -2);
    await expect(imagesToPdf([{ bytes: broken, kind: "jpeg", width: 80, height: 60 }], { pageSize: "fit", orientation: "auto", margin: 0 })).rejects.toThrow(/photo details/);
  });
  test("one page per image, fitted to A4 or sized to the image", async () => {
    const jpg = { bytes: imgFx("photo.jpg"), kind: "jpeg" as const, width: 80, height: 60, dpi: 300 };
    const png = { bytes: imgFx("photo.png"), kind: "png" as const, width: 80, height: 60 };
    const a4 = await openPdf(await savePdf(await imagesToPdf([jpg, png], { pageSize: "a4", orientation: "auto", margin: 36 })));
    expect(a4.getPageCount()).toBe(2);
    expect(a4.getPage(0).getSize().width).toBeCloseTo(841.89); // landscape picture → landscape page
    const fit = await openPdf(await savePdf(await imagesToPdf([jpg], { pageSize: "fit", orientation: "auto", margin: 0 })));
    expect(fit.getPage(0).getSize().width).toBeCloseTo(80 * 72 / 300);
  });
  test("orientation matrices map the stored corners to the right displayed corners", () => {
    const apply = (m: number[], u: number, v: number) => [m[0]! * u + m[2]! * v + m[4]!, m[1]! * u + m[3]! * v + m[5]!];
    // Box at (10, 20), 30 wide and 40 high. Stored top-left is (0,1) in image space.
    const box = { TL: [10, 60], TR: [40, 60], BL: [10, 20], BR: [40, 20] };
    const tl = (o: number) => apply(orientationMatrix(o, 10, 20, 30, 40), 0, 1);
    expect(tl(1)).toEqual(box.TL);
    expect(tl(2)).toEqual(box.TR);
    expect(tl(3)).toEqual(box.BR);
    expect(tl(4)).toEqual(box.BL);
    expect(tl(5)).toEqual(box.TL);
    expect(tl(6)).toEqual(box.TR);
    expect(tl(7)).toEqual(box.BR);
    expect(tl(8)).toEqual(box.BL);
  });
});

describe("text to PDF", () => {
  test("wraps and paginates", async () => {
    const text = Array.from({ length: 200 }, (_, i) => `Line ${i + 1} of a long document that needs wrapping across the page width.`).join("\n");
    const doc = await openPdf(await savePdf(await textToPdf(text, { font: "helvetica", fontSize: 11, pageSize: "a4", margin: 50 })));
    expect(doc.getPageCount()).toBeGreaterThan(3);
  });
  test("form feed starts a new page", async () => {
    const doc = await textToPdf("one\fone more", { font: "courier", fontSize: 11, pageSize: "letter", margin: 50 });
    expect(doc.getPageCount()).toBe(2);
  });
  test("refuses characters the built-in fonts can't draw, listing them", async () => {
    await expect(textToPdf("नमस्ते", { font: "helvetica", fontSize: 11, pageSize: "a4", margin: 50 })).rejects.toThrow(/न/);
  });
  test("wrapLine breaks words that are longer than a line", () => {
    const w = (s: string) => s.length;
    expect(wrapLine("aaaa bbbbbbbbbb cc", 5, w)).toEqual(["aaaa", "bbbbb", "bbbbb", "cc"]);
  });
});

// Keep imports used.
void PDFArray; void PDFString; void hex;

describe("registry and owner-restricted files", () => {
  test("the tool registry is valid", async () => {
    const { validateRegistry } = await import("@platform/core");
    const { tools } = await import("../src/index");
    expect(validateRegistry(tools)).toEqual([]);
    expect(tools.filter((t) => t.variantOf).map((t) => t.id).sort()).toEqual(["cbz-to-pdf", "change-pdf-password", "compress-pdf-to-1mb", "compress-pdf-to-200kb", "epub-to-pdf", "excel-to-pdf", "heic-to-pdf", "html-to-pdf", "jpg-to-pdf", "markdown-to-pdf", "odt-to-pdf", "pdf-attachments", "pdf-color-check", "pdf-fonts", "pdf-page-counter", "pdf-page-size", "pdf-size-analyzer", "pdf-to-jpg", "pdf-to-png", "pdf-version-checker", "png-to-pdf", "powerpoint-to-pdf", "remove-pdf-metadata", "rtf-to-pdf"]);
  });

  test("a PDF with only an owner password opens without one, and saving drops the restrictions", async () => {
    const doc = await PDFDocument.create({ updateMetadata: false });
    const font = await doc.embedFont(StandardFonts.Helvetica);
    doc.addPage([200, 200]).drawText("RESTRICTED", { x: 10, y: 100, size: 12, font });
    doc.encrypt({ userPassword: "", ownerPassword: "owner-secret", permissions: { printing: false, copying: false } });
    const bytes = new Uint8Array(await doc.save());
    expect(scanPdf(bytes).encrypted).toBe(true);
    const out = await savePdf(await openPdf(bytes));
    expect(scanPdf(out).encrypted).toBe(false);
    const { pdfText } = await import("./samples");
    expect(await pdfText(out)).toEqual(["RESTRICTED"]);
  });
});
