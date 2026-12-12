import { readFile } from "node:fs/promises";
import type { Page } from "@playwright/test";
import { decodeWav, duration, encodeWav, gainToDb, peak, tone } from "../../../modules/media/src/audio/engine";
import { readOggPages } from "../../../modules/media/src/audio/ogg";
import { expect, expectAccessible, test } from "./fixtures";

// Chromium's fake devices: a beeping microphone and a test-pattern camera, allowed without a prompt.
test.use({
  launchOptions: { args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"] },
  permissions: ["microphone", "camera"],
});

const wav = (name: string, seconds: number, freq = 440, rate = 44100, amp = 0.25, ch: 1 | 2 = 1) =>
  ({ name, mimeType: "audio/wav", buffer: Buffer.from(encodeWav(tone(freq, seconds, rate, amp, ch))) });

async function download(page: Page, name: string | RegExp) {
  const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name, exact: typeof name === "string" }).first().click()]);
  return { bytes: new Uint8Array(await readFile((await dl.path())!)), name: dl.suggestedFilename() };
}

const choose = (page: Page, label: string, ...files: ReturnType<typeof wav>[]) => page.getByLabel(label).first().setInputFiles(files);
const clips = (page: Page) => page.getByRole("region", { name: "Timeline" }).getByRole("button", { name: / to .* on Track/ });

