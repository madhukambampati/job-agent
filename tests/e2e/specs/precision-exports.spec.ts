import { readFile } from "node:fs/promises";
import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";

async function exportedText(page: Page, fileName: string, label = "Download result") {
  const [file] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: label, exact: true }).click(),
  ]);
  expect(file.suggestedFilename()).toBe(fileName);
  return readFile(await file.path(), "utf8");
}

test("JSON Compare shows and downloads each digit of changed numeric IDs", async ({ page }) => {
  await page.goto("/json-diff");
  const first = '{"id":9007199254740992}';
  await page.locator('main input[type="file"]').first().setInputFiles({
    name: "first.json", mimeType: "application/json", buffer: Buffer.from(first),
  });
  await expect(page.getByLabel("First JSON", { exact: true })).toHaveValue(first);
  await page.getByLabel("Second JSON", { exact: true }).fill('{"id":9007199254740993}');
  const result = page.getByRole("region", { name: "Result", exact: true });
  await expect(result.getByRole("cell")).toHaveText(["$.id", "changed", "9007199254740992", "9007199254740993"]);
  expect(await exportedText(page, "json-diff.txt")).toContain("$.id\tchanged\t9007199254740992\t9007199254740993");
});

test("decimal roots and unit thresholds agree on screen and in the file", async ({ page }) => {
  const field = (label: string) => page.getByLabel(label, { exact: true });
  const values = page.getByRole("region", { name: "Result", exact: true }).locator("dd");
  await page.goto("/quadratic-solver");
  await field("b").fill("-1.4");
  await field("c").fill("0.49");
  await expect(values).toHaveText(["0.7", "0", "(0.7, 0)"]);
  expect(await exportedText(page, "quadratic-solver.txt")).toContain("x: 0.7\nDiscriminant (b² − 4ac): 0");
  await page.goto("/break-even-calculator");
  await field("Fixed costs").fill("100");
  await field("Price of one unit").fill("19.99");
  await field("Cost of one unit").fill("19.98");
  await expect(values).toHaveText(["10,000", "1,99,900.00", "0.01", "10,000"]);
  expect(await exportedText(page, "break-even-calculator.txt")).toContain("Units to break even: 10,000\nSales at that point: 1,99,900.00");
});

test("Text Locker gives plaintext a different filename after reopening a saved file", async ({ page }) => {
  await page.goto("/text-encryptor");
  const text = "Test • తెలుగు 27";
  await page.getByLabel("Text", { exact: true }).fill(text);
  await page.getByLabel("Passphrase").fill("local-only-test");
  const locked = await exportedText(page, "locked.txt", "Download locked.txt");
  expect(locked).toMatch(/^TK1\./);
  await page.getByLabel("Do", { exact: true }).selectOption("unlock");
  await page.locator('main input[type="file"]').first().setInputFiles({
    name: "locked.txt", mimeType: "text/plain", buffer: Buffer.from(locked),
  });
  expect(await exportedText(page, "unlocked.txt", "Download unlocked.txt")).toBe(text);
});
