import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { ALL_FORMATS, BufferSource, Input } from "mediabunny";
import { encodeWav, tone } from "../../../modules/media/src/audio/engine";
import { unexpectedTransfer, expect, expectAccessible, test } from "./fixtures";
import { confirmMp4Fallback } from "./mp4-audio";

const video = fileURLToPath(new URL("../fixtures/clip.webm", import.meta.url));
test("studio discloses Opus fallback before exporting and saves audible H.264 MP4", async ({ page }, info) => {
  test.setTimeout(90_000);
  await page.addInitScript(() => {
    const supported = AudioEncoder.isConfigSupported.bind(AudioEncoder);
    AudioEncoder.isConfigSupported = config => config.codec.startsWith("mp4a") || config.codec === "aac"
      ? Promise.resolve({ supported: false, config }) : supported(config);
  });
  await page.goto("/video-studio");
  await page.getByLabel("Add media", { exact: true }).first().setInputFiles(video);
  await expect(page.getByRole("region", { name: "Timeline", exact: true }).getByRole("button", { name: /clip\.webm, .* on Video 1/ })).toBeVisible();
  await page.getByRole("tab", { name: "Export", exact: true }).click();
  await page.getByLabel("Resolution", { exact: true }).selectOption("480");
  await expect(page.getByRole("note").filter({ hasText: "AAC encoding is unavailable here" })).toBeVisible();
  await page.getByRole("button", { name: "Export video", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("may play silently in QuickTime");
  await expect(page.getByRole("button", { name: /^Download video-/ })).toHaveCount(0);
  await page.getByRole("button", { name: "Use Opus audio in MP4", exact: true }).click();
  await expect(page.getByLabel("File type", { exact: true })).toBeDisabled();
  await expect(page.getByRole("tab", { name: "Project", exact: true })).toBeDisabled();
  const button = page.getByRole("button", { name: /^Download video-/ });
  await expect(button).toBeVisible({ timeout: 75_000 });
  const pending = page.waitForEvent("download"); await button.click();
  const bytes = await readFile((await (await pending).path())!);
  const input = new Input({ source: new BufferSource(new Uint8Array(bytes)), formats: ALL_FORMATS });
  try {
    expect((await input.getPrimaryVideoTrack())?.codec).toBe("avc");
    expect((await input.getPrimaryAudioTrack())?.codec).toBe("opus");
  } finally { input.dispose(); }
  const rms = await page.evaluate(async data => {
    const decoded = await new OfflineAudioContext(2, 1, 48000).decodeAudioData(new Uint8Array(data).buffer), samples = decoded.getChannelData(0);
    return Math.sqrt(samples.reduce((sum, n) => sum + n * n, 0) / samples.length);
  }, [...bytes]);
  expect(rms).toBeGreaterThan(0.03);
  await writeFile(info.outputPath(`studio-opus-fallback-${info.project.name}.json`), JSON.stringify({ video: "avc", audio: "opus", rms, bytes: bytes.length }));
  await expectAccessible(page);
});

test("studio keeps native-decodable embedded audio when WebCodecs audio decoding is unavailable", async ({ page }, info) => {
  test.setTimeout(90_000);
  await page.addInitScript(() => {
    if (typeof AudioDecoder !== "undefined") AudioDecoder.isConfigSupported = async config => ({ supported: false, config });
  });
  await page.goto("/video-studio");
  await page.getByLabel("Add media", { exact: true }).first().setInputFiles(video);
  await expect(page.getByRole("region", { name: "Timeline", exact: true }).getByRole("button", { name: /clip\.webm, .* on Video 1/ })).toBeVisible();
  await page.getByRole("tab", { name: "Export", exact: true }).click();
  await page.getByLabel("File type", { exact: true }).selectOption("mp4");
  await page.getByLabel("Resolution", { exact: true }).selectOption("480");
  await page.getByRole("button", { name: "Export video", exact: true }).click();
  await confirmMp4Fallback(page, true);
  await expect(page.getByRole("button", { name: /^Download video-/ })).toBeVisible({ timeout: 75_000 });
  const pending = page.waitForEvent("download");
  await page.getByRole("button", { name: /^Download video-/ }).click();
  const saved = await pending, bytes = await readFile((await saved.path())!);
  const input = new Input({ source: new BufferSource(new Uint8Array(bytes)), formats: ALL_FORMATS });
  let audio: string | null;
  try { audio = (await input.getPrimaryAudioTrack())?.codec ?? null; } finally { input.dispose(); }
  const rms = await page.evaluate(async data => {
    const context = new OfflineAudioContext(2, 1, 48000), decoded = await context.decodeAudioData(new Uint8Array(data).buffer), samples = decoded.getChannelData(0);
    return Math.sqrt(samples.reduce((sum, n) => sum + n * n, 0) / samples.length);
  }, [...bytes]);
  await writeFile(info.outputPath(`studio-native-audio-after-${info.project.name}.json`), JSON.stringify({ audio, bytes: bytes.length, rms }));
  expect(audio, "native audio decoding remains usable and must not be silently omitted").not.toBeNull();
  expect(rms).toBeGreaterThan(0.03);
});

test("studio reports audio decoding failure and permits an explicit muted export", async ({ page }) => {
  test.setTimeout(90_000);
  await page.addInitScript(() => { AudioContext.prototype.decodeAudioData = async () => { throw new Error("Synthetic native decoder failure"); }; });
  await page.goto("/video-studio");
  await page.getByLabel("Add media", { exact: true }).first().setInputFiles(video);
  await expect(page.getByRole("region", { name: "Timeline", exact: true }).getByRole("button", { name: /clip\.webm, .* on Video 1/ })).toBeVisible();
  await page.getByRole("tab", { name: "Export", exact: true }).click();
  await page.getByLabel("Resolution", { exact: true }).selectOption("480");
  await page.getByRole("button", { name: "Export video", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "could not be decoded" })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Download video-/ })).toHaveCount(0);
  await page.getByRole("button", { name: "Mute Video 1", exact: true }).click();
  await expect(page.getByText("This export will have no sound.", { exact: false })).toBeVisible();
  await page.getByRole("button", { name: "Export video", exact: true }).click();
  const button = page.getByRole("button", { name: /^Download video-/ });
  await expect(button).toBeVisible({ timeout: 75_000 });
  const pending = page.waitForEvent("download"); await button.click();
  const bytes = await readFile((await (await pending).path())!), saved = new Input({ source: new BufferSource(new Uint8Array(bytes)), formats: ALL_FORMATS });
  try { expect(await saved.getPrimaryAudioTrack()).toBeNull(); expect((await saved.getPrimaryVideoTrack())?.codec).toBe("avc"); } finally { saved.dispose(); }
  await expectAccessible(page);
});

