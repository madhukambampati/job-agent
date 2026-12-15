import { readFile } from "node:fs/promises";
import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";

async function setFields(page: Page, fields: Record<string, string>) {
  for (const [label, value] of Object.entries(fields)) await page.getByLabel(label, { exact: true }).fill(value);
}

async function checkOutput(page: Page, rows: [string, string][]) {
  const result = page.getByRole("region", { name: "Result", exact: true });
  await expect(result.locator("dt")).toHaveText(rows.map(([label]) => label));
  await expect(result.locator("dd")).toHaveText(rows.map(([, value]) => value));
  const pending = page.waitForEvent("download");
  await result.getByRole("button", { name: "Download result" }).click();
  const file = await pending;
  expect(await readFile(await file.path(), "utf8")).toBe(rows.map(row => row.join(": ")).join("\n"));
}

test("the tip split assigns leftover cents in both the screen and download", async ({ page }) => {
  await page.goto("/tip-calculator");
  await setFields(page, { Bill: "100", "Tip %": "0", People: "3" });
  await checkOutput(page, [["Tip", "0.00"], ["Total", "100.00"], ["Person 1 pays", "33.34"], ["People 2–3 (each)", "33.33"]]);
  await setFields(page, { Bill: "37.50", "Tip %": "15" });
  await checkOutput(page, [["Tip", "5.63"], ["Total", "43.13"], ["People 1–2 (each)", "14.38"], ["Person 3 pays", "14.37"]]);
  await setFields(page, { Bill: "35.50" });
  await checkOutput(page, [["Tip", "5.33"], ["Total", "40.83"], ["Each person pays", "13.61"]]);
});

test("the fuel split stays readable at 320 px under the Arabic shell", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 844 });
  await page.goto("/fuel-cost-calculator");
  await page.getByRole("combobox", { name: "Language", exact: true }).selectOption("ar");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await setFields(page, { "Distance (km)": "100", "Fuel economy": "10", "Fuel price per litre": "10", "People sharing": "3" });
  await checkOutput(page, [["Fuel needed", "10.00 litres"], ["Trip cost", "100.00"], ["Person 1 pays", "33.34"], ["People 2–3 (each)", "33.33"]]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});

test("GST shows both unequal shares and preserves them in downloaded results", async ({ page }) => {
  await page.goto("/gst-calculator");
  await setFields(page, { Amount: "35.50", "Tax rate %": "15" });
  const expected: [string, string][] = [
    ["Before tax", "35.50"], ["Tax", "5.33"], ["Tax split (CGST + SGST in India)", "2.67 + 2.66"], ["After tax", "40.83"],
  ];
  await checkOutput(page, expected);
  await page.getByLabel("The amount", { exact: true }).selectOption("remove");
  await setFields(page, { Amount: "40.83" });
  await checkOutput(page, expected);
});
