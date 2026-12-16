import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import type { Page } from "@playwright/test";
import { readImageInfo } from "../../../modules/image-tools/src/engine";
import { expect, test } from "./fixtures";

async function add(page: Page, ...names: string[]) {
  const paths = names.map(name => fileURLToPath(new URL(`../../../modules/image-tools/test/fixtures/${name}`, import.meta.url)));
  await page.getByLabel("Choose images", { exact: true }).setInputFiles(paths);
}

async function noOutput(page: Page) {
  const main = page.getByRole("main");
  await expect(main.getByRole("button", { name: /^Download/ })).toHaveCount(0);
  await expect(main.getByRole("button", { name: "Open", exact: true })).toHaveCount(0);
  await expect(main.getByRole("heading", { name: "Results" })).toHaveCount(0);
}

async function downloadImage(page: Page, name: string) {
  const button = page.getByRole("button", { name: `Download ${name}`, exact: true });
  const [download] = await Promise.all([page.waitForEvent("download"), button.click()]);
  expect(download.suggestedFilename()).toBe(name);
  return readImageInfo(new Uint8Array(await readFile((await download.path())!)));
}

test("changing conversion options revokes individual downloads, ZIP and handoff until reconversion", async ({ page }) => {
  await page.goto("/image-converter");
  await add(page, "photo.png", "rotated.jpg", "not-an-image.jpg");
  const files = page.getByRole("list", { name: "Chosen files" });
  await expect(files.getByRole("alert")).toHaveCount(1);
  await page.getByRole("button", { name: "Convert to JPG (2 images)" }).click();
  await expect(page.getByRole("button", { name: /^Download all as ZIP/ })).toBeVisible();
  await page.getByLabel("Output format").selectOption("image/png");
  await noOutput(page);
  await expect(files.getByRole("alert")).toHaveCount(1);
  await page.getByRole("button", { name: "Convert to PNG (2 images)" }).click();
  await expect(page.getByRole("button", { name: /^Download all as ZIP/ })).toBeVisible();
  await page.getByRole("button", { name: "Remove rotated.jpg" }).click();
  await expect(page.getByRole("button", { name: /^Download all as ZIP/ })).toHaveCount(0);
  expect(await downloadImage(page, "photo.png")).toMatchObject({ kind: "png", width: 80, height: 60 });
  await page.getByLabel("Use this result in another tool").selectOption({ label: "Image Resizer" });
  await page.getByRole("button", { name: "Open", exact: true }).click();
  await expect(page).toHaveURL(/\/image-resizer$/);
  await expect(files.getByRole("listitem")).toHaveCount(1);
  await expect(files).toContainText("photo.png");
});

test("editing dimensions or adding a source retires previous resized files", async ({ page }) => {
  await page.goto("/image-resizer");
  await add(page, "photo.png");
  const width = page.getByLabel("Width (px)", { exact: true });
  const resize = page.getByRole("button", { name: "Resize", exact: true });
  await width.fill("40");
  await resize.click();
  await expect(page.getByRole("button", { name: "Download photo-40x30.png" })).toBeVisible();
  await width.fill("20");
  await noOutput(page);
  await resize.click();
  expect(await downloadImage(page, "photo-20x15.png")).toMatchObject({ kind: "png", width: 20, height: 15 });
  await add(page, "rotated.jpg");
  await noOutput(page);
  await page.getByRole("button", { name: "Resize 2 images" }).click();
  await expect(page.getByRole("button", { name: /^Download all as ZIP/ })).toBeVisible();
  await page.getByLabel("Resize method").selectOption("percent");
  await noOutput(page);
});

test("moving a crop invalidates the previous selection even when its dimensions stay the same", async ({ page }) => {
  await page.goto("/image-cropper");
  await page.getByLabel("Choose an image", { exact: true }).setInputFiles(
    fileURLToPath(new URL("../../../modules/image-tools/test/fixtures/photo.png", import.meta.url)),
  );
  const crop = page.getByRole("button", { name: /^Crop to/ });
  await crop.click();
  await expect(page.getByRole("button", { name: "Download photo-cropped.png" })).toBeVisible();
  await page.getByRole("group", { name: /^Crop area/ }).press("ArrowRight");
  await noOutput(page);
  await crop.click();
  expect(await downloadImage(page, "photo-cropped.png")).toMatchObject({ kind: "png", width: 64, height: 48 });
  await page.getByLabel("Output format").selectOption("image/jpeg");
  await noOutput(page);
});

test("a late encoder cannot replace the result of a newer conversion", async ({ page }) => {
  await page.goto("/image-converter");
  await add(page, "photo.png");
  // Hold the first real JPEG callback until the replacement PNG has finished.
  await page.evaluate(() => {
    const encode = HTMLCanvasElement.prototype.toBlob;
    HTMLCanvasElement.prototype.toBlob = function(callback, type, quality) {
      if (type !== "image/jpeg") return encode.call(this, callback, type, quality);
      HTMLCanvasElement.prototype.toBlob = encode;
      encode.call(this, blob => {
        document.addEventListener("release-jpeg", () => callback(blob), { once: true });
        document.body.dataset.jpegReady = "yes";
      }, type, quality);
    };
  });
  await page.getByRole("button", { name: "Convert to JPG", exact: true }).click();
  await expect(page.locator("body")).toHaveAttribute("data-jpeg-ready", "yes");
  await page.getByLabel("Output format").selectOption("image/png");
  await page.getByRole("button", { name: "Convert to PNG", exact: true }).click();
  await expect(page.getByRole("button", { name: "Download photo.png" })).toBeVisible();
  await page.evaluate(() => document.dispatchEvent(new Event("release-jpeg")));
  expect(await downloadImage(page, "photo.png")).toMatchObject({ kind: "png" });
  await expect(page.getByRole("button", { name: "Download photo.jpg" })).toHaveCount(0);
});
