import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { Page } from "@playwright/test";
import { ALL_FORMATS, BufferSource, EncodedPacketSink, Input } from "mediabunny";
import { decodeWav, duration } from "../../../modules/media/src/audio/engine";
import { readGif } from "../../../modules/video/src/engine/gif";
import { expect, expectAccessible, test } from "./fixtures";
import { confirmMp4Fallback } from "./mp4-audio";

const FIX = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "fixtures");
// Fixtures (made with ffmpeg, see fixtures/README.md): 3 s, 320×240, 30 fps.
// clip.webm VP9 + Opus; clip.mp4 H.264 + AAC; clip.mov the same as clip.mp4 in a MOV; tall.webm 240×320, 2 s, no sound.
const file = (name: string) => path.join(FIX, name);

async function probe(bytes: Uint8Array) {
  const input = new Input({ source: new BufferSource(bytes), formats: ALL_FORMATS });
  const v = await input.getPrimaryVideoTrack();
  const a = await input.getPrimaryAudioTrack();
  return { format: (await input.getFormat()).name, duration: await input.computeDuration(), width: v?.displayWidth, height: v?.displayHeight, video: v?.codec ?? null, audio: a?.codec ?? null };
}

async function download(page: Page, name: string | RegExp, timeout = 60_000) {
  const [dl] = await Promise.all([page.waitForEvent("download", { timeout }), page.getByRole("button", { name, exact: typeof name === "string" }).first().click()]);
  return { bytes: new Uint8Array(await readFile((await dl.path())!)), name: dl.suggestedFilename() };
}

/** Opens a quick tool, chooses a fixture, runs it and downloads the single result. */
async function quick(page: Page, route: string, fixture: string, action: string, setup?: () => Promise<void>) {
  await page.goto(route);
  await page.getByLabel(/^Choose a video$/).first().setInputFiles(file(fixture));
  await expect(page.getByLabel(/^Preview of /)).toBeVisible();
  await setup?.();
  await page.getByRole("button", { name: action, exact: true }).click();
  if (["/webm-to-mp4", "/compress-video"].includes(route)) await confirmMp4Fallback(page);
  const result = page.getByRole("region", { name: /^Results?$/ });
  if (route === "/trim-video") {
    const consent = page.getByRole("button", { name: "Use Opus audio in MP4" });
    await expect(result.or(consent)).toBeVisible({ timeout: 60_000 });
    await expect(consent).toHaveCount(0);
  }
  await expect(result).toBeVisible({ timeout: 60_000 });
  return download(page, /^Download (?!all)/);
}

const setNumber = async (page: Page, label: string | RegExp, value: string) => {
  const f = page.getByLabel(label);
  await f.fill(value);
  await f.press("Enter");
};

