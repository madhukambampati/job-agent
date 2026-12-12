import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { PDFDocument } from "@cantoo/pdf-lib";
import { expect, expectAccessible, test } from "./fixtures";

const PHOTO = fileURLToPath(new URL("../../../modules/image-tools/test/fixtures/photo.jpg", import.meta.url));

test.describe("Cross-module workspace", () => {
  test("favourites and recently used tools show on the home page and in My data", async ({ page }) => {
    await page.goto("/merge-pdf");
    const star = page.getByRole("button", { name: "Favourite", exact: true });
    await expect(star).toHaveAttribute("aria-pressed", "false");
    await expect(star).toHaveAttribute("title", "Add Merge PDF to favourites");
    await star.click();
    await expect(star).toHaveAttribute("aria-pressed", "true");
    await expect(star).toHaveAttribute("title", "Remove Merge PDF from favourites");
    await page.goto("/image-resizer");
    // The SEO summary has the same title before the tool has started.
    await expect(page.locator("main.prerender")).toHaveCount(0);
    await expect(page.getByRole("heading", { level: 1, name: "Image Resizer" })).toBeVisible();
    await page.goto("/");
    const fav = page.getByRole("region", { name: "Your favourite tools" });
    await expect(fav.getByRole("link", { name: "Merge PDF" })).toBeVisible();
    await expect(page.getByRole("region", { name: "Recently used" }).getByRole("link", { name: "Image Resizer" })).toBeVisible();
    await expectAccessible(page);

    // Recent tools stay in this tab unless the user asks to remember them.
    expect(await page.evaluate(() => localStorage.getItem("site.recent"))).toBeNull();
    await page.goto("/my-data");
    await page.getByLabel(/Remember recently used tools on this device/).check();
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem("site.recent") ?? "[]"))).toEqual(["image-resizer", "merge-pdf"]);
    await page.getByLabel(/Remember recently used tools on this device/).uncheck();
    expect(await page.evaluate(() => localStorage.getItem("site.recent"))).toBeNull();

    // The stored favourites appear as a group that can be deleted on its own.
    const stored = page.getByRole("region", { name: "Saved on this device" });
    await expect(stored.getByText("Favourite and recent tools", { exact: false }).first()).toBeVisible();
    await expectAccessible(page);
    page.once("dialog", (d) => void d.accept());
    await stored.getByRole("button", { name: "Delete Favourite and recent tools" }).click();
    await expect(page.getByText(/Deleted Favourite and recent tools/)).toBeVisible();
    expect(await page.evaluate(() => localStorage.getItem("site.favourites"))).toBeNull();
  });

  test("a result can be handed to another tool without uploading or downloading it", async ({ page }) => {
    await page.goto("/image-resizer");
    await page.getByLabel("Choose images", { exact: true }).setInputFiles(PHOTO);
    await page.getByLabel("Resize method").selectOption("width");
    await page.getByLabel("Width (px)").fill("40");
    await page.getByRole("button", { name: "Resize", exact: true }).click();
    const send = page.getByLabel("Use this result in another tool");
    await expect(send).toBeVisible();
    // Only tools that take images are offered.
    const options = await send.locator("option").allTextContents();
    expect(options).toContain("Images to PDF");
    expect(options).not.toContain("Merge PDF");
    expect(options).not.toContain("Image Resizer");
    await send.selectOption({ label: "Images to PDF" });
    await page.getByRole("button", { name: "Open", exact: true }).click();

    await expect(page).toHaveURL(/\/images-to-pdf$/);
    await expect(page.getByRole("status").filter({ hasText: "passed on from Image Resizer" })).toBeVisible();
    await page.getByRole("button", { name: /^Make PDF/ }).click();
    const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: /^Download .*\.pdf$/ }).first().click()]);
    const doc = await PDFDocument.load(await readFile((await dl.path())!));
    expect(doc.getPageCount()).toBe(1);

    // A hand-off is used once: reloading the page doesn't bring the file back.
    await page.reload();
    await expect(page.getByText("passed on from")).toHaveCount(0);
  });

  test("My data page is accessible with nothing stored", async ({ page }) => {
    await page.goto("/my-data");
    await expect(page.getByRole("heading", { level: 1, name: "My data on this device" })).toBeVisible();
    await expect(page.getByText("Nothing is saved on this device.")).toBeVisible();
    await expectAccessible(page);
  });
});
