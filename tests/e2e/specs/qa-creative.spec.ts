import { readFile } from "node:fs/promises";
import type { Page } from "@playwright/test";
import { ALL_FORMATS, BufferSource, BufferTarget, EncodedPacket, EncodedVideoPacketSource, Input, Mp4OutputFormat, Output, WebMOutputFormat } from "mediabunny";
import { portraitPng } from "../../../modules/gov-center/test/samples";
import { readImageInfo } from "../../../modules/image-tools/src/engine";
import { expect, test } from "./fixtures";

// A single two-second frame exposes cuts that copy the entire original packet.
// Generate the fixture locally so the test has no external assets or camera access.
async function stillVideo(page: Page, width: number, height: number, format: "webm" | "mp4") {
  const encoded = await page.evaluate(async ({ width, height, format }) => {
    const canvas = new OffscreenCanvas(width, height);
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "teal";
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, width / 3, height / 2);
    // Match the output codec so a packet-only copy would reproduce an overlong cut.
    const codec = format === "mp4" ? "avc1.420028" : width > 1024 ? "vp09.00.50.08" : "vp09.00.20.08";
    const bytes: number[] = [], description: number[] = [];
    const encoder = new VideoEncoder({
      output(chunk, meta) {
        const data = new Uint8Array(chunk.byteLength);
        chunk.copyTo(data);
        bytes.push(...data);
        const config = meta?.decoderConfig?.description;
        if (config) description.push(...new Uint8Array(config as ArrayBuffer));
      },
      error(error) { throw error; },
    });
    encoder.configure({ codec, width, height, framerate: 1, bitrate: 1_000_000 });
    const frame = new VideoFrame(canvas, { timestamp: 0, duration: 2_000_000 });
    encoder.encode(frame, { keyFrame: true });
    frame.close();
    await encoder.flush();
    encoder.close();
    return { bytes, description, codec };
  }, { width, height, format });
  const output = new Output({ format: format === "mp4" ? new Mp4OutputFormat() : new WebMOutputFormat(), target: new BufferTarget() });
  const source = new EncodedVideoPacketSource(format === "mp4" ? "avc" : "vp9");
  output.addVideoTrack(source);
  await output.start();
  await source.add(new EncodedPacket(Uint8Array.from(encoded.bytes), "key", 0, 2), {
    decoderConfig: {
      codec: encoded.codec, codedWidth: width, codedHeight: height,
      description: encoded.description.length ? Uint8Array.from(encoded.description) : undefined,
    },
  });
  await output.finalize();
  return { name: "still." + format, mimeType: "video/" + format, buffer: Buffer.from(output.target.buffer!) };
}

async function download(page: Page, name: RegExp) {
  const [file] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name }).click(),
  ]);
  return readFile((await file.path())!);
}

for (const [format, width, height, target] of [["webm", 2880, 1444, 720], ["mp4", 1920, 1080, 480]] as const) {
  test("Good quality compression downscales " + format + " and exports the requested dimensions", async ({ page }) => {
    test.setTimeout(120_000);
    await page.goto("/compress-video");
    const fixture = await stillVideo(page, width, height, format);
    await page.getByLabel("Choose a video", { exact: true }).setInputFiles(fixture);
    await page.getByLabel("Quality", { exact: true }).selectOption({ label: "Good" });
    await page.getByLabel("Size", { exact: true }).selectOption(String(target));
    await page.getByRole("button", { name: "Compress video", exact: true }).click();
    const bytes = await download(page, /^Download .*still-smaller\./);
    const input = new Input({ source: new BufferSource(bytes), formats: ALL_FORMATS });
    try {
      const video = await input.getPrimaryVideoTrack();
      expect(video?.displayHeight).toBe(target);
      expect(video?.displayWidth).toBe(2 * Math.round(width * target / height / 2));
      expect((await input.getFormat()).name).toBe(format === "mp4" ? "MP4" : "WebM");
      expect(await input.computeDuration()).toBeCloseTo(2, 1);
    } finally { input.dispose(); }
    await page.getByRole("button", { name: "Try another setting" }).click();
    await expect(page.getByText(/^Video: /)).toHaveCount(0);
  });
}

test("single-frame WebM splits into two one-second files and action changes clear the old codec", async ({ page }) => {
  test.setTimeout(60_000);
  await page.goto("/video-tools");
  const task = page.getByLabel("What do you want to do?");
  await task.selectOption("split");
  await page.getByLabel("Choose a video", { exact: true }).setInputFiles(await stillVideo(page, 320, 240, "webm"));
  await page.getByLabel("Cut at (seconds, separated by commas)").fill("1");
  await page.getByRole("button", { name: "Split video", exact: true }).click();
  await expect(page.getByText(/^Video: /)).toBeVisible({ timeout: 30_000 });
  for (const part of [1, 2]) {
    const bytes = await download(page, new RegExp("^Download still-part" + part + "[.]webm$"));
    const input = new Input({ source: new BufferSource(bytes), formats: ALL_FORMATS });
    try {
      expect(await input.computeDuration()).toBeCloseTo(1, 2);
      expect(await input.getPrimaryVideoTrack()).toBeTruthy();
    } finally { input.dispose(); }
  }
  await task.selectOption("compress");
  await expect(page.getByText(/^Video: /)).toHaveCount(0);
  await expect(page.getByRole("region", { name: "Results" })).toHaveCount(0);
});

test("portrait cropping confines the dimmer to the picture and saves the selected area", async ({ page }) => {
  await page.goto("/image-cropper");
  const title = page.getByRole("heading", { level: 1 });
  const picker = page.getByLabel("Choose an image", { exact: true });
  await expect(picker).toBeAttached();
  await page.evaluate(() => document.fonts.ready.then(() => true));
  const before = await title.screenshot({ animations: "disabled" });
  await picker.setInputFiles({ name: "portrait.png", mimeType: "image/png", buffer: Buffer.from(portraitPng(300, 600)) });
  await expect(page.getByRole("group", { name: /^Crop area/ })).toBeVisible();
  const after = await title.screenshot({ animations: "disabled" });
  expect(before.equals(after)).toBe(true);
  await page.getByRole("button", { name: /^Crop to 240 × 480/ }).click();
  expect(readImageInfo(await download(page, /^Download portrait-cropped.png$/))).toMatchObject({ width: 240, height: 480 });
});

test("both brochure sides fit before editing and locked images have read-only properties", async ({ page }) => {
  await page.goto("/design-studio");
  await page.getByRole("button", { name: /^Tri-fold brochure/ }).click();
  await expect(page.getByTestId("design-canvas")).toBeVisible();
  await expect(page.getByText(/^Some text extends outside/)).toHaveCount(0);
  await page.getByRole("button", { name: "Page 2", exact: true }).click();
  await expect(page.getByText(/^Some text extends outside/)).toHaveCount(0);
  await page.getByLabel("Choose an image to place").setInputFiles({
    name: "portrait.png", mimeType: "image/png", buffer: Buffer.from(portraitPng(300, 600)),
  });
  const x = page.getByLabel("Properties", { exact: true }).getByLabel("X", { exact: true });
  await x.fill("123");
  await page.getByRole("button", { name: /^Lock portrait/ }).click();
  await expect(x).toBeDisabled();
  await expect(page.getByRole("button", { name: "Replace image" })).toBeDisabled();
  await page.getByRole("button", { name: /^Unlock portrait/ }).click();
  await expect(x).toHaveValue("123");
  await x.fill("456");
  await expect(x).toHaveValue("456");
});
