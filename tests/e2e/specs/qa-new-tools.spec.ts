import { readFile } from "node:fs/promises";
import type { Page } from "@playwright/test";
import { samplePdf } from "../../../modules/pdf-tools/test/samples";
import { listZip } from "../../../modules/image-tools/src/engine/zipinfo";
import { expect, expectAccessible, test } from "./fixtures";

const text = (name: string, value: string) => ({ name, mimeType: "text/plain", buffer: Buffer.from(value) });
async function download(page: Page, file: string) {
  const [item] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download " + file, exact: true }).click()]);
  expect(item.suggestedFilename()).toBe(file);
  return readFile((await item.path())!);
}

test("renaming creates the previewed ZIP and clears stale downloads", async ({ page }) => {
  await page.goto("/batch-file-renamer");
  await page.getByLabel("Choose files", { exact: true }).setInputFiles([text("a.txt","hello A"),text("b.txt","hello B")]);
  await page.getByLabel("New base name").fill("Review");
  await expect(page.getByText("Review (2).txt", { exact: true })).toBeVisible();
  await page.getByLabel("Add sequential numbers").check();
  await page.getByRole("button", { name: "Create ZIP" }).click();
  const zip = await download(page, "renamed-files.zip");
  expect(listZip(zip)?.entries.map(e => e.name)).toEqual(["Review-001.txt", "Review-002.txt"]);
  expect(zip.includes(Buffer.from("hello A")) && zip.includes(Buffer.from("hello B"))).toBe(true);
  await page.getByLabel("Prefix", { exact: true }).fill("New-");
  await expect(page.getByRole("button", { name: "Download renamed-files.zip" })).toHaveCount(0);
  await expectAccessible(page);
});

test("file inspector groups same contents and excludes same-size different contents", async ({ page }) => {
  await page.goto("/file-inspector");
  const choose = page.getByLabel("Choose files", { exact: true });
  await choose.setInputFiles([text("alpha.txt","abc"),text("bravo.txt","xyz")]);
  await expect(page.getByText(/No duplicates found/)).toBeVisible();
  await choose.setInputFiles(text("copy.txt","abc"));
  const group = page.locator("section").filter({ has: page.getByRole("heading", { name: "Duplicate files" }) }).last();
  await expect(group).toContainText("1 matching group");
  await expect(group).toContainText("copy.txt");
  await expect(group).toContainText("alpha.txt");
  await expect(group).not.toContainText("bravo.txt");
  await page.getByRole("button", { name: "Clear all", exact: true }).click();
  await expect(group).toHaveCount(0);
});

test("calendar event validates times and exports timed and all-day files", async ({ page }) => {
  await page.goto("/calendar-event-generator");
  await page.getByLabel("Event title").fill("Demo, meeting");
  await page.getByLabel("Start date").fill("2027-01-31");
  await page.getByRole("combobox", {name:"Time zone", exact:true}).selectOption("utc");
  const create = page.getByRole("button", { name: "Create calendar file" });
  await page.getByLabel("End time").fill("08:00");
  await create.click();
  await expect(page.getByText("The end must be after the start.")).toBeVisible();
  await page.getByLabel("End time").fill("11:00");
  await create.click();
  const ics = (await download(page, "event.ics")).toString();
  expect(ics).toContain("DTSTART:20270131T090000Z\r\nDTEND:20270131T110000Z");
  expect(ics).toContain("SUMMARY:Demo\\, meeting");
  await page.getByLabel("All day").check();
  await create.click();
  expect((await download(page, "event.ics")).toString()).toContain("DTEND;VALUE=DATE:20270201");
  await expectAccessible(page);
});

test("PDF comparison finds changed and added pages, highlights changes, resets after removal", async ({ page }) => {
  test.setTimeout(60000);
  const pdf = async (name: string, n: number) => ({name, mimeType: "application/pdf", buffer: Buffer.from(await samplePdf(n,{text: i => i === 1 ? name : "unchanged"}))});
  await page.goto("/compare-pdf");
  await page.getByLabel("Choose PDFs", { exact: true }).setInputFiles([await pdf("before.pdf",2),await pdf("after.pdf",3)]);
  await page.getByRole("button", {name:"Compare PDFs", exact:true}).click();
  const result = page.getByRole("region", { name: "Comparison results" });
  await expect(result).toContainText("2 of 3 pages differ");
  await expect(result).toContainText("Page 2 · Changed");
  const left = result.locator("canvas").first();
  const marked = await left.screenshot();
  await page.getByLabel("Highlight changes").uncheck();
  await expect.poll(async () => (await left.screenshot()).equals(marked)).toBe(false);
  await result.getByRole("button", {name:"Next difference"}).click();
  await expect(result).toContainText("Page 3 · Added");
  await expect(result.getByText("No corresponding page")).toBeVisible();
  await expectAccessible(page);
  await page.getByRole("button", {name:"Remove before.pdf"}).click();
  await expect(result).toHaveCount(0);
});