test.describe("Video", () => {
  test.setTimeout(150_000);

  test("pages load and pass accessibility checks", async ({ page }) => {
    for (const r of ["/video-studio", "/video-tools", "/trim-video", "/video-to-gif"]) {
      await page.goto(r);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await expectAccessible(page);
    }
  });

  test("trim keeps the chosen range (MP4, H.264)", async ({ page }) => {
    const out = await quick(page, "/trim-video", "clip.mp4", "Trim video", async () => {
      await setNumber(page, "Start (s)", "0.5");
      await setNumber(page, "End (s)", "2");
    });
    expect(out.name).toBe("clip-trimmed.mp4");
    const saved = new Input({ source: new BufferSource(out.bytes), formats: ALL_FORMATS });
    try {
      const packets = new EncodedPacketSink((await saved.getPrimaryVideoTrack())!);
      const times: number[] = [];
      for await (const packet of packets.packets()) times.push(packet.timestamp);
      expect(times.length).toBeGreaterThan(0);
      expect(Math.min(...times)).toBeGreaterThanOrEqual(0);
      expect(Math.max(...times)).toBeLessThan(1.5);
    } finally { saved.dispose(); }
    const p = await probe(out.bytes);
    expect(p.format).toBe("MP4");
    expect(p.width).toBe(320);
    expect(p.audio).toBe("aac");
    expect(p.duration).toBeGreaterThan(1.35);
    expect(p.duration).toBeLessThan(1.65);
    await expectAccessible(page);
  });

  test("invalid time and crop fields stay editable and prevent export", async ({ page }) => {
    await page.goto("/trim-video");
    await page.getByLabel("Choose a video", { exact: true }).setInputFiles(file("clip.mp4"));
    await setNumber(page, "Start (s)", "2");
    await setNumber(page, "End (s)", "1");
    await expect(page.getByLabel("End (s)")).toHaveValue("1");
    await expect(page.getByRole("alert")).toContainText("after the start");
    const trim = page.getByRole("button", { name: "Trim video", exact: true });
    await expect(trim).toBeDisabled();
    await setNumber(page, "End (s)", "2.5");
    await expect(trim).toBeEnabled();

    await page.goto("/crop-video");
    await page.getByLabel("Choose a video", { exact: true }).setInputFiles(file("clip.webm"));
    await setNumber(page, "Width (px)", "0");
    await expect(page.getByLabel("Width (px)")).toHaveValue("0");
    await expect(page.getByRole("alert")).toContainText("at least 16 px");
    const crop = page.getByRole("button", { name: "Crop video", exact: true });
    await expect(crop).toBeDisabled();
    await setNumber(page, "Width (px)", "160");
    await expect(crop).toBeEnabled();
  });

  test("convert and mute: MOV to MP4, WebM to MP4, mute", async ({ page }) => {
    let p = await probe((await quick(page, "/mov-to-mp4", "clip.mov", "Convert video")).bytes);
    expect(p.format).toBe("MP4");
    expect(p.video).toBe("avc");
    expect(p.duration).toBeCloseTo(3, 0);

    await page.goto("/webm-to-mp4");
    await expect(page.locator("[data-mp4-audio]")).toContainText(/AAC.*Opus.*QuickTime/);
    let plan = "";
    p = await probe((await quick(page, "/webm-to-mp4", "clip.webm", "Convert video", async () => {
      const notice = page.locator("[data-mp4-audio]");
      await expect(notice).toContainText(/AAC audio is available|will use Opus audio/);
      plan = await notice.innerText();
    })).bytes);
    expect(p.audio).toBe(plan.includes("will use Opus") ? "opus" : "aac");
    expect(p.format).toBe("MP4");
    expect(p.video).toBe("avc");
    expect(["aac", "opus"]).toContain(p.audio);
    if (p.audio === "opus") await expect(page.getByRole("region", { name: "Results" })).toContainText("some Apple apps can't play it");

    p = await probe((await quick(page, "/mute-video", "clip.webm", "Remove sound")).bytes);
    expect(p.format).toBe("WebM");
    expect(p.audio).toBeNull();
    expect(p.video).toBe("vp9");
  });

  test("crop to a square and rotate a vertical video", async ({ page }) => {
    const crop = await quick(page, "/crop-video", "clip.mp4", "Crop video", () => page.getByRole("button", { name: "Square" }).click());
    let p = await probe(crop.bytes);
    expect([p.width, p.height]).toEqual([240, 240]);
    // In this test pattern the centre crop has green and magenta at these
    // positions. Squeezing the whole image into a square gives red and cyan.
    const bands = await page.evaluate(async (bytes) => {
      const player = document.createElement("video");
      const url = URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type: "video/mp4" }));
      try {
        player.muted = true;
        player.playsInline = true;
        player.preload = "auto";
        await new Promise<void>((resolve, reject) => {
          player.onloadeddata = () => resolve();
          player.onerror = () => reject(new Error("Could not decode the cropped MP4"));
          player.src = url;
        });
        const canvas = document.createElement("canvas");
        canvas.width = canvas.height = 240;
        const ctx = canvas.getContext("2d")!;
        // WebKit may report loadeddata while drawImage still paints nothing.
        // An H.264 frame is opaque, including a genuinely black frame.
        for (let frame = 0; frame < 60; frame++) {
          ctx.drawImage(player, 0, 0);
          const samples = [26, 214].map(x => ctx.getImageData(x, 166, 1, 1).data);
          if (samples.every(pixel => pixel[3] === 255)) {
            return samples.map(pixel => Array.from(pixel.slice(0, 3), v => v > 128));
          }
          await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
        }
        throw new Error("The first cropped frame did not paint");
      } finally {
        player.removeAttribute("src");
        player.load();
        URL.revokeObjectURL(url);
      }
    }, crop.bytes);
    expect(bands).toEqual([[false, true, false], [true, false, true]]);

    p = await probe((await quick(page, "/rotate-video", "tall.webm", "Rotate video")).bytes);
    expect([p.width, p.height]).toEqual([320, 240]);
  });

  test("repeated resize reuses the same selected source", async ({ page }) => {
    test.setTimeout(180_000);
    await page.goto("/resize-video");
    await page.getByLabel(/^Choose a video$/).first().setInputFiles(file("clip.mp4"));
    await expect(page.getByLabel(/^Preview of /)).toBeVisible();
    for (const height of [480, 360, 480]) {
      await page.getByLabel("New size").selectOption(String(height));
      await page.getByRole("button", { name: "Resize video", exact: true }).click();
      await expect(page.getByRole("region", { name: "Results" })).toBeVisible({ timeout: 60_000 });
      const p = await probe((await download(page, /^Download (?!all)/)).bytes);
      expect(p.height).toBe(height);
      await expect(page.getByRole("alert")).toHaveCount(0);
    }
  });

  test("split, extract audio, frames and GIF", async ({ page }) => {
    await page.goto("/split-video");
    await page.getByLabel(/^Choose a video$/).first().setInputFiles(file("clip.webm"));
    await page.getByLabel("Cut at (seconds, separated by commas)").fill("1");
    await expect(page.getByText("This makes 2 parts.")).toBeVisible();
    await page.getByRole("button", { name: "Split video", exact: true }).click();
    await expect(page.getByRole("button", { name: /^Download clip-part\d/ })).toHaveCount(2, { timeout: 60_000 });
    const part2 = await probe((await download(page, /^Download clip-part2\.webm$/)).bytes);
    expect(part2.duration).toBeGreaterThan(1.8);
    expect(part2.duration).toBeLessThan(2.2);

    const wav = decodeWav((await quick(page, "/extract-audio-from-video", "clip.webm", "Extract audio")).bytes);
    expect(duration(wav)).toBeCloseTo(3, 1);

    const zip = (await quick(page, "/video-to-frames", "clip.mp4", "Save frames")).bytes;
    const entries = Buffer.from(zip).toString("latin1").split("PK\x01\x02").length - 1;
    expect(entries).toBe(3);

    const gif = readGif((await quick(page, "/video-to-gif", "clip.webm", "Make GIF", async () => {
      await setNumber(page, "End (s)", "1");
      await page.getByLabel("Width").selectOption("240");
    })).bytes);
    expect(gif.width).toBe(240);
    expect(gif.height).toBe(180);
    expect(gif.frames).toBe(10);
    expect(gif.loop).toBe(true);
    await expect(page.getByRole("img", { name: "The animated GIF" })).toBeVisible();
  });

  test("merge two videos and compress", async ({ page }) => {
    await page.goto("/merge-videos");
    await page.getByLabel(/^Add videos or pictures$/).first().setInputFiles([file("clip.webm"), file("clip.mp4")]);
    await expect(page.getByRole("list", { name: "Files to join, in order" }).getByRole("listitem")).toHaveCount(2);
    await page.getByLabel("Resolution").selectOption("480");
    await page.getByRole("button", { name: "Join videos", exact: true }).click();
    await confirmMp4Fallback(page);
    await expect(page.getByRole("region", { name: "Results" })).toBeVisible({ timeout: 90_000 });
    const joined = await probe((await download(page, /^Download joined/)).bytes);
    expect([joined.width, joined.height]).toEqual([854, 480]);
    expect(joined.duration).toBeGreaterThan(5.8);
    expect(joined.duration).toBeLessThan(6.2);
    expect(joined.audio).not.toBeNull();

    const small = await probe((await quick(page, "/compress-video", "clip.mp4", "Compress video", () => page.getByLabel("Quality").selectOption("smallest"))).bytes);
    expect(small.format).toBe("MP4");
    expect(small.duration).toBeCloseTo(3, 0);
    await expect(page.getByRole("region", { name: /^Results?$/ })).toContainText(/smaller|isn't smaller/);
  });

  test("studio: pictures from the shared asset library go on the timeline (QA audit)", async ({ page }) => {
    await page.goto("/asset-library");
    await page.getByLabel("Add images to the library").setInputFiles(fileURLToPath(new URL("../../../modules/image-tools/test/fixtures/photo.png", import.meta.url)));
    await page.getByLabel("Keep my asset library on this device").check();
    await expect(page.getByText("Saved on this device.")).toBeVisible();
    await page.goto("/video-studio");
    await page.locator("summary", { hasText: "Shared asset library" }).click();
    await page.getByRole("button", { name: "Add to media: photo.png" }).click();
    const clips = page.getByRole("region", { name: "Timeline" }).getByRole("button", { name: / to .* on / });
    await expect(clips).toHaveCount(1);
    await expect(clips.first()).toHaveAccessibleName(/^photo\.png, 0:00\.00 to /);
    await expectAccessible(page);
  });

  test("studio: import, split, text, undo, captions, export and project file", async ({ page }) => {
    await page.goto("/video-studio");
    await page.getByLabel(/^Add media$/).first().setInputFiles(file("clip.webm"));
    const clips = page.getByRole("region", { name: "Timeline" }).getByRole("button", { name: / to .* on / });
    await expect(clips).toHaveCount(1);
    await expect(clips.first()).toHaveAccessibleName("clip.webm, 0:00.00 to 0:03.00 on Video 1");
    await expect(page.getByLabel("Playhead position")).toContainText("/ 0:03.00");
    await expectAccessible(page);

    // Split at 1.5 s with the keyboard shortcut.
    const ruler = page.getByTestId("ruler");
    await ruler.evaluate((e) => e.scrollIntoView({ block: "center", behavior: "instant" }));
    await ruler.click({ position: { x: 45, y: 10 } });
    await page.keyboard.press("s");
    await expect(clips).toHaveCount(2);
    await page.getByRole("button", { name: "Undo" }).click();
    await expect(clips).toHaveCount(1);

    // Text overlay, edited in the inspector.
    await page.getByRole("button", { name: "Add text" }).click();
    await page.getByLabel("Text", { exact: true }).fill("Hello video");
    await expect(clips.filter({ hasText: "Text: Hello video" })).toHaveCount(1);

    // Captions.
    await page.getByRole("tab", { name: /^Captions/ }).click();
    await page.getByRole("button", { name: "Add caption at playhead" }).click();
    await page.getByLabel("Caption 1 text").fill("First line");
    const srt = new TextDecoder().decode((await download(page, "Download SRT")).bytes);
    expect(srt).toMatch(/^1\r?\n00:00:01,500 --> 00:00:03,500\r?\nFirst line/);

    // Export a small WebM.
    await page.getByRole("tab", { name: "Export" }).click();
    await page.getByLabel("File type").selectOption("webm");
    await page.getByLabel("Resolution").selectOption("480");
    await page.getByRole("button", { name: "Export video" }).click();
    await expect(page.getByRole("button", { name: /^Download video-/ })).toBeVisible({ timeout: 90_000 });
    const out = await probe((await download(page, /^Download video-/)).bytes);
    expect(out.format).toBe("WebM");
    expect([out.width, out.height]).toEqual([854, 480]);
    // The text clip was added at the playhead (1.5 s) for 3 s, so the video runs to 4.5 s.
    expect(out.duration).toBeGreaterThan(4.4);
    expect(out.duration).toBeLessThan(4.6);
    expect(out.audio).toBe("opus");

    // Project file: edits only, never the media.
    await page.getByRole("tab", { name: "Project" }).click();
    const saved = JSON.parse(new TextDecoder().decode((await download(page, "Save project file")).bytes));
    expect(saved.app).toBe("toolkit-video");
    expect(saved.sources).toEqual([expect.objectContaining({ name: "clip.webm" })]);
    expect(saved.project.captions).toHaveLength(1);
    expect(JSON.stringify(saved)).not.toContain("blob:");
  });
});

