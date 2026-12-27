import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import { degrees, PDFDocument, PDFName, StandardFonts } from "@cantoo/pdf-lib";
import {
  attachmentsOf, batesLabel, bookletOrder, bookletSheets, cropPages, deleteOrder, duplicateOrder, extractImages, fillTemplate, flattenForms, inspectPdf,
  interleaveOrder, layoutPages, nUpSheets, oddEvenOrder, openPdf, paperName, pickPages, resizeSheets, reverseOrder, rotatePages, savePdf, shownSize, stampPdf,
} from "../src/engine";
import { noisePng, pdfText, samplePdf } from "./samples";

const STAMP = { fontSize: 12, opacity: 1, color: "#000000", angle: 0, bold: false, margin: 20, date: "2026-12-06", file: "report.pdf" };

describe("page orders", () => {
  test("reverse, odd/even, delete, duplicate", () => {
    expect(reverseOrder(4)).toEqual([3, 2, 1, 0]);
    expect(oddEvenOrder(5, "odd")).toEqual([0, 2, 4]);
    expect(oddEvenOrder(5, "even")).toEqual([1, 3]);
    expect(deleteOrder(4, new Set([0, 2]))).toEqual([1, 3]);
    expect(() => deleteOrder(2, new Set([0, 1]))).toThrow(/every page/);
    expect(duplicateOrder(3, new Set([1]), 2, "after")).toEqual([0, 1, 1, 1, 2]);
    expect(duplicateOrder(3, new Set([0, 2]), 1, "end")).toEqual([0, 1, 2, 0, 2]);
  });
  test("interleave front and back scans", () => {
    expect(interleaveOrder(3, 3, false)).toEqual([{ doc: 0, index: 0 }, { doc: 1, index: 0 }, { doc: 0, index: 1 }, { doc: 1, index: 1 }, { doc: 0, index: 2 }, { doc: 1, index: 2 }]);
    expect(interleaveOrder(2, 2, true).map((p) => `${p.doc}:${p.index}`)).toEqual(["0:0", "1:1", "0:1", "1:0"]);
    expect(interleaveOrder(3, 1, false)).toHaveLength(4);
  });
  test("booklet imposition pads to a multiple of four", () => {
    expect(bookletOrder(4)).toEqual([[3, 0], [1, 2]]);
    expect(bookletOrder(8)).toEqual([[7, 0], [1, 6], [5, 2], [3, 4]]);
    expect(bookletOrder(5)).toEqual([[null, 0], [1, null], [null, 2], [3, 4]]);
  });
});

