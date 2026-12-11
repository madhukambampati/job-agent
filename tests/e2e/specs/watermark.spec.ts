import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import type { Page } from "@playwright/test";
import { ALL_FORMATS, BufferSource, EncodedPacketSink, Input } from "mediabunny";
import { PDFDocument, rgb } from "@cantoo/pdf-lib";
import { encodeBmp } from "../../../modules/image-tools/src/engine/bmp";
import { pdfRegionPixels, pdfText } from "../../../modules/pdf-tools/test/samples";
import { expect, expectAccessible, test } from "./fixtures";

const background = [20, 160, 220, 255];
function markedImage() {
  const width = 160, height = 120, pixels = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) pixels.set(x >= 112 && x < 144 && y >= 96 && y < 108 ? [0, 0, 0, 255] : background, (y * width + x) * 4);
  return Buffer.from(encodeBmp(pixels, width, height));
}
async function download(page: Page, name: string) {
  const pending = page.waitForEvent("download");
  await page.getByRole("button", { name, exact: true }).click();
  const file = await pending;
  return { bytes: await readFile((await file.path())!), name: file.suggestedFilename() };
}
async function sampleImage(page: Page, bytes: Buffer) {
  return page.evaluate(async (data) => {
    const bitmap = await createImageBitmap(new Blob([new Uint8Array(data)], { type: "image/png" }));
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height), ctx = canvas.getContext("2d")!;
    ctx.drawImage(bitmap, 0, 0); bitmap.close();
    return { width: canvas.width, height: canvas.height, marked: [...ctx.getImageData(125, 102, 1, 1).data], outside: [...ctx.getImageData(10, 10, 1, 1).data] };
  }, [...bytes]);
}

