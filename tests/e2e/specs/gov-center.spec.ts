import { readFile } from "node:fs/promises";
import type { Page } from "@playwright/test";
import { readImageInfo } from "../../../modules/image-tools/src/engine";
import { encodePng, portraitPng, signaturePng } from "../../../modules/gov-center/test/samples";
import { samplePdf } from "../../../modules/pdf-tools/test/samples";
import { expect, expectAccessible, test } from "./fixtures";

const asFile = (name: string, bytes: Uint8Array, mimeType: string) => ({ name, mimeType, buffer: Buffer.from(bytes) });

async function download(page: Page, name: string) {
  const button = page.getByRole("button", { name: `Download ${name}`, exact: true });
  await expect(button).toBeVisible({ timeout: 30_000 });
  const [dl] = await Promise.all([page.waitForEvent("download"), button.click()]);
  return new Uint8Array(await readFile((await dl.path())!));
}

/** The colour at a point of a downloaded image, decoded by the browser. */
async function pixel(page: Page, bytes: Uint8Array, fx: number, fy: number) {
  return page.evaluate(async ({ data, fx, fy }) => {
    const bmp = await createImageBitmap(new Blob([new Uint8Array(data)]));
    const c = new OffscreenCanvas(bmp.width, bmp.height);
    const x = c.getContext("2d")!;
    x.drawImage(bmp, 0, 0);
    return [...x.getImageData(Math.floor(fx * (bmp.width - 1)), Math.floor(fy * (bmp.height - 1)), 1, 1).data].slice(0, 3);
  }, { data: [...bytes], fx, fy });
}

