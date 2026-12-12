import { readFile } from "node:fs/promises";
import { encodePng } from "../../../modules/gov-center/test/samples";
import { readImageInfo } from "../../../modules/image-tools/src/engine";
import rows from "../../../scripts/i18n/tool-phrases.json" with { type: "json" };
import { expect, expectAccessible, test } from "./fixtures";

for (const [i, locale] of ["en","te","hi","es","ar"].entries()) {
  const tx = (key: string) => rows.find(row => row[0] === key)?.[i] ?? key;
  test(`Localized repair and timeline ${locale}`, async ({ page }) => {
    await page.addInitScript(l => localStorage.setItem("ui.locale", l), locale);
    const button = (key: string) => page.getByRole("button", { name: tx(key), exact: true });
    await page.goto("/image-watermark-remover");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(tx("Image Watermark Repair"));
    const buffer = Buffer.from(encodePng(new Uint8Array(160*120*3).fill(130), 160, 120));
    await page.getByLabel(tx("Choose an image"), { exact: true }).setInputFiles({ name: "sample.png", mimeType: "image/png", buffer });
    await button("Preview repair").click();
    const [out] = await Promise.all([page.waitForEvent("download"), button("Download cleaned PNG").click()]);
    expect(readImageInfo(new Uint8Array(await readFile((await out.path())!)))).toMatchObject({ kind: "png", width: 160, height: 120 });
    await expectAccessible(page);
    await page.goto("/video-studio");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(tx("Video Studio"));
    await expect(page.getByRole("link", { name: tx("Trim"), exact: true })).toHaveAttribute("href", "/trim-video");
    await button("Add text").click();
    await page.getByRole("tab", { name: tx("Export"), exact: true }).click();
    await expect(button("Export video")).toBeVisible();
    await expect(page.getByText(tx("No unmuted clips contain an audio track. This export will have no sound."))).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await expectAccessible(page);
  });
}