test("studio empty state opens a working quick conversion directly", async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto("/video-studio");
  const quick = page.getByRole("region", { name: "Quick Video Edit", exact: true });
  for (const name of ["Trim", "Merge", "Crop", "Compress", "Rotate", "Mute", "Convert"]) await expect(quick.getByRole("link", { name, exact: true })).toBeVisible();
  await expectAccessible(page);
  await quick.getByRole("link", { name: "Convert", exact: true }).click();
  await expect(page).toHaveURL(/\/video-tools\?task=convert$/);
  await page.getByLabel("Choose a video", { exact: true }).setInputFiles(video);
  await page.getByRole("button", { name: "Convert video", exact: true }).click();
  await confirmMp4Fallback(page);
  const button = page.getByRole("region", { name: "Results", exact: true }).getByRole("button", { name: /^Download/ });
  await expect(button).toBeVisible({ timeout: 75_000 }); const pending = page.waitForEvent("download"); await button.click();
  const saved = new Input({ source: new BufferSource(new Uint8Array(await readFile((await (await pending).path())!))), formats: ALL_FORMATS });
  try { expect((await saved.getPrimaryVideoTrack())?.codec).toBe("avc"); expect(await saved.getPrimaryAudioTrack()).not.toBeNull(); } finally { saved.dispose(); }
});