async function disableAacEncoding(page: Page) {
  await page.addInitScript(() => {
    const supported = AudioEncoder.isConfigSupported.bind(AudioEncoder);
    AudioEncoder.isConfigSupported = config => config.codec.startsWith("mp4a") || config.codec === "aac"
      ? Promise.resolve({ supported: false, config }) : supported(config);
  });
}

async function aacPackets(bytes: Uint8Array) {
  const input = new Input({ source: new BufferSource(bytes), formats: ALL_FORMATS });
  try {
    const track = (await input.getPrimaryAudioTrack())!;
    expect(await track.getCodec()).toBe("aac");
    expect(await track.getSampleRate()).toBe(44100);
    expect(await track.getNumberOfChannels()).toBe(2);
    const packets = [];
    for await (const packet of new EncodedPacketSink(track).packets()) packets.push(packet);
    return packets;
  } finally { input.dispose(); }
}

for (const [start, end] of [[0, 4], [1, 3]] as const) {
  test(`Trim Video copies only in-range AAC packets at 44.1 kHz without an encoder (${start}–${end} s)`, async ({ page }) => {
    test.setTimeout(90_000);
    await disableAacEncoding(page);
    const fixture = "trim-44100.mp4";
    const out = await quick(page, "/trim-video", fixture, "Trim video", async () => {
      if (start) {
        await setNumber(page, "Start (s)", String(start));
        await setNumber(page, "End (s)", String(end));
      }
    });
    await expect(page.getByRole("region", { name: "Results" })).toContainText("Original AAC sound copied at 44100 Hz");
    const original = await aacPackets(await readFile(file(fixture)));
    const inside = original.filter(p => p.timestamp >= start && p.timestamp + p.duration <= end);
    const saved = await aacPackets(out.bytes);
    expect(inside.length).toBeGreaterThan(0);
    expect(saved).toHaveLength(inside.length);
    for (const [i, packet] of saved.entries()) {
      const source = inside[i]!;
      expect(Buffer.compare(packet.data, source.data), "AAC packet " + i).toBe(0);
      expect(packet.timestamp).toBeCloseTo(source.timestamp - start, 3);
    }
    const info = await probe(out.bytes);
    expect(info.video).toBe("avc");
    expect(info.duration).toBeCloseTo(end - start, 1);
  });
}

