/**
 * Every tool is run for real: the text tools on their own examples, the PDF and image tools on
 * sample files, with the results checked by reading the files back.
 */
import { mkdtempSync, readFileSync, readdirSync, writeFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PDFDocument } from "@cantoo/pdf-lib";
import { META } from "@platform/dev-tools/meta";
import { SPECS } from "@platform/dev-tools/specs";
import { readImageInfo } from "@platform/image-tools/engine";
import { beforeAll, describe, expect, it } from "vitest";
import { allTools } from "../src/catalog";
import { decodePng, encodePng } from "../src/png";
import { McpServer } from "../src/server";
import { samplePdf } from "../../../modules/pdf-tools/test/samples";

const FIX = join(__dirname, "../../../modules/image-tools/test/fixtures");
const server = new McpServer(allTools());
const call = (name: string, args: Record<string, unknown>) => server.callTool(name, args);
const text = (r: { content: { text: string }[] }) => r.content.map((c) => c.text).join("\n");
const pages = async (path: string, password?: string) => (await PDFDocument.load(readFileSync(path), { password, ignoreEncryption: false } as never)).getPageCount();

let dir: string;
beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), "toolkit-mcp-"));
  writeFileSync(join(dir, "a.pdf"), await samplePdf(5, { title: "Secret plan" }));
  writeFileSync(join(dir, "b.pdf"), await samplePdf(3));
  writeFileSync(join(dir, "locked.pdf"), await samplePdf(2, { password: "pw" }));
});