test.describe("Audio and recording", () => {
  test("pages load and pass accessibility checks", async ({ page }) => {
    for (const r of ["/audio-studio", "/audio-converter", "/voice-recorder", "/screen-recorder"]) {
      await page.goto(r);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await expectAccessible(page);
    }
    // Nothing records until asked: no recording indicator on load.
    await expect(page.getByRole("status").filter({ hasText: "Recording" })).toHaveCount(0);
  });

  test("studio: add clips, edit, undo, process and export a WAV mix", async ({ page }) => {
    await page.goto("/audio-studio");
    await choose(page, "Add audio files", wav("one.wav", 1), wav("two.wav", 0.5, 660));
    await expect(clips(page)).toHaveCount(2);
    await expect(page.getByLabel("Playhead position")).toContainText("/ 0:01.50");
    await expectAccessible(page);

    // Export: 1.5 s at 48 kHz stereo.
    let out = decodeWav((await download(page, "Export mix")).bytes);
    expect(out.sampleRate).toBe(48000);
    expect(out.channels).toHaveLength(2);
    expect(duration(out)).toBeCloseTo(1.5, 2);

    // Move the second clip to a new track: it now overlaps the first, so the mix is 1 s long.
    await page.getByRole("button", { name: "Add track" }).click();
    await clips(page).nth(1).click();
    await page.getByLabel("Track", { exact: true }).selectOption({ label: "Track 2" });
    await page.getByLabel("Start (s)").fill("0");
    await page.getByLabel("Start (s)").press("Enter");
    await expect(page.getByLabel("Playhead position")).toContainText("/ 0:01.00");
    await page.getByRole("button", { name: "Undo" }).click();
    await expect(page.getByLabel("Playhead position")).toContainText("/ 0:01.50");
    await page.getByRole("button", { name: "Redo" }).click();
    await expect(page.getByLabel("Playhead position")).toContainText("/ 0:01.00");

    // Mute track 2, then normalise the remaining clip: the export peaks at −1 dB.
    await page.getByRole("button", { name: "Mute Track 2" }).click();
    await clips(page).first().click();
    await page.getByRole("button", { name: "Normalize to −1 dB" }).click();
    await expect(page.getByText("Normalize applied")).toBeVisible();
    out = decodeWav((await download(page, "Export mix")).bytes);
    expect(gainToDb(peak(out))).toBeCloseTo(-1, 0);

    // Keyboard: the focused clip moves right by 1 s with Shift+→ and is deleted with Delete.
    await clips(page).first().focus();
    await page.keyboard.press("Shift+ArrowRight");
    await expect(page.getByLabel("Playhead position")).toContainText("/ 0:02.00");
    await clips(page).first().press("Delete");
    await expect(clips(page)).toHaveCount(1);
  });

  test("studio: split at the playhead and fade", async ({ page }) => {
    await page.goto("/audio-studio");
    await choose(page, "Add audio files", wav("one.wav", 2));
    await clips(page).first().click();
    // Put the playhead at 0.5 s by clicking the ruler (40 px per second at the default zoom).
    const ruler = page.getByRole("region", { name: "Timeline" }).locator("div.h-7").first();
    const box = (await ruler.boundingBox())!;
    await page.mouse.click(box.x + 20, box.y + box.height / 2);
    await expect(page.getByLabel("Playhead position")).toContainText("0:00.50 /");
    await page.getByRole("button", { name: "Split at playhead" }).click();
    await expect(clips(page)).toHaveCount(2);
    await clips(page).first().click();
    await page.getByLabel("Fade in (s)").fill("0.5");
    await page.getByLabel("Fade in (s)").press("Enter");
    const out = decodeWav((await download(page, "Export mix")).bytes);
    expect(duration(out)).toBeCloseTo(2, 2);
    expect(Math.abs(out.channels[0]![0]!)).toBe(0);
  });

  test("studio and voice recorder record only after Start, from the microphone", async ({ page }) => {
    await page.goto("/audio-studio");
    await page.getByRole("button", { name: "Set up a recording" }).click();
    await expect(page.getByText("Recording starts only when you press")).toBeVisible();
    await page.getByRole("button", { name: "Start recording" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Recording" })).toBeVisible();
    await page.waitForTimeout(1500);
    await page.getByRole("button", { name: "Stop and add to track" }).click();
    await expect(clips(page)).toHaveCount(1);
    const mix = decodeWav((await download(page, "Export mix")).bytes);
    expect(duration(mix)).toBeGreaterThan(1);
    expect(peak(mix)).toBeGreaterThan(0.01); // the fake microphone beeps

    await page.goto("/voice-recorder");
    await page.getByRole("button", { name: "Start recording" }).click();
    await expect(page.getByRole("meter", { name: "Input level" })).toBeVisible();
    await page.waitForTimeout(1200);
    await page.getByRole("button", { name: "Pause" }).click();
    await expect(page.getByRole("status")).toContainText("Paused");
    await page.getByRole("button", { name: "Resume" }).click();
    await page.waitForTimeout(500);
    await page.getByRole("button", { name: "Stop" }).click();
    await expect(page.getByText("Recording 1", { exact: true })).toBeVisible();
    const take = decodeWav((await download(page, "Download WAV")).bytes);
    expect(duration(take)).toBeGreaterThan(1);
    await page.getByRole("button", { name: "Delete recording 1" }).click();
    await expect(page.getByText("Recording 1", { exact: true })).toHaveCount(0);
  });

  test("converter: WAV to mono 16 kHz with normalising and trimmed ends, and Opus", async ({ page }) => {
    await page.goto("/audio-converter");
    const padded = encodeWav({ sampleRate: 44100, channels: [0, 1].map(() => {
      const c = new Float32Array(44100 * 2);
      c.set(tone(300, 1, 44100, 0.2).channels[0]!, 22050); // 0.5 s silence, 1 s tone, 0.5 s silence
      return c;
    }) });
    await choose(page, "Choose audio files", { name: "padded.wav", mimeType: "audio/wav", buffer: Buffer.from(padded) });
    await page.getByLabel("Sample rate").selectOption("16000");
    await page.getByLabel("Channels").selectOption("1");
    await page.getByLabel("Normalize volume to −1 dB").check();
    await page.getByLabel("Trim silence at the start and end").check();
    await page.getByRole("button", { name: /^Convert/ }).click();
    await expect(page.getByRole("heading", { name: "Ready: 1 file" })).toBeVisible();
    const out = decodeWav((await download(page, "Download padded.wav")).bytes);
    expect(out.sampleRate).toBe(16000);
    expect(out.channels).toHaveLength(1);
    expect(duration(out)).toBeGreaterThan(1);
    expect(duration(out)).toBeLessThan(1.25);
    expect(gainToDb(peak(out))).toBeCloseTo(-1, 0);

    const opus = page.getByRole("option", { name: /^Opus/ });
    if (await opus.isDisabled()) test.info().annotations.push({ type: "skipped-part", description: "Opus encoding not supported in this browser" });
    else {
      await page.getByLabel("Convert to").selectOption("opus");
      await page.getByRole("button", { name: /^Convert/ }).click();
      const file = await download(page, /^Download (processed copy )?padded\.opus$/);
      expect(file.name).toBe("padded.opus");
      const pages = readOggPages(file.bytes);
      expect(pages.every((p) => p.crcOk)).toBe(true);
      expect(new TextDecoder().decode(pages[0]!.packets[0]!.slice(0, 8))).toBe("OpusHead");
      expect(pages.at(-1)!.headerType & 4).toBe(4);
      // The browser decodes the file back to the trimmed length (about 1.1 s).
      const seconds = await page.evaluate(async (data) => (await new AudioContext().decodeAudioData(new Uint8Array(data).buffer)).duration, [...file.bytes]);
      expect(seconds).toBeGreaterThan(1);
      expect(seconds).toBeLessThan(1.25);
    }
  });

  test("screen recorder: camera recording with microphone, preview and WebM download", async ({ page }) => {
    await page.goto("/screen-recorder");
    await page.getByLabel("Camera only").check();
    await page.getByRole("button", { name: "Start recording" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Recording" })).toBeVisible();
    await expect(page.getByLabel("Live preview of what is being recorded")).toBeVisible();
    await page.waitForTimeout(1500);
    await page.getByRole("button", { name: "Stop" }).click();
    await expect(page.getByLabel("Recording 1", { exact: true })).toBeVisible();
    const file = await download(page, /^Download (WEBM|MP4)/);
    expect(file.bytes.length).toBeGreaterThan(1000);
    expect([...file.bytes.slice(0, 4)]).toEqual([0x1a, 0x45, 0xdf, 0xa3]); // WebM (EBML) header
  });
});
