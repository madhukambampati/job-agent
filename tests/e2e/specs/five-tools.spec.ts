import { readFile } from "node:fs/promises";
import type { Page } from "@playwright/test";
import { PDFDocument } from "@cantoo/pdf-lib";
import { ALL_FORMATS, BufferSource, Input } from "mediabunny";
import zxing from "@zxing/library";
import { encodeWav, tone } from "../../../modules/media/src/audio/engine";
import { expect, expectAccessible, test } from "./fixtures";

const { BarcodeFormat, BinaryBitmap, DecodeHintType, HybridBinarizer, MultiFormatReader, RGBLuminanceSource } = zxing;
const fixture = (name: string) => new URL(`../fixtures/${name}`, import.meta.url).pathname;
async function save(page: Page, within = page.locator("main"), n = 0) {
  const [dl] = await Promise.all([page.waitForEvent("download"), within.getByRole("button", { name: /^Download/ }).nth(n).click()]);
  return { name: dl.suggestedFilename(), bytes: await readFile((await dl.path())!) };
}
const text = (b: Buffer) => b.toString("utf8");
const picker = (page: Page) => page.locator('main input[type="file"]').first();
const box = (page: Page, name: string, mimeType: string, body: string) => picker(page).setInputFiles({ name, mimeType, buffer: Buffer.from(body) });
const noSideScroll = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);

const ROUTES = ["word-to-pdf", "barcode-generator", "mp3-converter", "excel-converter", "excel-to-csv", "csv-to-excel", "python-playground", "sql-playground"];
test("new pages open, are accessible and fit a 320 px screen", async ({ page }) => {
  test.slow();
  for (const r of ROUTES) {
    await page.goto(`/${r}`);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expectAccessible(page);
    const size = page.viewportSize()!;
    await page.setViewportSize({ width: 320, height: 700 });
    await noSideScroll(page);
    await page.setViewportSize(size);
  }
});

test.describe("Word to PDF", () => {
  test("keeps pages, text, page numbers and says what became a picture", async ({ page }) => {
    await page.goto("/word-to-pdf");
    await picker(page).setInputFiles(fixture("report.docx"));
    await page.getByRole("button", { name: "Convert to PDF" }).click();
    await expect(page.getByRole("heading", { name: "What to check" })).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText(/can't be searched or copied/).first()).toBeVisible();
    const preview = page.getByRole("region", { name: "Saved PDF preview" });
    await preview.scrollIntoViewIfNeeded();
    await expect(preview.getByRole("img")).toBeVisible({ timeout: 15_000 });
    await expectAccessible(page);
    const { name, bytes } = await save(page);
    expect(name).toBe("report.pdf");
    const doc = await PDFDocument.load(bytes);
    expect(doc.getPageCount()).toBe(3);
    // Read it back with the site's own PDF reader.
    await page.goto("/pdf-to-text");
    await picker(page).setInputFiles({ name, mimeType: "application/pdf", buffer: bytes });
    await page.getByRole("button", { name: "Extract text" }).click();
    const out = page.locator("main textarea, main pre").first();
    await expect.poll(async () => await out.evaluate(e => (e as HTMLTextAreaElement).value ?? e.textContent)).toContain("Quarterly Report");
    const got = await out.evaluate(e => (e as HTMLTextAreaElement).value ?? e.textContent ?? "");
    for (const s of ["Item 40", "Page 2 of 3", "Last page"]) expect(got.replace(/\s+/g, " ")).toContain(s);
  });
  test("refuses .doc and files that only look like .docx", async ({ page }) => {
    await page.goto("/word-to-pdf");
    await picker(page).setInputFiles([{ name: "old.docx", mimeType: "", buffer: Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 1, 2]) }, { name: "fake.docx", mimeType: "", buffer: Buffer.from("hello") }]);
    await page.getByRole("button", { name: "Convert to PDF" }).click();
    await expect(page.getByRole("alert")).toContainText("save it as .docx");
    await expect(page.getByRole("alert")).toContainText("isn't a Word document");
  });
  test("the home page suggests it for a Word file", async ({ page }) => {
    await page.goto("/");
    await page.locator('input[type="file"]').first().setInputFiles(fixture("report.docx"));
    await page.getByRole("button", { name: "Word to PDF" }).click();
    await expect(page).toHaveURL(/word-to-pdf/);
    await expect(page.getByText("report.docx", { exact: true })).toBeVisible();
  });
});

