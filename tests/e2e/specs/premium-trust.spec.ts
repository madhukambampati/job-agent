import { readFile } from "node:fs/promises";
import { PDFDocument, StandardFonts } from "@cantoo/pdf-lib";
import { createBackup } from "../../../packages/storage/src/backup";
import { pdfText, samplePdf } from "../../../modules/pdf-tools/test/samples";
import { expect, expectAccessible, test } from "./fixtures";

const approval = "I understand this replaces the data currently saved by Toolkit on this device.";
const restoreData = { localStorage: { "site.favourites": '["word-counter"]', "ui.country": "IN", "ui.locale": "en" }, kv: { "study.synthetic": { title: "Original synthetic workspace", cards: [1, 2] } } };

for (const encrypted of [false, true]) test(`premium restore: ${encrypted ? "protected" : "plain"} backup validates, reviews and restores in a fresh profile`, async ({ page }) => {
  await page.goto("/settings");
  expect(await page.evaluate(() => localStorage.getItem("site.favourites"))).toBeNull();
  const text = await createBackup(restoreData, encrypted ? "synthetic-river-42" : undefined);
  await page.locator('input[type="file"]').setInputFiles({ name: "backup.json", mimeType: "application/json", buffer: Buffer.from(text) });
  if (encrypted) {
    await page.getByLabel("Backup passphrase", { exact: true }).fill("wrong");
    await page.getByRole("button", { name: "Restore this backup", exact: true }).click();
    await expect(page.getByRole("status").filter({ hasText: "The passphrase is wrong" })).toBeVisible();
    expect(await page.evaluate(() => localStorage.getItem("site.favourites"))).toBeNull();
    await page.getByLabel("Backup passphrase", { exact: true }).fill("synthetic-river-42");
  }
  await page.getByRole("button", { name: "Restore this backup", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Review before restoring", exact: true })).toBeFocused();
  await expect(page.getByText("3 browser settings and 1 saved workspace entries.", { exact: true })).toBeVisible();
  const commit = page.getByRole("button", { name: "Restore backup now", exact: true });
  await expect(commit).toBeDisabled();
  expect(await page.evaluate(() => localStorage.getItem("site.favourites"))).toBeNull();
  await expectAccessible(page);
  await page.getByRole("checkbox", { name: approval, exact: true }).check();
  await commit.click();
  await expect(page.getByRole("status").filter({ hasText: /^Restored\./ })).toContainText("3 browser settings and 1 saved workspace entries.");
  expect(await page.evaluate(() => localStorage.getItem("site.favourites"))).toBe(restoreData.localStorage["site.favourites"]);
  await page.getByRole("button", { name: "Reload to finish", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Settings and your data");
  await expect(page.getByRole("combobox", { name: "Country", exact: true })).toHaveValue("IN");
  const stored = await page.evaluate(async () => new Promise(resolve => {
    const request = indexedDB.open("platform");
    request.onsuccess = () => { const db = request.result; const tx = db.transaction("kv"); const read = tx.objectStore("kv").get("study.synthetic"); read.onsuccess = () => { resolve(read.result); db.close(); }; };
  }));
  expect(stored).toEqual(restoreData.kv["study.synthetic"]);
});

test("premium restore: cancel, corrupt payload and unsupported versions preserve existing data", async ({ page }) => {
  await page.goto("/settings");
  await page.evaluate(() => localStorage.setItem("site.favourites", '["json-formatter"]'));
  const valid = await createBackup(restoreData);
  await page.locator('input[type="file"]').setInputFiles({ name: "valid.json", mimeType: "application/json", buffer: Buffer.from(valid) });
  await page.getByRole("button", { name: "Restore this backup", exact: true }).click();
  await page.getByRole("button", { name: "Cancel restore", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "Restore cancelled" })).toBeVisible();
  const envelope = JSON.parse(valid);
  for (const data of [{ ...envelope, version: 0 }, { ...envelope, version: 99 }, { ...envelope, data: { localStorage: { invalid: 12 }, kv: {} } }, { ...envelope, data: { localStorage: {}, kv: { "system.restore-journal": {} } } }]) {
    await page.locator('input[type="file"]').setInputFiles({ name: "invalid.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(data)) });
    await expect(page.getByRole("status").filter({ hasText: /not supported|newer version|damaged/ })).toBeVisible();
    expect(await page.evaluate(() => localStorage.getItem("site.favourites"))).toBe('["json-formatter"]');
    await expect(page.getByRole("button", { name: "Restore backup now", exact: true })).toHaveCount(0);
  }
});

test("premium restore: interrupted local settings replacement recovers on reload", async ({ page }) => {
  await page.goto("/settings");
  // Opening IndexedDB before the app has migrated it creates an empty database.
  await expect(page.locator("#main h1")).toHaveText("Settings and your data");
  await page.evaluate(async () => {
    localStorage.setItem("site.favourites", '["word-counter"]');
    const previousLocal = Object.fromEntries(Object.entries(localStorage));
    await new Promise<void>((resolve, reject) => {
      const request = indexedDB.open("platform");
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains("kv")) {
          db.close();
          reject(new Error("Settings opened without a migrated storage database"));
          return;
        }
        const tx = db.transaction("kv", "readwrite");
        tx.objectStore("kv").put({ version: 1, previousLocal }, "system.restore-journal");
        tx.oncomplete = () => { db.close(); resolve(); };
        tx.onabort = () => { db.close(); reject(tx.error); };
      };
    });
    localStorage.clear(); localStorage.setItem("site.favourites", '["json-formatter"]');
  });
  await page.reload();
  await expect(page.locator("#main h1")).toHaveText("Settings and your data");
  expect(await page.evaluate(() => localStorage.getItem("site.favourites"))).toBe('["word-counter"]');
});

test("premium compression: a larger raster PDF warns and makes the identical original primary", async ({ page }) => {
  const pdf = await PDFDocument.create(), font = await pdf.embedFont(StandardFonts.Helvetica);
  pdf.addPage([600, 400]).drawText("Original selectable content", { x: 40, y: 200, font, size: 20 });
  const original = Buffer.from(await pdf.save());
  await page.goto("/compress-pdf");
  await page.getByLabel("Choose a PDF", { exact: true }).setInputFiles({ name: "synthetic.pdf", mimeType: "application/pdf", buffer: original });
  await expect(page.getByRole("list", { name: "Chosen PDF", exact: true })).toContainText("1 page");
  await page.getByRole("radio", { name: /^Pages as pictures/ }).check();
  await page.getByRole("button", { name: "Compress PDF", exact: true }).click();
  await expect(page.getByRole("heading", { name: "This made the file bigger", exact: true })).toBeVisible();
  await expect(page.getByRole("region", { name: "Result", exact: true })).toContainText("Keep the original");
  const first = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download original synthetic.pdf", exact: true }).click();
  expect(await readFile((await (await first).path())!)).toEqual(original);
  const second = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download processed copy synthetic-compressed.pdf", exact: true }).click();
  const saved = await readFile((await (await second).path())!);
  expect(saved.length).toBeGreaterThan(original.length);
  expect((await PDFDocument.load(saved)).getPageCount()).toBe(1);
  expect((await pdfText(new Uint8Array(saved))).join(" ").trim()).toBe("");
  await expectAccessible(page);
});

test("premium compression: a missed PDF target keeps the original primary and reports actual bytes", async ({ page }) => {
  test.setTimeout(90_000);
  const original = Buffer.from(await samplePdf(8, { noise: 200, size: [600, 800] }));
  await page.goto("/compress-pdf");
  await page.getByLabel("Choose a PDF", { exact: true }).setInputFiles({ name: "target.pdf", mimeType: "application/pdf", buffer: original });
  await expect(page.getByRole("list", { name: "Chosen PDF", exact: true })).toContainText("8 pages");
  await page.getByRole("radio", { name: /^Fit a size limit/ }).check();
  await page.getByLabel(/Maximum size/).fill("10");
  await page.getByRole("button", { name: "Compress to under 10 KB", exact: true }).click();
  const region = page.getByRole("region", { name: "Result", exact: true });
  await expect(region).toContainText("not reached", { timeout: 60_000 });
  await expect(region).not.toContainText("File reduced");
  const first = page.waitForEvent("download");
  await region.getByRole("button", { name: "Download original target.pdf", exact: true }).click();
  expect(await readFile((await (await first).path())!)).toEqual(original);
  const second = page.waitForEvent("download");
  await region.getByRole("button", { name: /^Download processed copy/ }).click();
  const processed = await readFile((await (await second).path())!);
  expect(processed.length).toBeGreaterThan(10_000);
  expect((await PDFDocument.load(processed)).getPageCount()).toBe(8);
  await expectAccessible(page);
});
