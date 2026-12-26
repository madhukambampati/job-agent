import { readFile } from "node:fs/promises";
import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";

async function download(page: Page, name: string) {
  const [file] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Download " + name, exact: true }).click(),
  ]);
  expect(file.suggestedFilename()).toBe(name);
  return readFile(await file.path());
}

test("SQLite preserves 64-bit IDs in a saved database, the result grid and CSV", async ({ page }) => {
  await page.goto("/sql-playground");
  const sql = page.getByLabel("SQL", { exact: true });
  const run = page.getByRole("button", { name: "Run", exact: true });
  const ids = ["9007199254740993", "-9223372036854775808", "9223372036854775807", "42"];
  await expect(run).toBeEnabled({ timeout: 15000 });
  await sql.fill("CREATE TABLE tracked(ref INTEGER); INSERT INTO tracked VALUES " + ids.map(id => `(${id})`).join(",") + ";");
  await run.click();
  await expect(page.getByText(/4 rows changed/)).toBeVisible();
  await page.getByRole("button", { name: "Save database" }).click();
  const buffer = await download(page, "database.sqlite");
  await page.getByRole("button", { name: "Empty database" }).click();
  await expect(page.getByText(/No tables yet/)).toBeVisible();
  await page.getByText("Open your own SQLite file", { exact: true }).click();
  await page.locator('main input[type="file"]').first().setInputFiles({ buffer, name: "orders.sqlite", mimeType: "application/vnd.sqlite3" });
  await expect(page.getByText("orders.sqlite", { exact: true }).first()).toBeVisible();
  await sql.fill("SELECT ref, CAST(ref AS TEXT) AS original FROM tracked ORDER BY rowid;");
  await run.click();
  const result = page.getByRole("region", { name: "Result", exact: true });
  await expect(result.getByRole("cell")).toHaveText(ids.flatMap(id => [id, id]));
  await result.getByRole("button", { name: "Save as CSV" }).click();
  const csv = (await download(page, "result.csv")).toString("utf8");
  expect(csv).toBe("\uFEFFref,original\r\n" + ids.map(id => `${id},${id}\r\n`).join(""));
});

test("JSON and YAML flag values that would change and only export valid input", async ({ page }) => {
  const input = page.locator("main textarea:not([readonly])").first();
  const result = page.getByRole("region", { name: "Result", exact: true });
  await page.goto("/json-to-sql");
  await input.fill('[{"id":"9007199254740993"}]');
  expect((await download(page, "data.sql")).toString()).toContain("('9007199254740993')");
  for (const [source, message] of [
    ['[{"user":"first","user":"second"}]', /Duplicate JSON key/],
    ['[{"id":9007199254740993}]', /precision/],
    ['[{"a":1,"A":2}]', /SQLite.*same column/],
  ] as const) {
    await input.fill(source);
    await expect(result.getByRole("alert")).toContainText(message);
    await expect(result.getByRole("button", { name: /^Download/ })).toHaveCount(0);
  }
  await page.getByLabel("Quote names for", { exact: true }).selectOption("postgres");
  expect((await download(page, "data.sql")).toString()).toContain('INSERT INTO "people" ("a", "A")');
  await page.goto("/yaml-to-json");
  await input.fill("id: 9007199254740993");
  await expect(result.getByRole("alert")).toContainText(/precision/);
  await expect(result.getByRole("button", { name: /^Download/ })).toHaveCount(0);
  await input.fill('id: "9007199254740993"\nquantity: 19');
  expect(JSON.parse((await download(page, "data.json")).toString())).toEqual({ id: "9007199254740993", quantity: 19 });
});

test("prose punctuation, free comparisons and small discriminants survive editing", async ({ page }) => {
  const input = page.locator("main textarea:not([readonly])").first();
  const result = page.getByRole("region", { name: "Result", exact: true });
  await page.goto("/url-cleaner");
  await input.fill("Try https://example.invalid/path?utm_source=newsletter. Other: (https://example.invalid/a?ref=567&utm_source=x)");
  await expect(result.locator("textarea")).toHaveValue("Try https://example.invalid/path. Other: (https://example.invalid/a?ref=567)");
  await page.goto("/unit-price-calculator");
  await input.fill("Trial, 0, 250 ml\nRegular, 35, 1 litre");
  await expect(result.getByRole("cell", { name: "Free", exact: true })).toBeVisible();
  await expect(result.getByRole("cell", { name: "Not applicable", exact: true })).toBeVisible();
  await page.goto("/quadratic-solver");
  await page.getByLabel("b", { exact: true }).fill("2");
  await page.getByLabel("c", { exact: true }).fill("1.0000001");
  await expect(result.locator('dd[data-label^="Discriminant"]')).toHaveText("-4e-7");
});