test("watermark section lists three working tools and fits a narrow dark RTL screen", async ({ page }) => {
  await page.goto("/tools?group=watermark");
  await expect(page.locator("a[data-tool-result]")).toHaveCount(3);
  for (const name of ["Image Watermark Repair", "PDF Watermark Repair", "Video Watermark Repair"]) await expect(page.locator("a[data-tool-result]").filter({ hasText: name })).toBeVisible();
  for (const kind of ["image", "pdf", "video"]) {
    await page.goto(`/${kind}-watermark-remover`);
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Watermark Repair");
    await expectAccessible(page);
  }
  await page.setViewportSize({ width: 320, height: 740 });
  await page.evaluate(() => { localStorage.setItem("ui.locale", "ar"); localStorage.setItem("vite-ui-theme", "dark"); });
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.locator("html")).toHaveClass(/dark/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test("image removal changes actual saved pixels, preserves size and supports clean-patch repair", async ({ page }) => {
  await page.goto("/image-watermark-remover");
  await page.getByLabel("Choose an image", { exact: true }).setInputFiles({ name: "mark.bmp", mimeType: "image/bmp", buffer: markedImage() });
  const original = page.getByRole("img", { name: "Original preview", exact: true });
  await expect(original).toBeVisible();
  await page.getByRole("button", { name: "Draw area", exact: true }).click();
  await original.scrollIntoViewIfNeeded();
  const box = (await original.boundingBox())!;
  await page.mouse.move(box.x + box.width * 0.65, box.y + box.height * 0.75);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.95, box.y + box.height * 0.95);
  await page.mouse.up();
  expect(Number(await page.getByLabel("Area X (%)", { exact: true }).inputValue())).toBeCloseTo(65, 0);
  expect(Number(await page.getByLabel("Area height (%)", { exact: true }).inputValue())).toBeCloseTo(20, 0);
  await page.getByRole("button", { name: "Finish drawing", exact: true }).click();
  await page.getByRole("button", { name: "Preview repair", exact: true }).click();
  const first = await download(page, "Download cleaned PNG");
  expect(first.name).toBe("mark-cleaned.png");
  expect(await sampleImage(page, first.bytes)).toEqual({ width: 160, height: 120, marked: background, outside: background });
  const slider = page.getByRole("slider", { name: "Compare original and repaired image", exact: true });
  await slider.focus(); await slider.press("End"); await expect(slider).toHaveValue("100");
  await slider.press("Home"); await expect(slider).toHaveValue("0");
  await page.getByRole("combobox", { name: "Preview zoom", exact: true }).selectOption("200");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect((await download(page, "Download original")).bytes).toEqual(markedImage());
  await page.getByRole("button", { name: "Undo repair", exact: true }).click();
  await expect(slider).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Download cleaned PNG", exact: true })).toHaveCount(0);
  await expectAccessible(page);
  await page.getByLabel("Repair method", { exact: true }).selectOption("patch");
  await expect(page.getByRole("button", { name: "Download cleaned PNG" })).toHaveCount(0);
  await page.getByRole("button", { name: "Preview repair", exact: true }).click();
  expect((await sampleImage(page, (await download(page, "Download cleaned PNG")).bytes)).marked).toEqual(background);
  await page.getByLabel("Clean patch X (%)", { exact: true }).fill("65");
  await page.getByLabel("Clean patch Y (%)", { exact: true }).fill("75");
  await page.getByRole("button", { name: "Preview repair", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("outside the selected area");
  await expect(page.getByRole("button", { name: "Download cleaned PNG" })).toHaveCount(0);
});

test("repair selection supports large move/resize handles, rounded values and keyboard controls", async ({ page }) => {
  await page.goto("/image-watermark-remover");
  await page.getByLabel("Choose an image", { exact: true }).setInputFiles({ name: "mark.bmp", mimeType: "image/bmp", buffer: markedImage() });
  await expect(page.getByRole("img", { name: "Original preview", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Draw area", exact: true }).click();
  const image = (await page.getByRole("img", { name: "Original preview", exact: true }).boundingBox())!;
  const drag = async (kind: string, dx: number, dy: number) => {
    const handle = page.locator(`[data-repair-handle="${kind}"]`);
    await handle.scrollIntoViewIfNeeded();
    const box = (await handle.boundingBox())!;
    expect(box.width).toBeGreaterThanOrEqual(44); expect(box.height).toBeGreaterThanOrEqual(44);
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2 + dx, box.y + box.height / 2 + dy); await page.mouse.up();
  };
  await drag("move", -image.width * 0.123, -image.height * 0.102);
  const x = page.getByLabel("Area X (%)", { exact: true });
  expect(Number(await x.inputValue())).toBeCloseTo(52.7, 0);
  await drag("resize", image.width * 0.043, image.height * 0.032);
  expect(Number(await page.getByLabel("Area width (%)", { exact: true }).inputValue())).toBeCloseTo(34.3, 0);
  for (const label of ["Area X (%)", "Area Y (%)", "Area width (%)", "Area height (%)"]) expect(await page.getByLabel(label, { exact: true }).inputValue()).toMatch(/^\d+(\.\d)?$/);
  await page.getByRole("button", { name: "Finish drawing", exact: true }).click();
  const previous = Number(await x.inputValue());
  const move = page.getByRole("button", { name: "Move area left", exact: true });
  await move.focus(); await move.press("Enter");
  expect(Number(await x.inputValue())).toBeCloseTo(previous - 1, 1);
  await expectAccessible(page);
});

test("image remover rejects non-images and oversized areas without output", async ({ page }) => {
  await page.goto("/image-watermark-remover");
  await page.getByLabel("Choose an image", { exact: true }).setInputFiles({ name: "wrong.png", mimeType: "image/png", buffer: Buffer.from("not an image") });
  await expect(page.getByRole("alert")).toContainText("not an image");
  await page.getByLabel("Choose an image", { exact: true }).setInputFiles({ name: "mark.bmp", mimeType: "image/bmp", buffer: markedImage() });
  await expect(page.getByRole("img", { name: "Original preview", exact: true })).toBeVisible();
  for (const [label, value] of [["Area X (%)", "0"], ["Area Y (%)", "0"], ["Area width (%)", "100"], ["Area height (%)", "100"]]) await page.getByLabel(label!, { exact: true }).fill(value!);
  await page.getByRole("button", { name: "Preview repair", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("clean background");
  await expect(page.getByRole("button", { name: "Download cleaned PNG" })).toHaveCount(0);
});

test("PDF removal changes saved page pixels and excludes covered content; page scope keeps untouched pages", async ({ page }) => {
  test.setTimeout(90_000);
  const doc = await PDFDocument.create();
  for (let i = 1; i <= 2; i++) {
    const sheet = doc.addPage([300, 400]);
    sheet.drawRectangle({ x: 0, y: 0, width: 300, height: 400, color: rgb(20 / 255, 160 / 255, 220 / 255) });
    sheet.drawText(`KEEP PAGE ${i}`, { x: 20, y: 350, size: 12 });
    sheet.drawRectangle({ x: 210, y: 40, width: 60, height: 40, color: rgb(0, 0, 0) });
    sheet.drawText("MARK", { x: 215, y: 50, size: 10, color: rgb(1, 1, 1) });
  }
  await page.goto("/pdf-watermark-remover");
  await page.getByLabel("Choose a PDF", { exact: true }).setInputFiles({ name: "marked.pdf", mimeType: "application/pdf", buffer: Buffer.from(await doc.save()) });
  await expect(page.getByRole("img", { name: "Original page 1", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Repair and save PDF" })).toBeDisabled();
  await page.getByLabel("Apply the same area to", { exact: true }).selectOption("current");
  await page.getByRole("button", { name: "Preview repair", exact: true }).click();
  await expect(page.getByAltText("Result after repair", { exact: true })).toBeVisible();
  await expectAccessible(page);
  await page.getByRole("button", { name: "Repair and save PDF", exact: true }).click();
  const output = (await download(page, "Download marked-cleaned.pdf")).bytes;
  await expect(page.getByRole("combobox", { name: "Use this result in another tool", exact: true })).toHaveCount(1);
  expect((await PDFDocument.load(output)).getPageCount()).toBe(2);
  const text = await pdfText(new Uint8Array(output));
  expect(text[0]).toBe(""); expect(text[1]).toContain("KEEP PAGE 2"); expect(text[1]).toContain("MARK");
  const pixels = (await pdfRegionPixels(new Uint8Array(output), [{ x: 220, y: 330, width: 5, height: 5 }]))[0]!;
  for (let i = 0; i < pixels.length; i += 4) for (let c = 0; c < 3; c++) expect(Math.abs(pixels[i + c]! - background[c]!)).toBeLessThanOrEqual(1);
  await page.getByLabel("Apply the same area to", { exact: true }).selectOption("all");
  await page.getByRole("button", { name: "Preview repair", exact: true }).click();
  await expect(page.getByAltText("Result after repair", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Repair and save PDF", exact: true }).click();
  expect(await pdfText(new Uint8Array((await download(page, "Download marked-cleaned.pdf")).bytes))).toEqual(["", ""]);
});

async function markedVideo(page: Page) {
  return page.evaluate(async () => {
    const canvas = document.createElement("canvas"); canvas.width = 160; canvas.height = 120;
    const ctx = canvas.getContext("2d")!; ctx.fillStyle = "rgb(20,160,220)"; ctx.fillRect(0, 0, 160, 120); ctx.fillStyle = "black"; ctx.fillRect(112, 96, 32, 12);
    const stream = canvas.captureStream(10), chunks: Blob[] = [];
    const recorder = new MediaRecorder(stream, { mimeType: "video/webm;codecs=vp8", videoBitsPerSecond: 300000 });
    recorder.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
    const ended = new Promise<void>((resolve) => { recorder.onstop = () => resolve(); });
    recorder.start();
    // Keep drawing to produce real timestamped frames throughout this synthetic clip.
    const paint = setInterval(() => { ctx.fillStyle = "rgb(20,160,220)"; ctx.fillRect(0, 0, 160, 120); ctx.fillStyle = "black"; ctx.fillRect(112, 96, 32, 12); }, 100);
    await new Promise((resolve) => setTimeout(resolve, 1300)); recorder.stop(); await ended; clearInterval(paint); stream.getTracks().forEach((track) => track.stop());
    return [...new Uint8Array(await new Blob(chunks, { type: "video/webm" }).arrayBuffer())];
  });
}
async function videoFacts(bytes: Buffer) {
  const input = new Input({ source: new BufferSource(bytes), formats: ALL_FORMATS });
  try { const track = await input.getPrimaryVideoTrack(); return { duration: await input.computeDuration(), width: track?.displayWidth, height: track?.displayHeight, codec: track?.codec, audio: (await input.getPrimaryAudioTrack())?.codec }; }
  finally { input.dispose(); }
}
/** Demux saved bytes in Node, then decode native frames without a video element/compositor. */
async function decodedFrames(page: Page, bytes: Buffer) {
  const input = new Input({ source: new BufferSource(bytes), formats: ALL_FORMATS });
  try {
    const track = await input.getPrimaryVideoTrack();
    if (!track) throw new Error("No saved video track");
    const config = await track.getDecoderConfig();
    if (!config) throw new Error("No saved decoder configuration");
    const description = config.description;
    const serialised = { ...config, description: description ? [...(ArrayBuffer.isView(description) ? new Uint8Array(description.buffer, description.byteOffset, description.byteLength) : new Uint8Array(description))] : undefined };
    const packets = [];
    for await (const packet of new EncodedPacketSink(track).packets()) packets.push({ type: packet.type, timestamp: packet.microsecondTimestamp, duration: packet.microsecondDuration, data: [...packet.data] });
    return await page.evaluate(async ({ config, packets }) => {
      const frames: { time: number; marked: number[]; outside: number[] }[] = [];
      let failure = "";
      const decoder = new VideoDecoder({
        output: (frame) => {
          try {
            const canvas = new OffscreenCanvas(frame.displayWidth, frame.displayHeight), context = canvas.getContext("2d")!;
            context.drawImage(frame, 0, 0);
            frames.push({ time: frame.timestamp / 1e6, marked: [...context.getImageData(125, 102, 1, 1).data], outside: [...context.getImageData(10, 10, 1, 1).data] });
          } finally { frame.close(); }
        },
        error: (error) => { failure = error.message; },
      });
      try {
        decoder.configure({ ...config, description: config.description ? new Uint8Array(config.description) : undefined });
        for (const packet of packets) decoder.decode(new EncodedVideoChunk({ ...packet, data: new Uint8Array(packet.data) }));
        await decoder.flush();
        if (failure) throw new Error(failure);
        return frames.sort((a, b) => a.time - b.time);
      } finally { if (decoder.state !== "closed") decoder.close(); }
    }, { config: serialised, packets });
  } finally { input.dispose(); }
}
test("video removal replaces a fixed area in real exported frames and keeps dimensions and timing", async ({ page }, testInfo) => {
  test.setTimeout(120_000);
  await page.goto("/video-watermark-remover");
  const input = Buffer.from(await markedVideo(page));
  await page.getByLabel("Choose a video", { exact: true }).setInputFiles({ name: "marked.webm", mimeType: "video/webm", buffer: input });
  await expect(page.getByRole("img", { name: /^Original frame at/ })).toBeVisible();
  await page.getByLabel("Save as", { exact: true }).selectOption("webm");
  await page.getByRole("button", { name: "Preview repair", exact: true }).click();
  await expect(page.getByAltText("Result after repair")).toBeVisible();
  await expectAccessible(page);
  await page.getByRole("button", { name: "Repair and save video", exact: true }).click();
  const output = (await download(page, "Download cleaned video")).bytes;
  const facts = await videoFacts(output), original = await videoFacts(input);
  expect([facts.width, facts.height]).toEqual([160, 120]); expect(Math.abs(facts.duration - original.duration)).toBeLessThan(0.2);
  const sourceFrames = await decodedFrames(page, input), resultFrames = await decodedFrames(page, output);
  await testInfo.attach("decoded-frame-colours", { body: JSON.stringify({ sourceFrames, resultFrames }), contentType: "application/json" });
  const distance = (a: number[], b: number[]) => Math.max(...a.slice(0, 3).map((value, channel) => Math.abs(value - b[channel]!)));
  expect(sourceFrames.filter((frame) => distance(frame.outside, background) < 12 && distance(frame.marked, [0, 0, 0]) < 12).length, "the source must contain at least five marked blue frames").toBeGreaterThanOrEqual(5);
  expect(resultFrames.length, "decode actual saved frames, independent of HTML video seeking").toBeGreaterThanOrEqual(5);
  const sourceStart = sourceFrames[0]!.time, resultStart = resultFrames[0]!.time;
  for (const frame of resultFrames) {
    const time = frame.time - resultStart;
    const original = sourceFrames.reduce((best, candidate) => Math.abs(candidate.time - sourceStart - time) < Math.abs(best.time - sourceStart - time) ? candidate : best);
    expect(Math.abs(original.time - sourceStart - time), "frame timing").toBeLessThan(0.06);
    expect(distance(frame.outside, original.outside), `unchanged background at ${time}s: ${frame.outside}`).toBeLessThan(12);
    expect(distance(frame.marked, original.outside), `repaired pixels at ${time}s: ${frame.marked}`).toBeLessThan(12);
  }
});

test("video watermark MP4 export preserves supported sound and reports H.264", async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto("/video-watermark-remover");
  await page.getByLabel("Choose a video", { exact: true }).setInputFiles(fileURLToPath(new URL("../fixtures/clip.mp4", import.meta.url)));
  await expect(page.getByRole("img", { name: /^Original frame at/ })).toBeVisible();
  await page.getByRole("button", { name: "Preview repair", exact: true }).click();
  await expect(page.getByAltText("Result after repair")).toBeVisible();
  await page.getByRole("button", { name: "Repair and save video", exact: true }).click();
  const output = await videoFacts((await download(page, "Download cleaned video")).bytes);
  expect(output.codec).toBe("avc");
  expect(["aac", "opus"]).toContain(output.audio);
  if (output.audio === "opus") await expect(page.getByRole("region", { name: "Repair result" })).toContainText("can't encode AAC"); expect([output.width, output.height]).toEqual([320, 240]); expect(output.duration).toBeGreaterThan(2.8); expect(output.duration).toBeLessThan(3.3);
});

test.describe("repair cancellation", () => {
  test.use({ serviceWorkers: "block" });
test("cancelling a repair discards output and the worker can be used again", async ({ page }) => {
  await page.goto("/image-watermark-remover");
  await page.getByLabel("Choose an image", { exact: true }).setInputFiles({ name: "mark.bmp", mimeType: "image/bmp", buffer: markedImage() });
  await expect(page.getByRole("img", { name: "Original preview", exact: true })).toBeVisible();
  let release!: () => void, arrived = false;
  const held = new Promise<void>((resolve) => { release = resolve; });
  await page.route("**/assets/repair.worker-*.js", async (route) => { arrived = true; await held; await route.continue().catch(() => {}); });
  try {
    await page.getByRole("button", { name: "Preview repair", exact: true }).click();
    await expect.poll(() => arrived).toBe(true);
    await page.getByRole("button", { name: "Cancel", exact: true }).click();
    await expect(page.getByRole("alert")).toContainText("Cancelled");
    await expect(page.getByRole("button", { name: "Download cleaned PNG" })).toHaveCount(0);
  } finally { release(); await page.unroute("**/assets/repair.worker-*.js"); }
  await page.getByRole("button", { name: "Preview repair", exact: true }).click();
  expect((await sampleImage(page, (await download(page, "Download cleaned PNG")).bytes)).marked).toEqual(background);
});

});

test("an image repair and reload work offline after the tool and worker are cached", async ({ page, context }) => {
  await page.goto("/image-watermark-remover");
  await page.getByLabel("Choose an image", { exact: true }).setInputFiles({ name: "mark.bmp", mimeType: "image/bmp", buffer: markedImage() });
  await expect(page.getByRole("img", { name: "Original preview", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Preview repair", exact: true }).click();
  await expect(page.getByRole("button", { name: "Download cleaned PNG", exact: true })).toBeVisible();
  test.setTimeout(120_000);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
  // Wait for all hashed chunks, including shared lazy imports, rather than only the worker file.
  await expect.poll(() => page.evaluate(async () => {
    const reg = await navigator.serviceWorker.ready;
    return new Promise<string>((resolve) => {
      const listener = (event: MessageEvent) => {
        if (event.data?.type === "status") { navigator.serviceWorker.removeEventListener("message", listener); resolve(`${event.data.cached}/${event.data.total}`); }
      };
      navigator.serviceWorker.addEventListener("message", listener);
      reg.active!.postMessage({ type: "status" });
    });
  }), { timeout: 60_000, intervals: [500] }).toMatch(/^(\d+)\/\1$/);
  // Cached assets are observable; do not race the service worker's background precache.
  await expect.poll(() => page.evaluate(async () => {
    const keys = await caches.keys();
    for (const key of keys) { const cache = await caches.open(key); const urls = (await cache.keys()).map((r) => r.url); if (urls.some((url) => /repair.worker-.*\.js$/.test(url))) return true; }
    return false;
  }), { timeout: 30_000 }).toBe(true);
  await context.setOffline(true);
  try {
    await page.reload();
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Image Watermark Repair");
    await page.getByLabel("Choose an image", { exact: true }).setInputFiles({ name: "mark.bmp", mimeType: "image/bmp", buffer: markedImage() });
    await expect(page.getByRole("img", { name: "Original preview", exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Preview repair", exact: true }).click();
    expect((await sampleImage(page, (await download(page, "Download cleaned PNG")).bytes)).marked).toEqual(background);
  } finally { await context.setOffline(false); }
});
