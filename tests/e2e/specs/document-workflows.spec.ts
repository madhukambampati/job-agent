import { readFile } from "node:fs/promises";
import type { Page } from "@playwright/test";
import jsQR from "jsqr";
import { expect, expectAccessible, test } from "./fixtures";

function trackPrivateRequests(page: Page) {
  const sent: string[] = [];
  page.on("request", r => {
    if (r.postDataBuffer() || !["GET", "HEAD"].includes(r.method()) || /private-synthetic/.test(r.url())) sent.push(r.url());
  });
  return sent;
}

async function download(page: Page, name: string | RegExp) {
  const pending = page.waitForEvent("download");
  await page.getByRole("button", { name, exact: true }).click();
  return readFile((await (await pending).path())!);
}

test("QR PNG and SVG round-trip UTF-8 and never send contents", async ({ page }) => {
  const sent = trackPrivateRequests(page);
  await page.goto("/qr-code-generator");
  const text = page.getByRole("textbox", { name: "Text or web address" });
  await text.fill("é".repeat(513));
  await expect(page.getByText("Shorten the text to 1,024 bytes or less.")).toBeVisible();
  const create = page.getByRole("button", { name: "Create QR code" });
  await expect(create).toBeDisabled();
  const original = "private-synthetic • తెలుగు हिन्दी العربية ñ <b>&";
  await text.fill(original);
  await create.click();
  for (const ext of ["png", "svg"]) {
    const bytes = await download(page, "Download qr-code." + ext);
    if (ext === "svg") expect(bytes.toString()).not.toMatch(/private-synthetic|script|<b>/);
    const raster = await page.evaluate(async ({ ext, file }) => {
      const img = new Image();
      img.src = "data:image/" + (ext === "png" ? "png" : "svg+xml") + ";base64," + file;
      await img.decode();
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 424;
      const ctx = canvas.getContext("2d")!;
      ctx.drawImage(img, 0, 0, 424, 424);
      return Array.from(ctx.getImageData(0, 0, 424, 424).data);
    }, { ext, file: bytes.toString("base64") });
    expect(jsQR(new Uint8ClampedArray(raster), 424, 424)?.data).toBe(original);
  }
  await expectAccessible(page);
  await text.fill("changed");
  await expect(page.getByRole("button", { name: /Download qr-code/ })).toHaveCount(0);
  expect(sent).toEqual([]);
});