test("Trim Video still asks before using Opus for a non-AAC source in MP4", async ({ page }) => {
  test.setTimeout(90_000);
  await disableAacEncoding(page);
  await page.goto("/trim-video");
  await page.getByLabel("Choose a video", { exact: true }).first().setInputFiles(file("clip.webm"));
  await page.getByLabel("Save as", { exact: true }).selectOption("mp4");
  const trim = page.getByRole("button", { name: "Trim video", exact: true });
  const results = page.getByRole("region", { name: "Results" });
  await trim.click();
  await expect(page.getByRole("alert")).toContainText("may play silently in QuickTime");
  await expect(results).toHaveCount(0);
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(results).toHaveCount(0);
  await trim.click();
  await confirmMp4Fallback(page);
  await expect(results).toBeVisible({ timeout: 60_000 });
  const saved = await download(page, /^Download (?!all)/);
  expect((await probe(saved.bytes)).audio).toBe("opus");
});

test("Trim Video keeps sub-frame AAC sound and exports a genuinely silent range before it", async ({ page }) => {
  test.setTimeout(90_000);
  const fixture = "trim-delayed-8k.mp4";
  const silent = await quick(page, "/trim-video", fixture, "Trim video", async () => {
    await setNumber(page, "Start (s)", "0.1");
    await setNumber(page, "End (s)", "0.3");
  });
  const results = page.getByRole("region", { name: "Results" });
  await expect(results).toContainText("This selection has no audio samples");
  const info = await probe(silent.bytes);
  expect(info.video).toBe("avc");
  expect(info.audio).toBeNull();
  expect(info.duration).toBeCloseTo(0.2, 2);

  // AAC packets are 128 ms long. This 100 ms selection crosses two of them.
  await setNumber(page, "End (s)", "0.71");
  await setNumber(page, "Start (s)", "0.61");
  await page.getByRole("button", { name: "Trim video", exact: true }).click();
  await confirmMp4Fallback(page);
  await expect(results).toContainText("Selected sound re-encoded");
  const out = await download(page, /^Download (?!all)/);
  const saved = new Input({ source: new BufferSource(out.bytes), formats: ALL_FORMATS });
  try {
    const audio = (await saved.getPrimaryAudioTrack())!;
    expect(["aac", "opus"]).toContain(await audio.getCodec());
    expect(await audio.getNumberOfChannels()).toBe(1);
    expect(await audio.getSampleRate()).toBe(48000);
    expect(await new EncodedPacketSink(audio).getFirstPacket()).not.toBeNull();
    expect(await (await saved.getPrimaryVideoTrack())!.computeDuration()).toBeCloseTo(0.1, 2);
    expect(await audio.computeDuration()).toBeCloseTo(0.1, 4);
    expect(await saved.computeDuration()).toBeCloseTo(0.1, 4);
  } finally { saved.dispose(); }
});