test.describe("Barcode generator", () => {
  // An independent decoder (ZXing) reads what the page saved.
  async function scan(page: Page, png: Buffer): Promise<{ text: string; format: string }> {
    const { data, width, height } = await page.evaluate(async (b64) => {
      const bmp = await createImageBitmap(await (await new Promise<Blob>(r => { const s = atob(b64); r(new Blob([Uint8Array.from(s, c => c.charCodeAt(0))], { type: "image/png" })); })).slice());
      const c = new OffscreenCanvas(bmp.width, bmp.height), x = c.getContext("2d")!;
      x.drawImage(bmp, 0, 0);
      const d = x.getImageData(0, 0, bmp.width, bmp.height).data, out: number[] = [];
      for (let i = 0; i < d.length; i += 4) out.push(d[i]!);
      return { data: out, width: bmp.width, height: bmp.height };
    }, png.toString("base64"));
    const reader = new MultiFormatReader();
    const r = reader.decode(new BinaryBitmap(new HybridBinarizer(new RGBLuminanceSource(Uint8ClampedArray.from(data), width, height))), new Map<unknown, unknown>([[DecodeHintType.TRY_HARDER, true], [DecodeHintType.POSSIBLE_FORMATS, [BarcodeFormat.CODE_128, BarcodeFormat.EAN_13, BarcodeFormat.EAN_8, BarcodeFormat.UPC_A, BarcodeFormat.ITF, BarcodeFormat.CODE_39]]] as [unknown, unknown][]));
    return { text: r.getText(), format: BarcodeFormat[r.getBarcodeFormat()]! };
  }
  test("saves barcodes that a separate decoder reads", async ({ page }) => {
    await page.goto("/barcode-generator");
    for (const [type, value, want, format] of [
      ["CODE128", "ABC-1234 x", "ABC-1234 x", "CODE_128"], ["EAN13", "590123412345", "5901234123457", "EAN_13"], ["ISBN", "0-306-40615-2", "9780306406157", "EAN_13"],
      ["EAN8", "9638507", "96385074", "EAN_8"], ["ITF14", "1540014128876", "15400141288763", "ITF"], ["CODE39", "ITEM 42", "ITEM 42", "CODE_39"],
    ] as const) {
      await page.getByLabel("Barcode type").selectOption(type);
      await page.getByLabel("Values, one per line").fill(value);
      await page.getByRole("button", { name: "Create barcode" }).click();
      await expect(page.getByRole("heading", { name: "Your barcode" })).toBeVisible();
      const { name, bytes } = await save(page);
      expect(name).toMatch(/^barcode-.*\.png$/);
      expect(await scan(page, bytes), type).toEqual({ text: want, format });
    }
    // UPC-A is an EAN-13 with a leading zero; decoders report either.
    await page.getByLabel("Barcode type").selectOption("UPC");
    await page.getByLabel("Values, one per line").fill("03600029145");
    await page.getByRole("button", { name: "Create barcode" }).click();
    expect((await scan(page, (await save(page)).bytes)).text).toMatch(/^0?036000291452$/);
    await expectAccessible(page);
  });
  test("explains mistakes and makes many at once", async ({ page }) => {
    await page.goto("/barcode-generator");
    await page.getByLabel("Barcode type").selectOption("EAN13");
    await page.getByLabel("Values, one per line").fill("5901234123450\n590123412345");
    await page.getByRole("button", { name: "Create 2 barcodes" }).click();
    await expect(page.getByRole("alert")).toContainText("The last digit should be 7");
    await page.getByLabel("Barcode type").selectOption("CODE128");
    await page.getByLabel("Values, one per line").fill("A-1\nA-2\nA-3");
    await page.getByRole("button", { name: "Create 3 barcodes" }).click();
    const { name, bytes } = await save(page);
    expect(name).toBe("barcodes.zip");
    for (const f of ["barcode-A-1.png", "barcode-A-3.svg"]) expect(bytes.includes(f)).toBe(true);
  });
});