for (const container of ["mp4", "webm"]) test(`studio audio: video and an unmuted WAV survive a 480p ${container} export`, async ({ page }, info) => {
  test.setTimeout(90_000);
  const transmissions: string[] = [];
  page.on("request", r => { if (unexpectedTransfer(r)) transmissions.push(r.url()); });
  await page.goto("/video-studio");
  await page.getByLabel("Add media", { exact: true }).first().setInputFiles([
    { name: "synthetic-video.webm", mimeType: "video/webm", buffer: await readFile(video) },
    { name: "synthetic-tone.wav", mimeType: "audio/wav", buffer: Buffer.from(encodeWav(tone(440, 3, 48000, 0.35, 2))) },
  ]);
  const timeline = page.getByRole("region", { name: "Timeline", exact: true });
  await expect(timeline.getByRole("button", { name: /synthetic-tone\.wav, .* on Audio 1/ })).toBeVisible();
  await expect(page.getByRole("button", { name: "Mute Audio 1", exact: true })).toHaveAttribute("aria-pressed", "false");
  await page.getByRole("tab", { name: "Export", exact: true }).click();
  await page.getByLabel("File type", { exact: true }).selectOption(container);
  await page.getByLabel("Resolution", { exact: true }).selectOption("480");
  await page.getByRole("button", { name: "Export video", exact: true }).click();
  await confirmMp4Fallback(page, true);
  await expect(page.getByRole("button", { name: /^Download video-/ })).toBeVisible({ timeout: 75_000 });
  await page.screenshot({ path: info.outputPath(`video-audio-${container}-${info.project.name}.png`), fullPage: true });
  const pending = page.waitForEvent("download");
  await page.getByRole("button", { name: /^Download video-/ }).click();
  const download = await pending;
  const path = info.outputPath(`studio-audio-${container}-${info.project.name}.${container}`);
  await download.saveAs(path);
  const bytes = await readFile(path), input = new Input({ source: new BufferSource(new Uint8Array(bytes)), formats: ALL_FORMATS });
  let report: { video: string | null; audio: string | null; duration: number; decoded?: { duration: number; peak: number; rms: number; channels: number } };
  try { report = { video: (await input.getPrimaryVideoTrack())?.codec ?? null, audio: (await input.getPrimaryAudioTrack())?.codec ?? null, duration: await input.computeDuration() }; }
  finally { input.dispose(); }
  if (report.audio) report.decoded = await page.evaluate(async data => {
    const context = new OfflineAudioContext(2, 1, 48000), decoded = await context.decodeAudioData(new Uint8Array(data).buffer);
    let peak = 0, squares = 0, samples = 0;
    for (let c = 0; c < decoded.numberOfChannels; c++) for (const value of decoded.getChannelData(c)) { peak = Math.max(peak, Math.abs(value)); squares += value * value; samples++; }
    return { duration: decoded.duration, peak, rms: Math.sqrt(squares / samples), channels: decoded.numberOfChannels };
  }, [...bytes]);
  await writeFile(info.outputPath(`studio-audio-${container}-${info.project.name}.json`), JSON.stringify(report, null, 2));
  expect(report.audio, "the saved file must include the unmuted timeline audio").not.toBeNull();
  expect(report.decoded?.peak).toBeGreaterThan(0.25);
  expect(report.decoded?.rms).toBeGreaterThan(0.15);
  expect(report.decoded?.duration).toBeGreaterThan(2.9);
  if (container === "mp4") expect(report.video).toBe("avc");
  expect(transmissions).toEqual([]);
});
