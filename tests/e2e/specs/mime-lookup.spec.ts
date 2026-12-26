import { readFile } from "node:fs/promises";
import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";

async function watchLookup(page: Page) {
  const result = page.getByRole("region", { name: "Result", exact: true });
  const rows = result.locator("tbody tr");
  const download = result.getByRole("button", { name: "Download result" });
  await expect(rows.nth(1)).toBeVisible();

  // Polling the final result alone misses a table that disappears for a single update.
  const monitor = await result.evaluateHandle(region => {
    let gaps = 0;
    const observer = new MutationObserver(() => {
      if (!region.querySelector("tbody tr")) gaps++;
    });
    observer.observe(region, { childList: true, subtree: true });
    return () => { observer.disconnect(); return gaps; };
  });
  return { result, rows, download, gaps: () => monitor.evaluate(stop => stop()) };
}

test("MIME lookup keeps rows between valid searches and downloads only the current match", async ({ page }) => {
  await page.goto("/mime-type-lookup");
  const input = page.getByLabel(/File extension or type/);
  const { result, rows, download, gaps } = await watchLookup(page);
  await page.getByRole("button", { name: "Try an example" }).click();
  await expect(rows).toHaveCount(1);
  await expect(rows).toContainText(".docx");
  await input.clear();
  await expect(rows.nth(1)).toBeVisible();
  await input.pressSequentially("png");
  await expect(rows).toHaveCount(1);
  await expect(rows).toContainText("image/png");
  expect(await gaps()).toBe(0);

  await input.fill("no-such-extension");
  await expect(result.getByRole("alert")).toContainText("Not in this list");
  await expect(rows).toHaveCount(0);
  await expect(download).toHaveCount(0);
  await input.fill(".pdf");
  await expect(rows).toContainText("application/pdf");
  const [file] = await Promise.all([page.waitForEvent("download"), download.click()]);
  expect(await readFile(await file.path(), "utf8")).toBe("Extension\tMIME type\n.pdf\tapplication/pdf");
});

test("HTTP status filtering keeps matching rows and exports the recovered 404 result", async ({ page }) => {
  await page.goto("/http-status-codes");
  const input = page.getByLabel(/Code or word/);
  const { result, rows, download, gaps } = await watchLookup(page);
  await page.getByRole("button", { name: "Try an example" }).click();
  await expect(input).toHaveValue("4xx");
  await expect(rows.first()).toContainText("Bad Request");
  await expect(result.getByRole("cell", { name: "429", exact: true })).toBeVisible();
  await input.clear();
  await expect(result.getByRole("cell", { name: "200", exact: true })).toBeVisible();
  await input.pressSequentially("404");
  await expect(rows).toHaveCount(1);
  await expect(rows).toContainText("Not Found");
  expect(await gaps()).toBe(0);

  await input.fill("999");
  await expect(result.getByRole("alert")).toContainText("No status code matches");
  await expect(rows).toHaveCount(0);
  await expect(download).toHaveCount(0);
  await input.fill("404");
  await expect(rows).toContainText("Not Found");
  const [file] = await Promise.all([page.waitForEvent("download"), download.click()]);
  expect(await readFile(await file.path(), "utf8")).toBe(
    "Code\tName\tMeaning\n404\tNot Found\tThe server could not find the requested resource or is unwilling to disclose it.",
  );
});
