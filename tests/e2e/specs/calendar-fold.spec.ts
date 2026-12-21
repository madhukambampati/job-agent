import { readFile } from "node:fs/promises";
import type { Page } from "@playwright/test";
import { expect, expectAccessible, test } from "./fixtures";

test.use({ timezoneId: "America/Toronto" });

const create = (page: Page) => page.getByRole("button", { name: "Create calendar file" });
const download = (page: Page) => page.getByRole("button", { name: "Download event.ics", exact: true });

async function exportEvent(page: Page) {
  await create(page).click();
  const [file] = await Promise.all([page.waitForEvent("download"), download(page).click()]);
  expect(file.suggestedFilename()).toBe("event.ics");
  return readFile((await file.path())!, "utf8");
}

test.beforeEach(async ({ page }) => {
  await page.goto("/calendar-event-generator");
  await page.getByLabel("Event title").fill("Night shift");
  await page.getByLabel("Start date").fill("2027-11-07");
  await page.getByLabel("Start time").fill("01:30");
  await page.getByLabel("End time").fill("02:30");
});

test("a repeated start time requires a choice, and each choice downloads the correct UTC instant", async ({ page }) => {
  const start = page.getByRole("combobox", { name: "Start occurrence" });
  await expect(start).toHaveValue("");
  await create(page).click();
  await expect(page.getByText(/Choose the first or second occurrence of the start/)).toBeVisible();
  await expect(download(page)).toHaveCount(0);
  await start.selectOption({ label: "First (UTC-04:00)" });
  expect(await exportEvent(page)).toContain("DTSTART:20271107T053000Z\r\nDTEND:20271107T073000Z");
  await start.selectOption({ label: "Second (UTC-05:00)" });
  await expect(download(page)).toHaveCount(0);
  expect(await exportEvent(page)).toContain("DTSTART:20271107T063000Z\r\nDTEND:20271107T073000Z");
  await expectAccessible(page);
  await page.getByLabel("Start time").fill("01:31");
  await expect(start).toHaveValue("");
  await expect(download(page)).toHaveCount(0);
});

test("a repeated end time is independent of the start and can cross the rollback", async ({ page }) => {
  const start = page.getByRole("combobox", { name: "Start occurrence" });
  const end = page.getByRole("combobox", { name: "End occurrence" });
  await start.selectOption({ label: "First (UTC-04:00)" });
  await page.getByLabel("End time").fill("01:15");
  await create(page).click();
  await expect(page.getByText(/Choose the first or second occurrence of the end/)).toBeVisible();
  await end.selectOption({ label: "First (UTC-04:00)" });
  await create(page).click();
  await expect(page.getByText("The end must be after the start.")).toBeVisible();
  await expect(download(page)).toHaveCount(0);
  await end.selectOption({ label: "Second (UTC-05:00)" });
  expect(await exportEvent(page)).toContain("DTSTART:20271107T053000Z\r\nDTEND:20271107T061500Z");
  await page.getByLabel("Start date").fill("2027-11-08");
  await expect(start).toHaveCount(0);
  await expect(end).toHaveCount(0);
  await expect(download(page)).toHaveCount(0);
  await page.getByLabel("Start date").fill("2027-11-07");
  await expect(start).toHaveValue("");
  await expect(end).toHaveValue("");
});

test("UTC and all-day disregard earlier choices while spring gaps remain blocked", async ({ page }) => {
  const zone = page.getByRole("combobox", { name: "Time zone", exact: true });
  const start = page.getByRole("combobox", { name: "Start occurrence" });
  await start.selectOption({ label: "Second (UTC-05:00)" });
  await zone.selectOption("utc");
  await expect(start).toHaveCount(0);
  expect(await exportEvent(page)).toContain("DTSTART:20271107T013000Z\r\nDTEND:20271107T023000Z");
  await zone.selectOption("local");
  await expect(start).toHaveValue("");
  await start.selectOption({ label: "First (UTC-04:00)" });
  await page.getByLabel("All day").check();
  await expect(start).toHaveCount(0);
  expect(await exportEvent(page)).toContain("DTSTART;VALUE=DATE:20271107\r\nDTEND;VALUE=DATE:20271108");
  await page.getByLabel("All day").uncheck();
  await expect(start).toHaveValue("");
  await page.getByLabel("Start date").fill("2027-03-14");
  await page.getByLabel("Start time").fill("02:30");
  await page.getByLabel("End time").fill("03:30");
  await create(page).click();
  await expect(page.getByText(/daylight saving change/)).toBeVisible();
  await expect(download(page)).toHaveCount(0);
  await page.getByLabel("Start time").fill("01:30");
  expect(await exportEvent(page)).toContain("DTSTART:20270314T063000Z\r\nDTEND:20270314T073000Z");
});
