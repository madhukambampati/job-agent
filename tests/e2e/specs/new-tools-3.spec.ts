import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import jsQR from "jsqr";
import { strToU8, unzipSync, zipSync } from "fflate";

const save = async (page: Page, click: () => Promise<void>) => { const [d] = await Promise.all([page.waitForEvent("download"), click()]); return { name: d.suggestedFilename(), bytes: readFileSync(await d.path()) }; };
/** A picture with a dark left half and a light right half. */
const picture = async (page: Page, w = 400, h = 200) => Buffer.from(await page.evaluate(([w, h]) => { const c = document.createElement("canvas"); c.width = w!; c.height = h!; const x = c.getContext("2d")!; x.fillStyle = "#203040"; x.fillRect(0, 0, w!, h!); x.fillStyle = "#e0d0c0"; x.fillRect(w! / 2, 0, w! / 2, h!); return c.toDataURL("image/png").split(",")[1]!; }, [w, h]), "base64");
const pixels = (page: Page, png: Buffer) => page.evaluate(async b64 => { const i = await createImageBitmap(new Blob([Uint8Array.from(atob(b64), c => c.charCodeAt(0))])); const c = document.createElement("canvas"); c.width = i.width; c.height = i.height; const x = c.getContext("2d")!; x.drawImage(i, 0, 0); return { width: i.width, height: i.height, data: [...x.getImageData(0, 0, i.width, i.height).data] }; }, png.toString("base64"));

const PAGES = ["photo-filters", "meme-maker", "add-logo-to-image", "image-to-ascii", "svg-optimizer", "css-gradient-generator", "css-shadow-generator", "css-text-shadow-generator", "css-border-radius-generator", "css-glass-generator", "css-button-generator", "css-grid-generator", "color-palette-generator", "wifi-qr-code", "contact-qr-code", "upi-qr-code", "qr-code-scanner", "typing-speed-test", "tone-generator", "noise-generator", "metronome", "create-zip", "extract-zip", "file-locker", "biodata-maker", "invitation-maker", "chat-to-pdf", "letter-writer"];
for (const part of [0, 1, 2]) test(`new pages are accessible and fit a 320 px screen (${part + 1})`, async ({ page, context }) => {
  test.setTimeout(90_000);
  const failures: string[] = [];
  context.on("requestfailed", request => {
    if (new URL(request.url()).pathname === "/sw.js") failures.push(request.failure()?.errorText ?? "unknown");
  });
  await page.setViewportSize({ width: 320, height: 700 });
  const errors: string[] = []; page.on("pageerror", e => errors.push(e.message)); page.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
  for (const id of PAGES.filter((_, i) => i % 3 === part)) {
    await page.goto(`/${id}`); await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.locator("main").getByRole("button").first()).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth), id).toBeLessThanOrEqual(320);
    expect((await new AxeBuilder({ page }).include("main").analyze()).violations.map(v => `${id}: ${v.id} ${v.nodes[0]?.html}`)).toEqual([]);
  }
  // Navigate at normal speed, then check that the final tool is usable offline.
  const heading = await page.getByRole("heading", { level: 1 }).first().innerText();
  await page.waitForFunction(() => navigator.serviceWorker.controller?.state === "activated", null, { polling: 25, timeout: 5000 });
  await context.setOffline(true);
  try {
    expect((await page.reload())?.fromServiceWorker()).toBe(true);
    await expect(page.getByRole("main").getByRole("button").first()).toBeVisible();
    await expect(page.getByRole("heading", { level: 1 }).first()).toHaveText(heading);
  } finally {
    await context.setOffline(false);
  }
  expect(failures).toEqual([]);
  expect(errors).toEqual([]);
});

test("photo filters, memes and logos change the picture they should", async ({ page }) => {
  for (const id of ["photo-filters", "meme-maker", "add-logo-to-image"]) {
    await page.goto(`/${id}`); const png = await picture(page);
    await page.locator("main input[type=file]").first().setInputFiles({ name: "a.png", mimeType: "image/png", buffer: png });
    if (id === "photo-filters") await page.getByLabel("Filter", { exact: true }).selectOption("duotone");
    if (id === "add-logo-to-image") { await page.getByLabel("Your logo").setInputFiles({ name: "l.png", mimeType: "image/png", buffer: await picture(page, 40, 40) }); await expect(page.getByRole("img", { name: /Preview of a.png/ })).toBeVisible(); }
    await page.getByRole("button", { name: "Apply" }).click();
    const out = await pixels(page, (await save(page, () => page.getByRole("button", { name: /^Download a-/ }).first().click())).bytes), was = await pixels(page, png);
    expect([out.width, out.height]).toEqual([400, 200]);
    const at = (p: typeof out, x: number, y: number) => p.data.slice((y * 400 + x) * 4, (y * 400 + x) * 4 + 3);
    if (id === "photo-filters") { const [r, , b] = at(out, 390, 100); expect(r!).toBeGreaterThan(200); expect(b!).toBeLessThan(130); }
    else { expect(at(out, 200, 100)).toEqual(at(was, 200, 100)); expect(out.data).not.toEqual(was.data); }
  }
});