describe("text, data and developer tools: every one runs on its example", () => {
  for (const m of META) {
    if (m.of || !SPECS[m.id]) continue;
    const spec = SPECS[m.id]!;
    it(m.id, async () => {
      const args: Record<string, unknown> = {};
      if (spec.input === "text") {
        const defaults = Object.fromEntries((spec.options ?? []).map((o) => [o.key, o.default]));
        args.input = m.sample ?? (typeof spec.sample === "function" ? spec.sample(defaults) : spec.sample) ?? "Hello world 123";
      }
      if (spec.second?.sample) args.input2 = spec.second.sample;
      if (spec.input === "file") args.file = join(FIX, "photo.png");
      const r = await call(m.id, args);
      expect(r.isError, text(r)).toBeFalsy();
      expect(text(r).length).toBeGreaterThan(0);
    });
  }
  it("known answers", async () => {
    expect(text(await call("base64", { input: "Hello", mode: "encode" }))).toContain("SGVsbG8=");
    expect(text(await call("hash-generator", { input: "abc" }))).toContain("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
    expect(text(await call("roman-numeral-converter", { input: "2026" }))).toContain("MMXXVI");
  });
  it("reads input from a file and saves output to a file", async () => {
    writeFileSync(join(dir, "in.json"), '{"b":1,"a":2}');
    const r = await call("json-formatter", { input_file: join(dir, "in.json"), sort: true, output_file: join(dir, "out.json") });
    expect(r.isError).toBeFalsy();
    expect(JSON.parse(readFileSync(join(dir, "out.json"), "utf8"))).toEqual({ a: 2, b: 1 });
    const again = await call("json-formatter", { input_file: join(dir, "in.json"), output_file: join(dir, "out.json") });
    expect(again.isError).toBe(true);
    expect(text(again)).toMatch(/already exists/);
  });
});

describe("everyday, finance and student tools", () => {
  it("calculates", async () => {
    expect(text(await call("calculator", { expression: "2^10 + sqrt(16)" }))).toBe("1028");
    expect(text(await call("calculator", { expression: "2+" })).length).toBeGreaterThan(0);
    expect((await call("calculator", { expression: "2+" })).isError).toBe(true);
    expect(text(await call("date-calculator", { from: "2024-01-01", to: "2024-12-31" }))).toContain("365 days");
    expect(text(await call("date-calculator", { from: "2024-01-31", add_months: 1 }))).toContain("2024-02-29");
    expect(text(await call("age-calculator", { birth: "2000-02-29", on: "2026-12-06" }))).toMatch(/^26 years/);
    expect(text(await call("unit-converter", { value: 100, from: "c", to: "f" }))).toContain("212");
    expect(text(await call("percentage-calculator", { mode: "of", x: 200, p: 15 }))).toContain("= 30");
    expect(text(await call("percentage-calculator", { mode: "change", x: 50, y: 75 }))).toContain("+50%");
    const pw = text(await call("password-generator", { length: 32, symbols: false }));
    expect(pw.split("\n")[0]).toMatch(/^[A-Za-z0-9]{32}$/);
    expect(text(await call("word-counter", { input: "One two three. Four!" }))).toContain("Words: 4");
    const diff = text(await call("text-compare", { a: "x\ny", b: "x\nz" }));
    expect(diff).toContain("\n- y");
    expect(diff).toContain("\n+ z");
    expect(text(await call("text-cleaner", { input: "b\na\nb", remove_duplicates: true, sort: "asc" }))).toMatch(/^a\nb/);
    expect(text(await call("markdown-to-html", { input: "# Hi\n<script>x</script>" }))).toContain("&lt;script&gt;");
    expect(text(await call("loan-emi-calculator", { principal: 100000, annual_rate: 12, months: 12, schedule: "none" }))).toContain("EMI: 8,884.88");
    expect(text(await call("compound-interest-calculator", { principal: 1000, annual_rate: 10, years: 1, compounding_per_year: 1 }))).toContain("Final balance: 1,100.00");
    expect(text(await call("simple-interest-calculator", { principal: 1000, annual_rate: 5, years: 2 }))).toContain("Interest: 100.00");
    expect(text(await call("savings-goal-calculator", { target: 1200, months: 12 }))).toContain("100.00");
    expect(text(await call("split-bill-calculator", { total: 100, people: 3 }))).toContain("Person 3: 33.33");
    expect(text(await call("salary-converter", { amount: 52000, per: "year" }))).toContain("Per week: 1,000.00");
    expect(text(await call("overtime-calculator", { hours: 45, rate: 20 }))).toContain("Total: 950.00");
    expect(text(await call("gpa-calculator", { courses: [{ credits: 3, grade: "A" }, { credits: 3, grade: "B" }] }))).toContain("GPA: 3.50");
    expect(text(await call("attendance-calculator", { attended: 30, held: 40, minimum_percent: 75 }))).toContain("75.00%");
    expect(text(await call("grade-calculator", { components: [{ weight: 50, score: 80 }, { weight: 50, score: null }], target: 85 }))).toContain("90.00%");
    expect(text(await call("citation-generator", { type: "book", title: "A book", authors: [{ given: "Asha", family: "Rao" }], year: "2020", publisher: "Example Press" }))).toContain("Rao, A.");
  });
});

describe("PDF tools", () => {
  it("info reads pages and metadata", async () => {
    const t = text(await call("pdf-info", { file: join(dir, "a.pdf") }));
    expect(t).toContain("Pages: 5");
    expect(t).toContain("Secret plan");
  });
  it("merge, extract, delete, split, reverse, rotate, interleave", async () => {
    const out = join(dir, "m.pdf");
    expect((await call("pdf-merge", { files: [join(dir, "a.pdf"), join(dir, "b.pdf")], output: out })).isError).toBeFalsy();
    expect(await pages(out)).toBe(8);
    await call("pdf-extract-pages", { file: out, pages: "8, 1-2", output: join(dir, "x.pdf") });
    expect(await pages(join(dir, "x.pdf"))).toBe(3);
    await call("pdf-delete-pages", { file: out, pages: "2-7" });
    expect(await pages(join(dir, "m-trimmed.pdf"))).toBe(2);
    const split = await call("pdf-split", { file: join(dir, "a.pdf"), every: 2, output_dir: join(dir, "split") });
    expect(text(split)).toContain("Wrote 3 files");
    expect(readdirSync(join(dir, "split")).sort()).toEqual(["a-part1.pdf", "a-part2.pdf", "a-part3.pdf"]);
    await call("pdf-reverse", { file: join(dir, "a.pdf") });
    expect(await pages(join(dir, "a-reversed.pdf"))).toBe(5);
    await call("pdf-rotate", { file: join(dir, "b.pdf"), angle: 90, pages: "2" });
    const rot = await PDFDocument.load(readFileSync(join(dir, "b-rotated.pdf")));
    expect(rot.getPages().map((p) => p.getRotation().angle)).toEqual([0, 90, 0]);
    await call("pdf-interleave", { fronts: join(dir, "a.pdf"), backs: join(dir, "b.pdf"), backs_reversed: false });
    expect(await pages(join(dir, "a-interleaved.pdf"))).toBe(8);
  });
  it("never replaces the input or an existing file", async () => {
    const r = await call("pdf-reverse", { file: join(dir, "a.pdf"), output: join(dir, "a.pdf") });
    expect(r.isError).toBe(true);
    expect(text(r)).toMatch(/also an input/);
    expect((await call("pdf-reverse", { file: join(dir, "a.pdf") })).isError).toBe(true);
  });
  it("numbers, stamps, strips metadata, lays out, crops", async () => {
    for (const [tool, args] of [
      ["pdf-page-numbers", { format: "Page {n} of {total}" }],
      ["pdf-stamp", { text: "DRAFT" }],
      ["pdf-remove-metadata", {}],
      ["pdf-n-up", { per_sheet: 4 }],
      ["pdf-booklet", {}],
      ["pdf-resize-pages", { paper: "A4" }],
      ["pdf-crop", { top: 20 }],
    ] as const) {
      const r = await call(tool, { file: join(dir, "a.pdf"), ...args });
      expect(r.isError, `${tool}: ${text(r)}`).toBeFalsy();
      expect(text(r)).toMatch(/Saved /);
    }
    expect(await pages(join(dir, "a-4up.pdf"))).toBe(2);
    expect(text(await call("pdf-info", { file: join(dir, "a-clean.pdf") }))).not.toContain("Secret plan");
    expect(text(await call("pdf-flatten-forms", { file: join(dir, "a.pdf") }))).toMatch(/no form fields/);
  });
  it("protects and unlocks", async () => {
    expect((await call("pdf-info", { file: join(dir, "locked.pdf") })).isError).toBe(true);
    expect(text(await call("pdf-info", { file: join(dir, "locked.pdf"), password: "pw" }))).toContain("Pages: 2");
    await call("pdf-unlock", { file: join(dir, "locked.pdf"), password: "pw" });
    expect(await pages(join(dir, "locked-unlocked.pdf"))).toBe(2);
    await call("pdf-protect", { file: join(dir, "b.pdf"), new_password: "s3cret" });
    expect((await call("pdf-info", { file: join(dir, "b-protected.pdf") })).isError).toBe(true);
    expect(text(await call("pdf-info", { file: join(dir, "b-protected.pdf"), password: "s3cret" }))).toContain("Pages: 3");
  });
  it("makes PDFs from images and text, and gets images back out", async () => {
    const r = await call("images-to-pdf", { files: [join(FIX, "photo.jpg"), join(FIX, "photo.png")], output: join(dir, "imgs.pdf") });
    expect(r.isError, text(r)).toBeFalsy();
    expect(await pages(join(dir, "imgs.pdf"))).toBe(2);
    const ex = await call("pdf-extract-images", { file: join(dir, "imgs.pdf"), output_dir: join(dir, "imgs") });
    expect(text(ex)).toMatch(/^2 images saved/);
    const jpg = readdirSync(join(dir, "imgs")).find((f) => f.endsWith(".jpg"))!;
    const original = readFileSync(join(FIX, "photo.jpg"));
    const extracted = readFileSync(join(dir, "imgs", jpg));
    expect(readImageInfo(original)?.exif?.gps).toBeTruthy();
    expect(readImageInfo(extracted)?.metadata).toEqual([]);
    expect(extracted.includes("ExampleCam")).toBe(false);
    // Compare the compressed scan from the SOS marker onward, excluding the private header.
    const scan = Buffer.from([0xff, 0xda]);
    expect(original.indexOf(scan)).toBeGreaterThan(0);
    expect(extracted.indexOf(scan)).toBeGreaterThan(0);
    expect(extracted.subarray(extracted.indexOf(scan))).toEqual(original.subarray(original.indexOf(scan)));
    expect((await call("images-to-pdf", { files: [join(FIX, "photo.webp")] })).isError).toBe(true);
    await call("text-to-pdf", { input: "Line one\nLine two", output: join(dir, "t.pdf") });
    expect(await pages(join(dir, "t.pdf"))).toBe(1);
    expect(text(await call("pdf-attachments", { file: join(dir, "a.pdf") }))).toMatch(/no attachments/);
  });
});

describe("image tools", () => {
  it("reads information from many formats", async () => {
    for (const f of ["photo.jpg", "photo.png", "photo.webp", "photo.heic", "photo.avif", "photo.gif", "photo.tiff", "photo.bmp"].filter((f) => existsSync(join(FIX, f)))) {
      const r = await call("image-info", { file: join(FIX, f) });
      expect(r.isError, f).toBeFalsy();
      expect(text(r)).toMatch(/Pixels: \d+ × \d+/);
    }
    expect(text(await call("image-info", { file: join(FIX, "not-an-image.jpg") }))).toMatch(/Warning|Type from its bytes/);
  });
  it("removes metadata and sets DPI without changing pixels", async () => {
    const r = await call("image-remove-metadata", { file: join(FIX, "photo.jpg"), output: join(dir, "clean.jpg") });
    expect(r.isError, text(r)).toBeFalsy();
    const info = readImageInfo(new Uint8Array(readFileSync(join(dir, "clean.jpg"))))!;
    expect(info.exif?.gps ?? null).toBeNull();
    await call("image-set-dpi", { file: join(FIX, "photo.png"), dpi: 300, output: join(dir, "300.png") });
    expect(readImageInfo(new Uint8Array(readFileSync(join(dir, "300.png"))))!.dpi?.x).toBe(300);
    expect(decodePng(new Uint8Array(readFileSync(join(dir, "300.png")))).data).toEqual(decodePng(new Uint8Array(readFileSync(join(FIX, "photo.png")))).data);
  });
  it("applies PNG effects", async () => {
    const src = decodePng(new Uint8Array(readFileSync(join(FIX, "photo.png"))));
    for (const [tool, args] of [
      ["image-grayscale", {}], ["image-invert", {}], ["image-sepia", {}], ["image-adjust", { brightness: 10 }], ["image-blur", { radius: 2 }],
      ["image-sharpen", {}], ["image-pixelate", { size: 4 }], ["image-round-corners", { radius: 10 }], ["image-remove-color", { color: "#ffffff" }],
    ] as const) {
      const out = join(dir, `${tool}.png`);
      const r = await call(tool, { file: join(FIX, "photo.png"), output: out, ...args });
      expect(r.isError, `${tool}: ${text(r)}`).toBeFalsy();
      const img = decodePng(new Uint8Array(readFileSync(out)));
      expect([img.width, img.height]).toEqual([src.width, src.height]);
    }
    const g = decodePng(new Uint8Array(readFileSync(join(dir, "image-grayscale.png"))));
    for (let i = 0; i < g.data.length; i += 4) expect(g.data[i]).toBe(g.data[i + 1]);
    await call("image-add-border", { file: join(FIX, "photo.png"), size: 5, output: join(dir, "border.png") });
    expect(decodePng(new Uint8Array(readFileSync(join(dir, "border.png")))).width).toBe(src.width + 10);
    await call("image-square", { file: join(FIX, "photo.png"), output: join(dir, "sq.png") });
    const sq = decodePng(new Uint8Array(readFileSync(join(dir, "sq.png"))));
    expect(sq.width).toBe(sq.height);
    await call("image-crop", { file: join(FIX, "photo.png"), x: 1, y: 2, width: 10, height: 7, output: join(dir, "crop.png") });
    const c = decodePng(new Uint8Array(readFileSync(join(dir, "crop.png"))));
    expect([c.width, c.height]).toEqual([10, 7]);
    expect(Array.from(c.data.subarray(0, 4))).toEqual(Array.from(src.data.subarray((2 * src.width + 1) * 4, (2 * src.width + 1) * 4 + 4)));
    expect(text(await call("image-colors", { file: join(FIX, "photo.png"), count: 3 })).split("\n")).toHaveLength(3);
    expect((await call("image-invert", { file: join(FIX, "photo.jpg") })).isError).toBe(true);
  });
});

describe("PNG codec", () => {
  it("round-trips RGBA, RGB and grey", () => {
    const w = 7, h = 5, data = new Uint8ClampedArray(w * h * 4).map((_, i) => (i * 37) & 255);
    expect(decodePng(encodePng({ data, width: w, height: h })).data).toEqual(data);
    const opaque = data.map((v, i) => (i % 4 === 3 ? 255 : v));
    expect(decodePng(encodePng({ data: opaque, width: w, height: h })).data).toEqual(opaque);
    const grey = new Uint8Array(w * h).map((_, i) => i * 7);
    const g = decodePng(encodePng({ data: grey, width: w, height: h }, 1));
    expect(Array.from(g.data.filter((_, i) => i % 4 === 0))).toEqual(Array.from(grey));
  });
  it("decodes palette, 16-bit and interlaced PNGs made by another encoder", () => {
    for (const f of readdirSync(join(__dirname, "fixtures")).filter((x) => x.endsWith(".png"))) {
      const img = decodePng(new Uint8Array(readFileSync(join(__dirname, "fixtures", f))));
      const expected = JSON.parse(readFileSync(join(__dirname, "fixtures", f.replace(/\.png$/, ".json")), "utf8")) as { width: number; height: number; rgba: number[] };
      expect([img.width, img.height], f).toEqual([expected.width, expected.height]);
      expect(Array.from(img.data), f).toEqual(expected.rgba);
    }
  });
});