describe("stamps", () => {
  test("templates and Bates labels", () => {
    expect(fillTemplate("{file} p{n}/{total} {date} {bates}", { n: 2, total: 9, date: "D", file: "F", bates: "X-01" })).toBe("F p2/9 D X-01");
    expect(batesLabel({ prefix: "ACME-", start: 7, digits: 6, suffix: "" }, 3)).toBe("ACME-000010");
  });

  test("watermark, header and footer appear on the chosen pages, including rotated ones", async () => {
    const doc = await openPdf(await samplePdf(3, { rotate: [0, 90, 0] }));
    const n = await stampPdf(doc, { ...STAMP, stamps: [{ position: "top-left", text: "{file}" }, { position: "bottom-right", text: "Page {n} of {total}" }, { position: "center", text: "DRAFT" }], pages: new Set([0, 1]) });
    expect(n).toBe(2);
    const text = await pdfText(await savePdf(doc));
    expect(text[0]).toContain("report.pdf");
    expect(text[0]).toContain("Page 1 of 3");
    expect(text[1]).toContain("DRAFT");
    expect(text[2]).not.toContain("DRAFT");
  });

  test.each([false, true])("long file names leave room for adjacent fields on cropped, rotated sheets, bold=%s", async bold => {
    const doc = await PDFDocument.create();
    for (const angle of [0, 90, 180, 270]) {
      const page = doc.addPage([612, 792]);
      page.setCropBox(11, 17, 300, 400);
      page.setRotation(degrees(angle));
    }
    await stampPdf(doc, {
      ...STAMP, bold, file: "AV".repeat(90) + "-2026.pdf", footerMargin: 44,
      stamps: [
        { position: "top-left", text: "{file}" }, { position: "top-right", text: "{date}" },
        { position: "bottom-left", text: "Draft" }, { position: "bottom-center", text: "{file}" },
        { position: "bottom-right", text: "Page {n} of {total}" },
      ],
    });
    // Read back actual text bounds with a second PDF engine after saving.
    const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
    const pdf = await pdfjs.getDocument({ data: await savePdf(doc), verbosity: 0, useSystemFonts: false }).promise;
    try {
      for (let n = 1; n <= 4; n++) {
        const page = await pdf.getPage(n);
        const view = page.getViewport({ scale: 1 });
        const fields = (await page.getTextContent()).items.flatMap(item => {
          if (!("str" in item) || !item.str.trim()) return [];
          const [x, y] = view.convertToViewportPoint(item.transform[4], item.transform[5]);
          return [{ text: item.str, x, y, end: x + item.width }];
        });
        const top = fields.filter(f => f.y < view.height / 2);
        const bottom = fields.filter(f => f.y >= view.height / 2);
        expect(top.map(f => f.text)).toEqual([expect.stringMatching(/^AV.*….*\.pdf$/), STAMP.date]);
        expect(bottom.map(f => f.text)).toEqual(["Draft", expect.stringMatching(/^AV.*….*\.pdf$/), `Page ${n} of 4`]);
        for (const row of [top, bottom]) {
          expect(row[0]!.x).toBeCloseTo(STAMP.margin);
          expect(row.at(-1)!.end).toBeCloseTo(view.width - STAMP.margin, 1);
          for (let i = 1; i < row.length; i++) expect(row[i]!.x - row[i - 1]!.end).toBeGreaterThan(7);
        }
        expect((bottom[1]!.x + bottom[1]!.end) / 2).toBeCloseTo(view.width / 2, 1);
      }
    } finally { await pdf.loadingTask.destroy(); }
  });

  test("a short filename keeps the whole row when adjacent fields are empty", async () => {
    const doc = await openPdf(await samplePdf(1));
    const file = "report-annual-summary-final.pdf";
    await stampPdf(doc, { ...STAMP, file, stamps: [{ position: "bottom-right", text: "{file}" }, { position: "bottom-center", text: "  " }] });
    expect((await pdfText(await savePdf(doc)))[0]).toContain(file);
  });

  test("refuses to print across the margins of an impossibly narrow page", async () => {
    const doc = await openPdf(await samplePdf(1, { size: [42, 200] }));
    await expect(stampPdf(doc, { ...STAMP, stamps: [{ position: "top-left", text: "{file}" }] })).rejects.toThrow(/too narrow/);
  });

  test("a large diagonal watermark is shrunk to fit a small page", async () => {
    const doc = await openPdf(await samplePdf(1));
    await stampPdf(doc, { ...STAMP, fontSize: 60, bold: true, angle: 45, margin: 0, stamps: [{ position: "center", text: "CONFIDENTIAL" }] });
    expect((await pdfText(await savePdf(doc)))[0]).toContain("CONFIDENTIAL");
  });

  test("Bates numbers count stamped pages only", async () => {
    const doc = await openPdf(await samplePdf(3));
    await stampPdf(doc, { ...STAMP, stamps: [{ position: "bottom-right", text: "{bates}" }], pages: new Set([1, 2]), bates: { prefix: "CASE-", start: 1, digits: 4, suffix: "" } });
    const text = await pdfText(await savePdf(doc));
    expect(text[1]).toContain("CASE-0001");
    expect(text[2]).toContain("CASE-0002");
  });

  test("refuses characters the built-in font can't draw", async () => {
    const doc = await openPdf(await samplePdf(1));
    await expect(stampPdf(doc, { ...STAMP, stamps: [{ position: "center", text: "నమూనా" }] })).rejects.toThrow(/can't be drawn/);
  });
});

describe("layout", () => {
  test("rotate selected pages", async () => {
    const doc = await openPdf(await samplePdf(2));
    rotatePages(doc, [1], 90);
    expect(shownSize(doc.getPage(1))).toEqual([400, 300]);
    expect(shownSize(doc.getPage(0))).toEqual([300, 400]);
  });

  test("4-up puts four pages on each A4 sheet and keeps the text", async () => {
    const src = await openPdf(await samplePdf(6));
    const out = await layoutPages(src, nUpSheets(6, 4, [595.28, 841.89], false));
    expect(out.getPageCount()).toBe(2);
    expect(out.getPage(0).getSize()).toEqual({ width: 595.28, height: 841.89 });
    const text = await pdfText(await savePdf(out));
    expect(text[0]).toMatch(/PAGE-1.*PAGE-2.*PAGE-3.*PAGE-4/);
    expect(text[1]).toMatch(/PAGE-5.*PAGE-6/);
  });

  test("2-up uses a landscape sheet with pages side by side", () => {
    const sheets = nUpSheets(2, 2, [595.28, 841.89], true);
    expect(sheets[0]!.width).toBeGreaterThan(sheets[0]!.height);
    expect(sheets[0]!.cells[0]!.y).toBe(sheets[0]!.cells[1]!.y);
  });

  test("booklet sheets hold the right pages, with blanks", async () => {
    const src = await openPdf(await samplePdf(5));
    const out = await layoutPages(src, bookletSheets(5, [595.28, 841.89]));
    expect(out.getPageCount()).toBe(4);
    const text = await pdfText(await savePdf(out));
    expect(text[0]).toBe("PAGE-1");
    expect(text[3]).toMatch(/PAGE-4.*PAGE-5/);
  });

  test("resize to A4 keeps each page's orientation; margins grow the page", async () => {
    const src = await openPdf(await samplePdf(2, { rotate: [0, 90] }));
    const a4 = await layoutPages(src, resizeSheets(src, [595.28, 841.89], 0));
    expect(a4.getPage(0).getSize()).toEqual({ width: 595.28, height: 841.89 });
    expect(a4.getPage(1).getSize()).toEqual({ width: 841.89, height: 595.28 });
    const m = await layoutPages(src, resizeSheets(src, null, 36));
    expect(m.getPage(0).getSize()).toEqual({ width: 372, height: 472 });
    expect((await pdfText(await savePdf(m)))[1]).toBe("PAGE-2");
  });

  test("crop by displayed margins, also on rotated pages", async () => {
    const doc = await openPdf(await samplePdf(2, { rotate: [0, 90] }));
    cropPages(doc, { top: 10, right: 20, bottom: 30, left: 40 });
    expect(shownSize(doc.getPage(0))).toEqual([240, 360]);
    expect(shownSize(doc.getPage(1))).toEqual([340, 260]);
    expect(() => cropPages(doc, { top: 200, right: 0, bottom: 200, left: 0 })).toThrow(/half an inch/);
  });
});

describe("inspection and extraction", () => {
  test("report: version, paper sizes, fonts, size breakdown", async () => {
    const bytes = await samplePdf(2, { size: [595.28, 841.89], noise: 20 });
    const r = inspectPdf(await openPdf(bytes), bytes);
    expect(r.version).toMatch(/^1\.\d$/);
    expect(r.pages.map((p) => p.paper)).toEqual(["A4 portrait", "A4 portrait"]);
    expect(r.fonts).toEqual([expect.objectContaining({ name: "Helvetica", type: "Type1", embedded: false, pages: [1, 2] })]);
    expect(r.size.imageCount).toBe(1);
    expect(r.size.images).toBeGreaterThan(10_000);
    expect(r.colorSpaces).toEqual({ RGB: 1 });
    expect(paperName(612, 792)).toBe("Letter portrait");
    expect(paperName(100, 100)).toBe("Custom");
  });

  test("attachments are listed and their bytes read back", async () => {
    const doc = await PDFDocument.create();
    doc.addPage();
    await doc.attach(new TextEncoder().encode("hello,world\n"), "data.csv", { mimeType: "text/csv", description: "Numbers" });
    const bytes = await doc.save();
    const list = attachmentsOf(await openPdf(bytes));
    expect(list.map((a) => [a.name, a.description])).toEqual([["data.csv", "Numbers"]]);
    expect(new TextDecoder().decode(list[0]!.bytes())).toBe("hello,world\n");
  });

  test("embedded images: Flate RGB as pixels, small ones ignored", async () => {
    const doc = await PDFDocument.create();
    const page = doc.addPage();
    const big = await doc.embedPng(noisePng(10));
    page.drawImage(big, { x: 0, y: 0 });
    const r = extractImages(await openPdf(await doc.save()));
    expect(r.images).toHaveLength(1);
    const img = r.images[0]!;
    expect(img.kind).toBe("pixels");
    if (img.kind === "pixels") expect(img.pixels.length).toBe(img.width * img.height * 3);
  });

  test("ASCII85 wrapped JPEGs keep their exact bytes, while malformed streams are skipped", async () => {
    const doc = await PDFDocument.create();
    doc.addPage();
    const add = (payload: string) => doc.context.register(doc.context.stream(payload, {
      Type: "XObject", Subtype: "Image", Width: 80, Height: 60, ColorSpace: "DeviceRGB", BitsPerComponent: 8,
      Filter: ["ASCII85Decode", "DCTDecode"],
    }));
    // JPEG marker bytes, a compressed group of zeroes, whitespace, then a partial tuple.
    add("s4IA0\nz!WUg~>");
    add("s4IA0z!WUg"); // no end marker
    add("s4IA0z!~>"); // incomplete tuple
    add("s4IA0uuuuu!WUg~>"); // outside the four-byte range
    const { images, skipped } = extractImages(await openPdf(await doc.save()));
    expect(skipped).toBe(3);
    expect(images).toEqual([{ kind: "jpeg", width: 80, height: 60, bytes: Uint8Array.of(255,216,255,224,0,0,0,0,1,255,217) }]);
  });

  test("embedded images: a transparent PNG's alpha mask is not listed as a separate image", async () => {
    const doc = await PDFDocument.create();
    const page = doc.addPage();
    const png = await doc.embedPng(readFileSync(join(__dirname, "../../image-tools/test/fixtures/photo.png")));
    page.drawImage(png, { x: 0, y: 0 });
    const r = extractImages(await openPdf(await doc.save()));
    expect(r.images).toHaveLength(1);
    expect(r.images[0]!.kind).toBe("pixels");
    if (r.images[0]!.kind === "pixels") expect(r.images[0]!.channels).toBe(3);
  });

  test("flatten removes the form fields but keeps their text", async () => {
    const doc = await PDFDocument.create();
    const page = doc.addPage([300, 200]);
    const form = doc.getForm();
    const f = form.createTextField("name");
    f.setText("Jane Example");
    f.addToPage(page, { x: 20, y: 100, width: 200, height: 24, font: await doc.embedFont(StandardFonts.Helvetica) });
    const loaded = await openPdf(await doc.save());
    expect(flattenForms(loaded)).toBe(1);
    expect(loaded.catalog.get(PDFName.of("AcroForm"))).toBeUndefined();
    const out = await savePdf(loaded);
    const again = await PDFDocument.load(out);
    expect(again.getForm().getFields()).toHaveLength(0);
    expect(again.catalog.lookup(PDFName.of("AcroForm"))).toBeDefined();
    expect((await pdfText(out))[0]).toContain("Jane Example");
  });

  test("flatten regenerates a missing appearance from a filled value", async () => {
    const doc = await PDFDocument.create();
    const page = doc.addPage([300, 200]);
    const form = doc.getForm();
    const field = form.createTextField("name");
    field.addToPage(page, { x: 20, y: 100, width: 200, height: 24 });
    field.setText("Toolkit Tester");
    for (const widget of field.acroField.getWidgets()) widget.dict.delete(PDFName.of("AP"));
    form.acroForm.dict.set(PDFName.of("NeedAppearances"), doc.context.obj(true));
    const loaded = await openPdf(await doc.save({ updateFieldAppearances: false }));
    expect(flattenForms(loaded)).toBe(1);
    const out = await savePdf(loaded);
    expect((await pdfText(out))[0]).toContain("Toolkit Tester");
    expect((await openPdf(out)).getForm().getFields()).toHaveLength(0);
  });

  test("flatten honours NeedAppearances when a stored appearance is stale", async () => {
    const doc = await PDFDocument.create();
    const page = doc.addPage([300, 200]);
    const form = doc.getForm();
    const field = form.createTextField("answer");
    field.addToPage(page, { x: 20, y: 100, width: 200, height: 24 });
    field.setText("Old answer");
    form.updateFieldAppearances();
    field.setText("Current answer");
    form.acroForm.dict.set(PDFName.of("NeedAppearances"), doc.context.obj(true));
    const loaded = await openPdf(await doc.save({ updateFieldAppearances: false }));
    expect(flattenForms(loaded)).toBe(1);
    const text = (await pdfText(await savePdf(loaded)))[0];
    expect(text).toContain("Current answer");
    expect(text).not.toContain("Old answer");
  });

  test("flatten refuses to silently erase a value whose missing appearance cannot be generated", async () => {
    const doc = await PDFDocument.create();
    const page = doc.addPage([300, 200]);
    const form = doc.getForm();
    const field = form.createTextField("name");
    field.addToPage(page, { x: 20, y: 100, width: 200, height: 24 });
    field.setText("తెలుగు"); // The built-in fallback font cannot encode these glyphs.
    for (const widget of field.acroField.getWidgets()) widget.dict.delete(PDFName.of("AP"));
    const loaded = await openPdf(await doc.save({ updateFieldAppearances: false }));
    expect(() => flattenForms(loaded)).toThrow(/cannot be safely flattened/);
    expect(loaded.getForm().getFields()).toHaveLength(1);
  });

  test("pickPages with a duplicate order copies pages twice", async () => {
    const src = await openPdf(await samplePdf(2));
    const out = await pickPages(src, duplicateOrder(2, new Set([0]), 1, "after").map((index) => ({ index })));
    expect(await pdfText(await savePdf(out))).toEqual(["PAGE-1", "PAGE-1", "PAGE-2"]);
  });
});

test("counts stored bytes exactly once for shared content and separates unrelated auxiliary streams", async () => {
  const doc = await PDFDocument.create();
  const stream = (size: number, props: Record<string, string | number> = {}) =>
    doc.context.register(doc.context.stream(new Uint8Array(size).fill(32), props));
  const content = stream(57);
  const ref = stream(48, { Type:"XObject", Subtype:"Image", Width:4, Height:4, BitsPerComponent:8, ColorSpace:"DeviceRGB" });
  for (const page of [doc.addPage(),doc.addPage()]) {
    page.node.set(PDFName.of("Contents"),doc.context.obj([content]));
    page.node.set(PDFName.of("Resources"),doc.context.obj({ XObject:{Logo:ref} }));
  }
  doc.context.register(doc.context.obj({Type:"FontDescriptor",FontFile2:stream(111)}));
  stream(39,{Type:"EmbeddedFile"});
  stream(93,{Type:"Metadata",Subtype:"XML"});
  stream(245,{N:3}); // a colour profile is not text or drawings
  const bytes = await doc.save({useObjectStreams:false});
  const report = inspectPdf(await openPdf(bytes),bytes);
  expect(report.size).toEqual({images:48, imageCount:1, fonts:111, content:57, attachments:39, metadata:93, other:bytes.length - 348});
});