test("Meme Maker keeps Apply under the pointer when the preview finishes", async ({ page }) => {
  await page.goto("/meme-maker");
  const choose = page.getByLabel("Choose images", { exact: true });
  await expect(choose).toBeAttached();
  const png = await picture(page);
  // Pause the first real bitmap until the user starts pressing Apply.
  await page.evaluate(() => {
    window.createImageBitmap = new Proxy(window.createImageBitmap, {
      async apply(decode, owner, args) {
        window.createImageBitmap = decode;
        const bitmap = await Reflect.apply(decode, owner, args);
        await new Promise<void>(resolve => {
          document.addEventListener("release-preview", () => resolve(), { once: true });
          document.body.dataset.previewHeld = "yes";
        });
        return bitmap;
      },
    });
  });
  await choose.setInputFiles({ name: "a.png", mimeType: "image/png", buffer: png });
  await expect(page.locator("body")).toHaveAttribute("data-preview-held", "yes");
  const apply = page.getByRole("button", { name: "Apply", exact: true });
  await expect(apply).toBeEnabled();
  await apply.evaluate(button => button.scrollIntoView({ block: "center", behavior: "instant" }));
  const top = () => apply.evaluate(button => button.getBoundingClientRect().top + scrollY);
  const before = await top();
  const box = (await apply.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  try {
    await page.evaluate(() => document.dispatchEvent(new Event("release-preview")));
    await expect(page.getByRole("img", { name: "Preview of a.png with the effect applied" })).toBeVisible();
    expect(Math.abs(await top() - before)).toBeLessThan(1);
  } finally {
    await page.mouse.up();
  }
  const download = page.getByRole("button", { name: "Download a-meme.png", exact: true });
  await expect(download).toBeVisible();
  const file = await save(page, () => download.click());
  expect(file.name).toBe("a-meme.png");
  expect(await pixels(page, file.bytes)).toMatchObject({ width: 400, height: 200 });
  await page.getByLabel("Top text", { exact: true }).fill("Another caption");
  await expect(download).toHaveCount(0);
});

test("ASCII art has the chosen width", async ({ page }) => {
  await page.goto("/image-to-ascii");
  await page.locator("main input[type=file]").setInputFiles({ name: "a.png", mimeType: "image/png", buffer: await picture(page) });
  const { bytes } = await save(page, () => page.getByRole("button", { name: "Download", exact: true }).click());
  const rows = bytes.toString().split("\n"); expect(rows).toHaveLength(20); expect(rows[5]).toMatch(/^[@%#]{38,41}/);
});

test("CSS generators show what they write", async ({ page }) => {
  await page.goto("/css-shadow-generator");
  await page.getByLabel("Inside the box").check();
  await expect(page.getByLabel("Code")).toHaveValue(/^box-shadow: inset 0px 12px 28px -6px rgb\(15 23 42 \/ 35%\);$/);
  expect(await page.locator("section[aria-label=Result] .size-40").evaluate(e => getComputedStyle(e).boxShadow)).toContain("inset");
  await page.goto("/css-button-generator");
  await page.getByLabel("Text", { exact: true }).fill("<b>Go</b>");
  await expect(page.getByLabel("Code")).toHaveValue(/&lt;b&gt;Go/);
});

test("Wi-Fi, contact and UPI codes scan, and the scanner reads them back", async ({ page }) => {
  await page.goto("/upi-qr-code");
  await page.getByLabel("UPI ID").fill("nobank"); await page.getByLabel("Name of the person or shop").fill("Test Shop");
  await expect(page.getByText(/Check the UPI ID/)).toBeVisible(); await expect(page.getByRole("button", { name: "Create QR code" })).toBeDisabled();
  await page.getByLabel("UPI ID").fill("shop@example"); await page.getByRole("button", { name: "Create QR code" }).click();
  await save(page, () => page.getByRole("button", { name: "Download upi-qr-code.svg" }).click());
  await page.goto("/wifi-qr-code");
  await page.getByLabel("Network name").fill("Guest;1"); await page.getByLabel("Password", { exact: true }).fill("long password"); await page.getByRole("button", { name: "Create QR code" }).click();
  const { bytes } = await save(page, () => page.getByRole("button", { name: "Download wifi-qr-code.png" }).click());
  const p = await pixels(page, bytes); expect(jsQR(new Uint8ClampedArray(p.data), p.width, p.height)?.data).toBe("WIFI:T:WPA;S:Guest\\;1;P:long password;;");
  await page.goto("/qr-code-scanner"); await page.locator("main input[type=file]").setInputFiles({ name: "q.png", mimeType: "image/png", buffer: bytes });
  await expect(page.getByRole("heading", { name: "Wi-Fi network" })).toBeVisible(); await expect(page.getByText("WIFI:T:WPA;S:Guest\\;1;P:long password;;")).toBeVisible();
  await page.locator("main input[type=file]").setInputFiles({ name: "n.png", mimeType: "image/png", buffer: await picture(page) });
  await expect(page.getByText(/No QR code was found/)).toBeVisible();
});

test("typing test scores a finished passage", async ({ page }) => {
  await page.goto("/typing-speed-test");
  const text = await page.locator("p[lang=en]").innerText();
  await page.getByLabel(/^Type the text here/).pressSequentially("The"); await page.getByLabel(/^Type the text here/).fill(text);
  await expect(page.getByText(/^Finished: [\d,]+ words a minute, 100% correct\.$/)).toBeVisible();
});

test("tones and noise save as WAV; the metronome starts and stops", async ({ page }) => {
  await page.goto("/tone-generator"); await page.getByLabel(/^Length of the file/).fill("2");
  await page.getByRole("button", { name: "Play" }).click(); await page.getByRole("button", { name: "Stop" }).click();
  await page.getByRole("button", { name: "Make WAV file" }).click();
  const { name, bytes } = await save(page, () => page.getByRole("button", { name: /^Download tone/ }).click());
  expect(name).toBe("tone-440hz.wav"); expect(bytes.length).toBe(44 + 2 * 44100 * 2);
  await page.goto("/noise-generator"); await page.getByRole("button", { name: "Play" }).click(); await expect(page.getByRole("button", { name: "Stop" })).toBeVisible();
  await page.goto("/metronome"); await page.getByRole("button", { name: "Start", exact: true }).click(); await expect(page.locator("main [aria-hidden] .bg-primary")).toHaveCount(1); await page.getByRole("button", { name: "Stop" }).click(); await expect(page.locator("main [aria-hidden] .bg-primary")).toHaveCount(0);
});

test("ZIP files are made, listed and opened; bad ones are refused", async ({ page }) => {
  await page.goto("/create-zip"); const file = (name: string, text: string) => ({ name, mimeType: "text/plain", buffer: Buffer.from(text) });
  await page.locator("main input[type=file]").setInputFiles([file("a.txt", "one"), file("a.txt", "two"), file("తెలుగు.txt", "three")]);
  await page.getByRole("button", { name: "Make ZIP" }).click();
  const made = unzipSync((await save(page, () => page.getByRole("button", { name: "Download files.zip" }).click())).bytes);
  expect(Object.fromEntries(Object.entries(made).map(([k, v]) => [k, Buffer.from(v).toString()]))).toEqual({ "a.txt": "one", "a-2.txt": "two", "తెలుగు.txt": "three" });
  await page.goto("/extract-zip");
  await page.locator("main input[type=file]").setInputFiles({ name: "z.zip", mimeType: "application/zip", buffer: Buffer.from(zipSync({ "in/note.txt": strToU8("hello"), "../up.txt": strToU8("x") })) });
  const got = await save(page, () => page.getByRole("button", { name: "Download in/note.txt" }).click()); expect([got.name, got.bytes.toString()]).toEqual(["note.txt", "hello"]);
  expect((await save(page, () => page.getByRole("button", { name: "Download ../up.txt" }).click())).name).toBe("up.txt");
  await page.locator("main input[type=file]").setInputFiles({ name: "z.zip", mimeType: "application/zip", buffer: Buffer.from("not a zip") }); await expect(page.getByText(/This isn't a ZIP file/)).toBeVisible();
});

test("a locked file opens only with its passphrase", async ({ page }) => {
  await page.goto("/file-locker"); const pick = page.locator("main input[type=file]"), pass = page.getByLabel("Passphrase", { exact: true });
  await pick.setInputFiles({ name: "secret.txt", mimeType: "text/plain", buffer: Buffer.from("my secret") });
  await pass.fill("correct horse"); await page.getByLabel("Passphrase again").fill("correct horsy"); await page.getByRole("button", { name: "Lock file" }).click(); await expect(page.getByText("The two passphrases are not the same.")).toBeVisible();
  await page.getByLabel("Passphrase again").fill("correct horse"); await page.getByRole("button", { name: "Lock file" }).click();
  const locked = await save(page, () => page.getByRole("button", { name: "Download secret.txt.locked" }).click()); expect(locked.bytes.includes("my secret")).toBe(false);
  await pick.setInputFiles({ name: "x.locked", mimeType: "", buffer: locked.bytes });
  await pass.fill("wrong horse"); await page.getByRole("button", { name: "Unlock file" }).click(); await expect(page.getByText(/Wrong passphrase/)).toBeVisible();
  await pass.fill("correct horse"); await page.getByRole("button", { name: "Unlock file" }).click();
  expect((await save(page, () => page.getByRole("button", { name: "Download secret.txt" }).click())).bytes.toString()).toBe("my secret");
});