test.describe("MP3", () => {
  const wav = (rate: number, ch: 1 | 2 = 2) => ({ name: "tone.wav", mimeType: "audio/wav", buffer: Buffer.from(encodeWav(tone(440, 2, rate, 0.5, ch))) });
  async function inspect(bytes: Buffer) {
    const input = new Input({ source: new BufferSource(bytes), formats: ALL_FORMATS });
    const a = (await input.getPrimaryAudioTrack())!;
    return { codec: a.codec, rate: a.sampleRate, channels: a.numberOfChannels, seconds: await input.computeDuration() };
  }
  test("converter writes a playable MP3 at the chosen quality", async ({ page }) => {
    await page.goto("/mp3-converter");
    await picker(page).setInputFiles(wav(44100));
    await expect(page.getByLabel("Convert to")).toHaveValue("mp3");
    await page.getByLabel("MP3 quality").selectOption("128");
    await page.getByRole("button", { name: /^Convert/ }).click();
    const { name, bytes } = await save(page);
    expect(name).toBe("tone.mp3");
    const preview = page.getByLabel("Play tone.mp3", { exact: true });
    await expect(preview).toBeVisible();
    const player = page.locator("main audio").first();
    if (!await player.evaluate((el: HTMLAudioElement) => el.controls)) {
      await preview.getByRole("button", { name: "Mute", exact: true }).click();
      await preview.getByRole("button", { name: "Play", exact: true }).click();
      await expect.poll(() => player.evaluate((el: HTMLAudioElement) => el.currentTime)).toBeGreaterThan(0.1);
      await preview.getByRole("button", { name: "Pause", exact: true }).click();
      await expect.poll(() => player.evaluate((el: HTMLAudioElement) => el.paused && el.muted)).toBe(true);
      const seek = preview.getByRole("slider", { name: "Playback position" });
      await seek.press("Home");
      await expect.poll(() => player.evaluate((el: HTMLAudioElement) => el.currentTime)).toBeLessThan(0.1);
      await preview.getByLabel("Playback speed").selectOption("1.25");
      expect(await player.evaluate((el: HTMLAudioElement) => el.playbackRate)).toBe(1.25);
      await expectAccessible(page);
    }
    await player.evaluate(async (el: HTMLAudioElement) => { el.muted = true; await el.play(); });
    await expect.poll(() => player.evaluate((el: HTMLAudioElement) => el.currentTime)).toBeGreaterThan(0.1);
    expect(await player.evaluate((el: HTMLAudioElement) => { el.pause(); return el.paused && !el.error; })).toBe(true);
    const got = await inspect(bytes);
    expect(got).toMatchObject({ codec: "mp3", rate: 44100, channels: 2 });
    expect(got.seconds).toBeGreaterThan(1.95);
    expect(got.seconds).toBeLessThan(2.15);
    expect(bytes.length).toBeGreaterThan(28_000);
    expect(bytes.length).toBeLessThan(38_000);
    // The browser's own decoder hears a 440 Hz tone at the original level.
    const heard = await page.evaluate(async (b64) => {
      const s = atob(b64), ctx = new OfflineAudioContext(1, 44100, 44100);
      const d = (await ctx.decodeAudioData(Uint8Array.from(s, c => c.charCodeAt(0)).buffer)).getChannelData(0);
      let cross = 0, peak = 0;
      for (let i = 22050; i < 66150; i++) { if (d[i - 1]! < 0 && d[i]! >= 0) cross++; peak = Math.max(peak, Math.abs(d[i]!)); }
      return { cross, peak };
    }, bytes.toString("base64"));
    expect(heard.cross).toBeGreaterThan(437);
    expect(heard.cross).toBeLessThan(443);
    expect(heard.peak).toBeGreaterThan(0.45);
    expect(heard.peak).toBeLessThan(0.55);
  });
  test("handles unusual sample rates, mono, the studio and video sound", async ({ page }) => {
    await page.goto("/mp3-converter");
    await picker(page).setInputFiles(wav(96000, 1));
    await page.getByRole("button", { name: /^Convert/ }).click();
    expect(await inspect((await save(page)).bytes)).toMatchObject({ codec: "mp3", rate: 48000, channels: 1 });

    await page.goto("/audio-studio");
    await page.getByLabel("Add audio files").first().setInputFiles(wav(44100));
    await page.getByLabel("Format").selectOption("mp3");
    const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Export mix" }).click()]);
    expect(dl.suggestedFilename()).toMatch(/\.mp3$/);
    expect(await inspect(await readFile((await dl.path())!))).toMatchObject({ codec: "mp3", rate: 48000 });

    await page.goto("/extract-audio-from-video");
    await picker(page).setInputFiles(fixture("clip.webm"));
    await page.getByLabel("Audio format").selectOption("mp3");
    await page.getByRole("button", { name: "Extract audio" }).click();
    const out = await save(page);
    expect(out.name).toMatch(/\.mp3$/);
    expect((await inspect(out.bytes)).codec).toBe("mp3");
  });
});

