import type { Page } from "@playwright/test";
import { expect, expectAccessible, test } from "./fixtures";

const result = (page: Page) => page.getByRole("region", { name: "Result", exact: true });
const row = (page: Page, label: string) => result(page).locator(`dd[data-label="${label}"]`);

test("savings, gold and land calculators give checked answers", async ({ page }) => {
  await page.goto("/fd-calculator");
  await expect(row(page, "Maturity amount")).toHaveText("1,41,477.82");
  await page.goto("/ppf-calculator");
  await expect(row(page, "Total deposited")).toHaveText("22,50,000.00");
  await expect(result(page).locator("tbody tr")).toHaveCount(15);
  await page.goto("/gold-price-calculator");
  await expect(row(page, "Total to pay")).toHaveText("1,13,300.00");
  await page.goto("/land-area-converter");
  await expect(row(page, "Gunta (121 sq yd)")).toHaveText("40");
});

test("text locker locks and unlocks, and refuses a wrong passphrase", async ({ page }) => {
  await page.goto("/text-encryptor");
  await page.getByLabel("Text", { exact: true }).fill("రహస్యం 42");
  await page.getByLabel("Passphrase").fill("correct horse");
  const out = result(page).locator("textarea");
  await expect(out).toHaveValue(/^TK1\./);
  const locked = await out.inputValue();
  await page.getByLabel("Do", { exact: true }).selectOption("unlock");
  await page.getByLabel("Text", { exact: true }).fill(locked);
  await expect(out).toHaveValue("రహస్యం 42");
  await page.getByLabel("Passphrase").fill("wrong horse");
  await expect(result(page).getByRole("alert")).toContainText("Wrong passphrase");
});

test("stopwatch runs, laps and resets", async ({ page }) => {
  await page.goto("/stopwatch");
  await page.getByRole("button", { name: "Start", exact: true }).click();
  await expect(page.getByRole("timer")).not.toHaveText("00:00.00");
  await page.getByRole("button", { name: "Lap", exact: true }).click();
  await page.getByRole("button", { name: "Stop", exact: true }).click();
  await expect(page.locator("tbody tr")).toHaveCount(1);
  const at = await page.getByRole("timer").textContent();
  await page.waitForTimeout(300);
  await expect(page.getByRole("timer")).toHaveText(at!);
  await expectAccessible(page);
  await page.getByRole("button", { name: "Reset", exact: true }).click();
  await expect(page.getByRole("timer")).toHaveText("00:00.00");
});

test("countdown reaches zero, pauses, and counts to a date", async ({ page }) => {
  await page.goto("/countdown-timer");
  await expect(page.getByRole("timer")).toHaveText("05:00");
  await page.getByLabel("Minutes").fill("0");
  await page.getByLabel("Seconds").fill("2");
  await page.getByRole("button", { name: "Start", exact: true }).click();
  await page.getByRole("button", { name: "Pause", exact: true }).click();
  await page.getByRole("button", { name: "Resume", exact: true }).click();
  await expect(page.getByRole("alert")).toHaveText("Time is up");
  await expectAccessible(page);
  await page.getByRole("button", { name: "Date", exact: true }).click();
  await page.getByLabel("Event name").fill("Exam");
  await page.getByLabel("Date and time").fill("2020-01-01T09:00");
  await expect(page.getByText("This date has passed.")).toBeVisible();
  await page.getByLabel("Date and time").fill("2099-01-01T09:00");
  await expect(page.locator("dd")).toHaveCount(4);
  await expectAccessible(page);
});