test("changing size immediately after download releases only the discarded preview", async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto("/resize-video");
  await page.getByLabel(/^Choose a video$/).first().setInputFiles(file("clip.mp4"));
  const size = page.getByLabel("New size");
  await size.selectOption("480");
  // Reproduce an edit before the browser starts fetching the result's metadata.
  // Retain a reference to check the detached player after the next render.
  await size.evaluate((control: HTMLSelectElement) => {
    const observer = new MutationObserver(() => {
      const player = document.querySelector<HTMLVideoElement>('video[aria-label="Result"]');
      const save = document.querySelector<HTMLButtonElement>('button[aria-label^="Download clip-"]');
      if (!player || !save) return;
      observer.disconnect();
      save.click();
      control.value = "360";
      control.dispatchEvent(new Event("change", { bubbles: true }));
      requestAnimationFrame(() => {
        control.dataset.discardedPreview = !player.isConnected && !player.hasAttribute("src") ? "released" : "active";
      });
    });
    observer.observe(document.body, { subtree: true, childList: true });
  });
  const [first] = await Promise.all([
    page.waitForEvent("download", { timeout: 60_000 }),
    page.getByRole("button", { name: "Resize video", exact: true }).click(),
  ]);
  expect((await probe(new Uint8Array(await readFile((await first.path())!)))).height).toBe(480);
  await expect(size).toHaveAttribute("data-discarded-preview", "released");
  await expect(page.getByLabel(/^Preview of /)).toHaveAttribute("src", /^blob:/);
  await expect(size).toHaveValue("360");
  await expect(page.getByRole("region", { name: "Results" })).toHaveCount(0);
});