test.describe("Excel", () => {
  test("workbook to CSV and JSON", async ({ page }) => {
    await page.goto("/excel-to-csv");
    await picker(page).setInputFiles(fixture("book.xlsx"));
    await expect(page.getByRole("region", { name: "Table preview" })).toContainText("తెలుగు");
    await page.getByRole("button", { name: "Convert to CSV" }).click();
    let out = await save(page);
    expect(out.name).toBe("book.csv");
    expect(text(out.bytes)).toBe("\uFEFFDate,Code,Amount,Paid,Note\r\n2026-01-31,007,1250.5,true,తెలుగు\r\n2026-02-01 14:30:00,'=SUM,-3,false,\"say \"\"hi\"\", ok\"\r\n");
    await page.getByLabel("Save as").selectOption("json");
    await page.getByRole("button", { name: "Convert to JSON" }).click();
    out = await save(page);
    expect(JSON.parse(text(out.bytes))[1]).toEqual({ Date: "2026-02-01 14:30:00", Code: "=SUM", Amount: -3, Paid: false, Note: 'say "hi", ok' });
    await page.getByLabel("Save as").selectOption("csv");
    await page.getByLabel("Sheet", { exact: true }).selectOption("all");
    await page.getByRole("button", { name: "Convert to CSV" }).click();
    out = await save(page);
    expect(out.name).toBe("book-sheets.zip");
    for (const f of ["book-Sales.csv", "book-Second.csv"]) expect(out.bytes.includes(f)).toBe(true);
    await expectAccessible(page);
  });
  test("CSV to Excel and back keeps every value", async ({ page }) => {
    const csv = 'id,name,score\r\n007,"Asha, R",12.5\r\n12345678901234567890,=1+1,-4\r\n';
    await page.goto("/csv-to-excel");
    await box(page, "data.csv", "text/csv", csv);
    await page.getByRole("button", { name: "Make Excel file" }).click();
    const book = await save(page);
    expect(book.name).toBe("data.xlsx");
    await page.goto("/excel-converter");
    await picker(page).setInputFiles({ name: book.name, mimeType: "", buffer: book.bytes });
    await page.getByLabel(/Protect against spreadsheet formulas/).uncheck();
    await page.getByRole("button", { name: "Convert to CSV" }).click();
    expect(text((await save(page)).bytes)).toBe("\uFEFF" + csv);
  });
  test("explains files it can't read", async ({ page }) => {
    await page.goto("/excel-converter");
    await box(page, "x.xlsx", "", "not a workbook");
    await expect(page.getByRole("alert")).toContainText("isn't an Excel workbook");
  });
});

