import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { expect, expectAccessible, test } from "./fixtures";

const fx = (name: string) => fileURLToPath(new URL(`../../../modules/private-ai/test/fixtures/${name}`, import.meta.url));

// Recognition is slow on CI machines; each test downloads the models once into a fresh browser profile.
test.describe.configure({ timeout: 180_000 });

test.describe("Private AI: text recognition", () => {
  test("nothing downloads until the user agrees, and the sizes are shown", async ({ page }) => {
    const models: string[] = [];
    page.on("request", (r) => { if (r.url().includes("/models/")) models.push(r.url()); });
    await page.goto("/image-to-text");
    const gate = page.getByRole("region", { name: "Download the model" });
    await expect(gate).toBeVisible();
    await expect(gate.getByText(/Text recognition engine \(Tesseract\): \d+(\.\d)? MB/)).toBeVisible();
    await expect(gate.getByText(/English text model: \d+(\.\d)? MB/)).toBeVisible();
    await expect(gate.getByText(/Licence: Apache-2\.0/).first()).toBeVisible();
    await expectAccessible(page);
    expect(models).toEqual([]);
    // Ticking Hindi adds its model to the list, still without downloading.
    await page.getByLabel("Hindi").check();
    await expect(gate.getByText(/Hindi text model: \d+(\.\d)? MB/)).toBeVisible();
    expect(models).toEqual([]);
  });

  test("downloads once, reads English text from a picture, and the manager can remove it", async ({ page }) => {
    await page.goto("/image-to-text");
    await page.getByRole("button", { name: /^Download .* and continue$/ }).click();
    await expect(page.getByLabel("Choose images", { exact: true })).toBeAttached({ timeout: 60_000 });
    await page.getByLabel("Choose images", { exact: true }).setInputFiles(fx("ocr-sample.png"));
    await page.getByRole("button", { name: "Recognise text" }).click();
    const box = page.getByLabel("Text from ocr-sample.png");
    await expect(box).toBeVisible({ timeout: 120_000 });
    const text = await box.inputValue();
    expect(text).toContain("Private toolkit sample 2026");
    expect(text).toContain("quick brown fox");
    await expect(page.getByText(/Average confidence \d+%/)).toBeVisible();
    const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download ocr-sample.txt" }).click()]);
    expect((await readFile((await dl.path())!, "utf8"))).toBe(text);
    await expectAccessible(page);

    // Reload: the model is stored, so the tool is ready without asking again.
    await page.reload();
    await expect(page.getByLabel("Choose images", { exact: true })).toBeAttached();
    await expect(page.getByRole("region", { name: "Download the model" })).toHaveCount(0);

    await page.goto("/ai-models");
    const list = page.getByRole("region", { name: "Stored models" });
    await expect(list.getByText(/Stored, \d/).first()).toBeVisible();
    await expectAccessible(page);
    await list.getByRole("button", { name: "Remove all models" }).click();
    await expect(page.getByText("Removed every model.")).toBeVisible();
    await expect(list.getByText(/^Stored, /)).toHaveCount(0);
    await page.goto("/image-to-text");
    await expect(page.getByRole("region", { name: "Download the model" })).toBeVisible();
  });

  test("reads a scanned PDF page by page", async ({ page }) => {
    await page.goto("/pdf-ocr");
    await page.getByRole("button", { name: /^Download .* and continue$/ }).click();
    await page.getByLabel("Choose a PDF", { exact: true }).setInputFiles(fx("scanned.pdf"));
    await page.getByRole("button", { name: "Recognise text" }).click();
    const box = page.getByLabel("Text from scanned.pdf");
    await expect(box).toBeVisible({ timeout: 150_000 });
    const text = await box.inputValue();
    expect(text).toMatch(/--- Page 1 ---[\s\S]*Invoice number 4821[\s\S]*--- Page 2 ---[\s\S]*Total due 315 rupees/);
    await expect(page.getByText(/2 pages recognised, average confidence \d+%/)).toBeVisible();
    await expectAccessible(page);
  });
});