test.describe("Government Application Center", () => {
  test("pages load and pass accessibility checks", async ({ page }) => {
    for (const r of ["/government-standards", "/passport-photo", "/signature-resizer", "/document-checker"]) {
      await page.goto(r);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await expectAccessible(page);
    }
  });

  test("the requirements list links every entry to its official source", async ({ page }) => {
    await page.goto("/government-standards");
    const items = page.getByRole("list", { name: "Standards" }).getByRole("listitem").filter({ has: page.getByRole("heading") });
    await expect(items).toHaveCount(6);
    for (const host of ["travel.state.gov", "www.gov.uk", "www.passportindia.gov.in", "www.canada.ca", "www.passports.gov.au"]) await expect(page.locator(`a[href^="https://${host}/"]`).first()).toBeVisible();
    await page.getByLabel("Country").selectOption("Canada");
    await expect(items).toHaveCount(1);
    await expect(items.first()).toContainText("50 mm wide by 70 mm high");
    await expect(items.first()).toContainText("guarantor");
    await page.getByLabel("Country").selectOption("Australia");
    await expect(items.first()).toContainText("under 3");
    await page.getByLabel("Country").selectOption("India");
    await expect(items).toHaveCount(1);
    // QA audit: no approval guarantee, and no photo is needed at a Passport Seva Kendra.
    await expect(page.getByRole("note").filter({ hasText: "No approval guarantee." })).toBeVisible();
    await expect(items.first()).toContainText("Applicants aged 4 and above");
    await expect(items.first()).toContainText("Children below 4 must bring");
    await items.getByRole("link", { name: "Prepare this photo" }).click();
    await expect(page).toHaveURL(/passport-photo\?standard=india-passport-print/);
    await expect(page.getByLabel("Requirement")).toHaveValue("india-passport-print");
    await expect(page.getByRole("note").filter({ hasText: "Only the issuing authority decides" })).toBeVisible();
  });

  test("Indian passport photo: 35 × 45 mm at 300 DPI, checked, with a print sheet", async ({ page }) => {
    await page.goto("/passport-photo");
    await page.getByLabel("Choose a photo", { exact: true }).setInputFiles([asFile("me.png", portraitPng(), "image/png")]);
    const box = page.getByTestId("crop-box");
    await expect(box).toBeVisible({ timeout: 20_000 });
    // Keyboard moves the crop.
    const before = await box.getAttribute("aria-valuetext");
    await box.focus();
    await page.keyboard.press("ArrowDown");
    await expect(box).not.toHaveAttribute("aria-valuetext", before!);
    await expectAccessible(page);
    await page.getByRole("button", { name: "Make photo" }).click();
    const photo = await download(page, "me-413x531.jpg");
    const info = readImageInfo(photo)!;
    expect([info.kind, info.width, info.height, Math.round(info.dpi!.x)]).toEqual(["jpeg", 413, 531, 300]);
    await expect(page.getByRole("heading", { name: /Checks: meets the stated file requirements/ })).toBeVisible();
    await expect(page.getByText(/It looks plain and light/)).toBeVisible();
    const sheet = await download(page, "me-sheet-4x6.jpg");
    const s = readImageInfo(sheet)!;
    expect([s.width, s.height]).toEqual([1200, 1800]);
    await expect(page.getByText(/copies at exactly 35 × 45 mm/)).toBeVisible();
  });

  test("US printed passport photo retains physical guidance and only checks the original", async ({ page }) => {
    await page.goto("/passport-photo?standard=us-passport-print");
    await expect(page.getByText(/25–35 mm/).first()).toBeVisible();
    await page.getByLabel("Choose a photo", { exact: true }).setInputFiles([asFile("dark.png", portraitPng(900, 1100, 70), "image/png")]);
    await expect(page.getByRole("list", { name: "File checks" })).toBeVisible();
    await expect(page.getByTestId("crop-box")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Make photo" })).toHaveCount(0);
  });

  test("UK digital photo is only checked, never changed", async ({ page }) => {
    await page.goto("/passport-photo?standard=uk-passport-digital");
    await expect(page.getByText("This authority crops the photo itself, or doesn't allow it to be changed, so this tool only checks your file. Use the original photo straight from the camera.", { exact: true })).toBeVisible();
    await page.getByLabel("Choose a photo", { exact: true }).setInputFiles([asFile("small.png", portraitPng(500, 700), "image/png")]);
    const checks = page.getByRole("list", { name: "File checks" });
    await expect(checks).toContainText("width must be at least 600", { timeout: 20_000 });
    await expect(page.getByRole("button", { name: "Make photo" })).toHaveCount(0);
  });

  test("photo assessment follows the original across preset changes, crops and replacement", async ({ page }) => {
    // A coloured top strip on a white image. A tight centre crop excludes the strip.
    const rgb = new Uint8Array(700 * 850 * 3).fill(255);
    let seed = 42;
    for (let i = 0; i < 700 * 80 * 3; i++) {
      seed = Math.imul(seed, 1664525) + 1013904223;
      rgb[i] = seed >>> 24;
    }
    await page.goto("/passport-photo?standard=uk-passport-digital");
    const choose = page.getByLabel("Choose a photo", { exact: true });
    const preset = page.getByLabel("Requirement", { exact: true });
    const checks = page.getByRole("list", { name: "File checks" });
    const background = page.getByText(/^Background estimate/);
    await choose.setInputFiles(asFile("edges.png", encodePng(rgb, 700, 850), "image/png"));
    await expect(checks).toContainText("700 × 850 pixels");
    await expect(background).toContainText("uneven or coloured");
    const warning = await background.innerText();
    const ukChecks = await checks.innerText();
    await preset.selectOption("canada-passport-print");
    await expect(checks).toContainText("shape must be 50 : 70");
    await expect(background).toHaveText(warning);
    await preset.selectOption("uk-passport-digital");
    await expect(checks).toHaveText(ukChecks, { useInnerText: true });
    await expect(background).toHaveText(warning);

    await preset.selectOption("india-passport-print");
    await page.getByLabel("Size of the box").fill("60");
    await page.getByRole("button", { name: "Make photo" }).click();
    await expect(checks).toContainText("413 × 531 pixels");
    await expect(background).toContainText("It looks plain and light");
    await preset.selectOption("uk-passport-digital");
    await expect(checks).toHaveText(ukChecks, { useInnerText: true });
    await expect(background).toHaveText(warning);
    await expect(page.getByRole("list", { name: "Results" })).toHaveCount(0);

    await choose.setInputFiles(asFile("bright.png", portraitPng(500, 700), "image/png"));
    await expect(checks).toContainText("width must be at least 600");
    await expect(background).toContainText("It looks plain and light");
  });

  test("photo assessment ignores a late preview after changing the preset and file", async ({ page }) => {
    await page.goto("/passport-photo?standard=uk-passport-digital");
    const choose = page.getByLabel("Choose a photo", { exact: true });
    await expect(choose).toBeAttached();
    // Hold the first real preview until the replacement is fully checked.
    await page.evaluate(() => {
      const encode = HTMLCanvasElement.prototype.toBlob;
      HTMLCanvasElement.prototype.toBlob = function (callback, type, quality) {
        HTMLCanvasElement.prototype.toBlob = encode;
        encode.call(this, blob => {
          window.addEventListener("finish-first-photo", () => callback(blob), { once: true });
          document.body.dataset.preview = "pending";
        }, type, quality);
      };
    });
    await choose.setInputFiles(asFile("dark.png", portraitPng(700, 850, 45), "image/png"));
    await expect(page.locator("body")).toHaveAttribute("data-preview", "pending");
    await page.getByLabel("Requirement", { exact: true }).selectOption("canada-passport-print");
    await choose.setInputFiles(asFile("light.png", portraitPng(500, 700), "image/png"));
    const checks = page.getByRole("list", { name: "File checks" });
    await expect(checks).toContainText("500 × 700 pixels");
    const photo = page.getByRole("img", { name: "The chosen photo" });
    const src = await photo.getAttribute("src");
    await page.evaluate(async () => {
      window.dispatchEvent(new Event("finish-first-photo"));
      await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
    });
    await expect(photo).toHaveAttribute("src", src!);
    await expect(checks).toContainText("500 × 700 pixels");
    await expect(page.getByText(/^Background estimate/)).toContainText("It looks plain and light");
  });

  test("own requirement: exact pixels and a KB range", async ({ page }) => {
    await page.goto("/passport-photo");
    await page.getByLabel("Requirement").selectOption("custom");
    await page.getByLabel("Width (pixels)").fill("200");
    await page.getByLabel("Height (pixels)").fill("230");
    await page.getByLabel("Minimum size (KB)").fill("20");
    await page.getByLabel("Maximum size (KB)").fill("50");
    await page.getByLabel("Choose a photo", { exact: true }).setInputFiles([asFile("exam.png", portraitPng(), "image/png")]);
    await page.getByRole("button", { name: "Make photo" }).click();
    const photo = await download(page, "exam-200x230.jpg");
    expect([readImageInfo(photo)!.width, readImageInfo(photo)!.height]).toEqual([200, 230]);
    expect(photo.length).toBeGreaterThanOrEqual(20 * 1024);
    expect(photo.length).toBeLessThanOrEqual(50_000);
    await expect(page.getByRole("heading", { name: /meets the stated file requirements/ })).toBeVisible();
  });

  test("signature: cropped to the ink, white paper, exact size and KB range", async ({ page }) => {
    await page.goto("/signature-resizer");
    await page.getByLabel("Choose a signature photo or scan", { exact: true }).setInputFiles([asFile("sign.png", signaturePng(), "image/png")]);
    await expect(page.getByText(/Check your form’s rules/)).toBeVisible();
    const cleanup = page.getByRole("checkbox", { name: /Make the paper white/ });
    await expect(cleanup).not.toBeChecked();
    await cleanup.check();
    await page.getByLabel("Width (pixels)").fill("140");
    await page.getByLabel("Height (pixels)").fill("60");
    await page.getByLabel("Minimum size (KB)").fill("10");
    await page.getByLabel("Maximum size (KB)").fill("20");
    await page.getByRole("button", { name: "Prepare signature" }).click();
    const sig = await download(page, "sign-140x60.jpg");
    expect([readImageInfo(sig)!.width, readImageInfo(sig)!.height]).toEqual([140, 60]);
    expect(sig.length).toBeGreaterThanOrEqual(10 * 1024);
    expect(sig.length).toBeLessThanOrEqual(20_000);
    for (const [x, y] of [[0, 0], [1, 1], [0, 1]] as const) for (const v of await pixel(page, sig, x, y)) expect(v).toBeGreaterThan(245);
    await expect(page.getByText("Meets every requirement you entered.")).toBeVisible();
    await expectAccessible(page);
    await page.getByLabel("Width (pixels)").fill("0");
    await expect(page.getByText("Enter a whole number from 1 to 100,000.")).toBeVisible();
    await expect(page.getByText("Meets every requirement you entered.")).toHaveCount(0);
    await expect(page.getByRole("button", { name: /Download sign-/ })).toHaveCount(0);
  });

  test("document checker distinguishes text, multiple TIFF pages and a truncated PNG", async ({ page }) => {
    await page.goto("/document-checker");
    await page.getByLabel("Most pages").fill("1");
    const tiff = await readFile(new URL("../../../modules/image-tools/test/fixtures/scan.tiff", import.meta.url));
    const png = portraitPng(180, 100);
    await page.getByLabel("Choose files to check", { exact: true }).setInputFiles([
      asFile("notes.pdf", new TextEncoder().encode("Plain text"), "application/pdf"),
      asFile("scan.tiff", tiff, "image/tiff"),
      asFile("partial.png", png.slice(0, 48), "image/png"),
      asFile("complete.png", png, "image/png"),
    ]);
    const row = (name: string) => page.getByRole("list", { name: "Checked files" }).locator(":scope > li").filter({ hasText: name });
    await expect(row("notes.pdf")).toContainText("Partly unknown");
    await expect(row("scan.tiff")).toContainText("3 pages; at most 1");
    await page.getByLabel("Most pages").fill("3");
    await expect(row("scan.tiff")).toContainText("Meets the requirement");
    await page.getByLabel("PNG", { exact: true }).check();
    await page.getByLabel("Width (pixels)", { exact: true }).fill("180");
    await page.getByLabel("Height (pixels)", { exact: true }).fill("100");
    await expect(row("partial.png")).toContainText("incomplete or damaged");
    await expect(row("partial.png")).not.toContainText("Meets the requirement");
    await expect(row("complete.png")).toContainText("Meets the requirement");
  });

  test("document checker flags type, size and pages", async ({ page }) => {
    await page.goto("/document-checker");
    await page.getByLabel("JPG").check();
    await page.getByLabel("PDF").check();
    await page.getByLabel("Maximum size (KB)").fill("100");
    await page.getByLabel("Most pages").fill("2");
    await page.getByLabel("Choose files to check", { exact: true }).setInputFiles([
      asFile("scan.png", portraitPng(400, 400), "image/png"),
      asFile("form.pdf", await samplePdf(3), "application/pdf"),
      asFile("ok.pdf", await samplePdf(1), "application/pdf"),
    ]);
    const list = page.getByRole("list", { name: "Checked files" });
    await expect(list.locator(":scope > li")).toHaveCount(3, { timeout: 20_000 });
    await expect(page.getByRole("list", { name: "Checks for scan.png" })).toContainText("PNG; needs JPG, PDF");
    await expect(page.getByRole("list", { name: "Checks for form.pdf" })).toContainText("3 pages; at most 2");
    await expect(list.locator(":scope > li").filter({ hasText: "ok.pdf" })).toContainText("Meets the requirement");
    await expectAccessible(page);
  });
});