test.describe("Python playground", () => {
  const run = async (page: Page, code: string) => {
    await page.getByLabel("Python code").fill(code);
    await page.getByRole("button", { name: "Run", exact: true }).click();
  };
  test("downloads nothing until asked, then runs code, input and errors", async ({ page, guard }) => {
    test.setTimeout(120_000);
    await page.goto("/python-playground");
    await expect(page.getByText(/about 14 MB/).first()).toBeVisible();
    expect(guard.requests.some(u => u.includes("/python/3"))).toBe(false);
    const log = page.getByRole("log");
    await page.getByLabel("Start from an example").selectOption({ label: "Ask for input" });
    await page.getByRole("button", { name: "Run", exact: true }).click();
    await expect(log).toContainText("Asha, next year you will be 22.", { timeout: 60_000 });
    await expect(page.getByRole("status").filter({ hasText: /^Finished in/ })).toBeVisible();
    await run(page, 'x = 1\ndef f():\n    return x / 0\nprint("before")\nf()');
    await expect(log).toContainText("before");
    await expect(log).toContainText('File "main.py", line 3, in f');
    await expect(log).toContainText("ZeroDivisionError");
    await expect(log).not.toContainText("_pyodide");
    // Variables don't leak into the next run, and the standard library works.
    await run(page, "import sqlite3, json, sys\nprint('x' in globals(), sys.version_info[:2])\nprint(json.dumps(sqlite3.connect(':memory:').execute('select 6*7').fetchone()))");
    await expect(log).toContainText("False (3, 14)");
    await expect(log).toContainText("[42]");
    await expectAccessible(page);
  });
  test("code can't reach the network or the site's data, and Stop works", async ({ page, guard }) => {
    test.setTimeout(120_000);
    await page.goto("/python-playground");
    const sockets: string[] = [];
    page.on("websocket", socket => sockets.push(socket.url()));
    const log = page.getByRole("log");
    await run(page, `import js
print([n for n in ("fetch", "indexedDB", "caches", "postMessage", "XMLHttpRequest") if hasattr(js, n)])
import urllib.request
try:
    urllib.request.urlopen("https://example.com/leak")
    print("REACHED")
except Exception as e:
    print("blocked", type(e).__name__)
try:
    from pyodide.http import pyfetch
    await pyfetch("https://example.com/leak2")
    print("REACHED")
except BaseException as e:
    print("blocked again")`);
    await expect(log).toContainText("blocked again", { timeout: 60_000 });
    await expect(log).toContainText("[]");
    await expect(log).not.toContainText("REACHED");
    expect(guard.requests.some(u => u.includes("leak"))).toBe(false);
    expect(sockets).toEqual([]);
    await run(page, "while True: pass");
    await expect(page.getByRole("status").filter({ hasText: "Running…" })).toBeVisible();
    await page.getByRole("button", { name: "Stop" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Stopped." })).toBeVisible();
    await run(page, "while True: print('spam' * 20)");
    await expect(page.getByRole("status").filter({ hasText: "printed too much" })).toBeVisible({ timeout: 60_000 });
    await run(page, "print('back')");
    await expect(log).toHaveText("back", { timeout: 60_000 });
  });
});

test.describe("SQL playground", () => {
  test("leaving during SQLite startup and going back opens a working database", async ({ page }) => {
    const loading = page.waitForRequest(r => new URL(r.url()).pathname.endsWith(".wasm"));
    await page.goto("/sql-playground");
    await loading;
    await page.goto("/image-to-text");
    await expect(page.getByRole("region", { name: "Download the model" })).toBeVisible();
    await page.goBack();
    await expect(page.getByRole("status").filter({ hasText: "Ready." })).toBeVisible();
    await page.getByLabel("SQL", { exact: true }).fill("SELECT 19217 AS sample");
    await page.getByRole("button", { name: "Run", exact: true }).click();
    await expect(page.getByRole("region", { name: "Result", exact: true }).getByText("19217", { exact: true })).toBeVisible();
  });

  test("runs queries, reports errors, saves CSV and reopens a saved database", async ({ page }) => {
    await page.goto("/sql-playground");
    const run = page.getByRole("button", { name: "Run", exact: true });
    await expect(page.getByRole("status").filter({ hasText: "Ready." })).toBeVisible();
    await page.getByLabel("Start from an example").selectOption({ label: "Customers with no orders" });
    await run.click();
    const result = page.getByRole("region", { name: "Result", exact: true });
    await expect(result).toContainText("1 row");
    await expect(result).toContainText("Luis");
    await page.getByLabel("SQL", { exact: true }).fill("CREATE TABLE t (a TEXT, b INTEGER); INSERT INTO t VALUES ('=x', NULL), ('y', 2); SELECT * FROM t;");
    await run.click();
    await expect(page.getByText(/2 rows changed/)).toBeVisible();
    await result.getByRole("button", { name: "Save as CSV" }).click();
    expect(text((await save(page, result)).bytes)).toBe("\uFEFFa,b\r\n'=x,\r\ny,2\r\n");
    await expectAccessible(page);
    await page.getByRole("button", { name: "Save database" }).click();
    const tables = page.getByRole("region", { name: "Tables" });
    const db = await save(page, tables);
    expect(db.bytes.subarray(0, 15).toString()).toBe("SQLite format 3");
    await page.getByRole("button", { name: "Empty database" }).click();
    await expect(tables).toContainText("No tables yet");
    await page.getByText("Open your own SQLite file", { exact: true }).click();
    await picker(page).setInputFiles({ name: "mine.sqlite", mimeType: "", buffer: db.bytes });
    await expect(tables).toContainText("mine.sqlite");
    await expect(tables).toContainText("customers");
    await page.getByLabel("SQL", { exact: true }).fill("SELECT 1; SELEC 2;");
    await run.click();
    await expect(page.getByRole("alert")).toContainText('near "SELEC": syntax error');
    await picker(page).setInputFiles({ name: "bad.sqlite", mimeType: "", buffer: Buffer.from("not a database at all".repeat(100)) });
    await expect(page.getByRole("alert")).toContainText("isn't a SQLite database");
  });
  test("Stop ends a query that never finishes", async ({ page }) => {
    await page.goto("/sql-playground");
    await expect(page.getByRole("status").filter({ hasText: "Ready." })).toBeVisible();
    await page.getByLabel("SQL", { exact: true }).fill("WITH RECURSIVE r(n) AS (SELECT 1 UNION ALL SELECT n+1 FROM r) SELECT count(*) FROM r;");
    await page.getByRole("button", { name: "Run", exact: true }).click();
    await page.getByRole("button", { name: "Stop" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Stopped." })).toBeVisible();
  });
});

test("Python works offline after its first run", async ({ page, context, isMobile }) => {
  test.skip(isMobile, "Service worker behaviour doesn't depend on the viewport.");
  test.setTimeout(150_000);
  await page.goto("/settings");
  await page.getByRole("button", { name: /Download everything for offline use/ }).click();
  await expect(page.getByText(/Ready offline: (\d+) of \1 files/)).toBeVisible({ timeout: 90_000 });
  await page.goto("/python-playground");
  const run = async (code: string, want: string) => {
    await page.getByLabel("Python code").fill(code);
    await page.getByRole("button", { name: "Run", exact: true }).click();
    await expect(page.getByRole("log")).toHaveText(want, { timeout: 60_000 });
  };
  await run("print(6 * 7)", "42");
  await expect.poll(() => page.evaluate(async () => (await (await caches.open("runtime-v2")).keys()).filter(r => r.url.includes("/python/")).length)).toBe(5);
  await context.setOffline(true);
  await page.reload();
  await run("import statistics\nprint(statistics.mean([1, 2, 6]))", "3");
});
