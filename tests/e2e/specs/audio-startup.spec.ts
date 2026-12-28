import { expect, test } from "./fixtures";

// Control packet delivery independently of permission and MediaRecorder.state.
// Keep the real (silent) track so we can also check that it gets released.
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    let track: MediaStreamTrack;
    let packet: (data: Blob) => void;
    class DelayedRecorder {
      static isTypeSupported() { return true; }
      state = "inactive";
      ondataavailable?: (event: { data: Blob }) => void;
      onstop?: () => void;
      start() { packet = (data) => this.ondataavailable?.({ data }); this.state = "recording"; }
      pause() { this.state = "paused"; }
      resume() { this.state = "recording"; }
      stop() { this.state = "inactive"; this.onstop?.(); }
    }
    Object.defineProperty(window, "MediaRecorder", { value: DelayedRecorder });
    Object.defineProperty(navigator, "mediaDevices", { value: {
      enumerateDevices: async () => [],
      getUserMedia: async () => {
        const stream = new AudioContext().createMediaStreamDestination().stream;
        track = stream.getAudioTracks()[0];
        return stream;
      },
    } });
    window.addEventListener("empty-packet", () => packet(new Blob()));
    window.addEventListener("silent-packet", () => packet(new Blob([new Uint8Array(16)])));
    window.addEventListener("check-microphone", () => { document.body.dataset.mic = track.readyState; });
  });
});

for (const route of ["audio-studio", "voice-recorder"]) {
  test(route + " microphone waits for audio and accepts a silent packet after pause", async ({ page }) => {
    await page.goto("/" + route);
    const button = (name: string) => page.getByRole("button", { name, exact: true });
    if (route === "audio-studio") await button("Set up a recording").click();
    await button("Start recording").click();
    const waiting = page.getByRole("status").filter({ hasText: "Microphone active" });
    const clock = page.getByRole("status").filter({ hasText: /^Recording / });
    await expect(button(route === "audio-studio" ? "Stop and add to track" : "Stop")).toBeEnabled();
    await expect(clock).toHaveCount(0);
    await page.evaluate(() => window.dispatchEvent(new Event("empty-packet")));
    await expect(waiting).toBeVisible();
    await button("Pause").click();
    await button("Resume").click();
    await expect(waiting).toBeVisible();
    await page.evaluate(() => window.dispatchEvent(new Event("silent-packet")));
    await expect(clock).toBeVisible();
    await expect(waiting).toHaveCount(0);
    await page.evaluate(() => {
      window.dispatchEvent(new PageTransitionEvent("pagehide", { persisted: true }));
      window.dispatchEvent(new Event("check-microphone"));
    });
    await expect(page.locator("body")).toHaveAttribute("data-mic", "ended");
    await expect(button("Start recording")).toBeEnabled();
  });
}

test("audio-studio microphone can stop before the first packet and retry", async ({ page }) => {
  await page.goto("/audio-studio");
  await page.getByRole("button", { name: "Set up a recording" }).click();
  const start = page.getByRole("button", { name: "Start recording", exact: true });
  await start.click();
  await page.getByRole("button", { name: "Stop and add to track" }).click();
  await page.evaluate(() => window.dispatchEvent(new Event("check-microphone")));
  await expect(page.locator("body")).toHaveAttribute("data-mic", "ended");
  await expect(page.getByRole("alert").filter({ hasText: "No usable recording" })).toBeVisible();
  await start.click();
  await expect(page.getByRole("status").filter({ hasText: "Microphone active" })).toBeVisible();
});

test("voice-recorder releases a stalled microphone if no audio arrives", async ({ page }) => {
  await page.clock.install();
  await page.goto("/voice-recorder");
  const start = page.getByRole("button", { name: "Start recording", exact: true });
  await start.click();
  await expect(page.getByRole("status").filter({ hasText: "Microphone active" })).toBeVisible();
  await page.clock.fastForward(8500);
  await page.evaluate(() => window.dispatchEvent(new Event("check-microphone")));
  await expect(page.locator("body")).toHaveAttribute("data-mic", "ended");
  await expect(page.getByRole("alert").filter({ hasText: "No usable recording" })).toBeVisible();
  await expect(start).toBeEnabled();
});
