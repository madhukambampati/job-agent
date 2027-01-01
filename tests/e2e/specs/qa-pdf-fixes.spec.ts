import { readFile } from "node:fs/promises";
import { PDFDocument, StandardFonts } from "@cantoo/pdf-lib";
import type { Page } from "@playwright/test";
import { firstPageTextRows, pdfRegionPixels, pdfText, samplePdf } from "../../../modules/pdf-tools/test/samples";
import { expect, test } from "./fixtures";

test.setTimeout(90_000);

async function open(page: Page, path: string, pdf: Uint8Array) {
  await page.goto(path);
  await page.getByLabel("Choose a PDF", { exact: true }).setInputFiles({
    name: "sample.pdf", mimeType: "application/pdf", buffer: Buffer.from(pdf),
  });
}

async function download(page: Page, label: string) {
  const button = page.getByRole("button", { name: label, exact: true });
  await expect(button).toBeVisible({ timeout: 30_000 });
  const [dl] = await Promise.all([page.waitForEvent("download"), button.click()]);
  return new Uint8Array(await readFile(await dl.path()));
}

test("decimal PDF word count and single-sheet and single-page labels", async ({ page }) => {
  const bytes = await samplePdf(1, { text: () => "Invoice total is $276.10 due today." });
  await open(page, "/pdf-word-counter", bytes);
  await page.getByRole("button", { name: "Count words" }).click();
  await expect(page.getByTestId("word-count")).toHaveText("6");
  await open(page, "/pdf-booklet", bytes);
  await page.getByRole("button", { name: "Make booklet" }).click();
  await expect(page.getByText(/1 sheet of paper/)).toBeVisible();
  await open(page, "/pdf-page-numbers", bytes);
  await page.getByRole("button", { name: "Add page numbers" }).click();
  await expect(page.getByText("1 page numbered")).toBeVisible();
  const numbered = await download(page, "Download sample-numbered.pdf");
  await open(page, "/pdf-header-footer", numbered);
  await expect(page.getByText(/Check the result for overlap/)).toBeVisible();
  for (const margin of [44, 54]) {
    const inset = page.getByLabel("Footer distance from bottom edge");
    if (margin === 44) await expect(inset).toHaveValue("44");
    else await inset.selectOption("54");
    await page.getByRole("button", { name: "Add header and footer" }).click();
    const rows = await firstPageTextRows(await download(page, "Download sample-header-footer.pdf"));
    expect(rows.find(r => r.text === "Page 1")?.y).toBeCloseTo(24);
    expect(rows.find(r => r.text === "Page 1 of 1")?.y).toBeCloseTo(margin);
  }
});

test("PDF passphrases are masked outside login forms and Enter respects validation", async ({ page }) => {
  await open(page, "/protect-pdf", await samplePdf(1));
  await expect(page.getByText(/· 1 page/).first()).toBeVisible({ timeout: 20_000 });
  const pw = page.getByLabel("Password", { exact: true });
  await expect(pw).toHaveAttribute("type", "password");
  await expect(page.locator('form input[type="password"]')).toHaveCount(0);
  await pw.fill("test-passphrase-123");
  const confirm = page.getByLabel("Type it again");
  await confirm.fill("invalid");
  await confirm.press("Enter");
  await expect(page.getByText("The passwords don't match.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Protect PDF" })).toBeDisabled();
  await confirm.fill("test-passphrase-123");
  await expect(page.getByRole("button", { name: "Protect PDF" })).toBeEnabled();
  await confirm.press("Enter");
  const encrypted = await download(page, "Download sample-protected.pdf");
  await open(page, "/unlock-pdf", encrypted);
  const key = page.getByLabel("Password for sample.pdf");
  await expect(key).toHaveAttribute("type", "password");
  await expect(page.locator('form input[type="password"]')).toHaveCount(0);
  await key.fill("test-passphrase-123");
  await key.press("Enter");
  await expect(page.getByRole("button", { name: "Remove password" })).toBeDisabled();
  await page.getByLabel("I own this document or am allowed to remove its protection.").check();
  await page.getByRole("button", { name: "Remove password" }).click();
  expect(await pdfText(await download(page, "Download sample-unlocked.pdf"))).toEqual(["PAGE-1"]);
});

test("redaction explains picture invoices and confirms black pixels after manual marking", async ({ page }) => {
  await page.goto("/invoice-generator");
  await page.getByLabel("Business or your name", { exact: true }).fill("Sample Studio");
  await page.getByLabel("Client name", { exact: true }).fill("Example Client");
  const item = page.getByRole("group", { name: "Item 1", exact: true });
  await item.getByLabel("Description", { exact: true }).fill("Sample work");
  await item.getByLabel("Qty", { exact: true }).fill("1");
  await item.getByLabel("Unit price", { exact: true }).fill("276.10");
  const searchable = await download(page, "Download PDF");
  const bytes = await download(page, "Download picture PDF");
  expect((await pdfText(searchable)).join(" ")).toContain("Example Client");
  await open(page, "/redact-pdf", searchable);
  await page.getByLabel("Word or phrase").fill("Example Client");
  await page.getByRole("button", { name: "Find and mark" }).click();
  await expect(page.getByText("Marked 1 match on page 1.")).toBeVisible();
  await page.getByRole("button", { name: "Redact and save" }).click();
  expect(await pdfText(await download(page, "Download redacted.pdf"))).toEqual([""]);

  // The picture-only export still needs the no-text warning and manual marking.
  expect(await pdfText(bytes)).toEqual([""]);
  await open(page, "/redact-pdf", bytes);
  await page.getByLabel("Word or phrase").fill("Example Client");
  await page.getByRole("button", { name: "Find and mark" }).click();
  await expect(page.getByText(/This PDF has no searchable text/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Redact and save" })).toBeDisabled();
  const preview = page.getByTestId("redact-page");
  await preview.scrollIntoViewIfNeeded();
  const rect = (await preview.boundingBox())!;
  const y = Math.min(page.viewportSize()!.height - 40, rect.y + rect.height / 2);
  await page.mouse.move(rect.x + rect.width * 0.2, y - 30);
  await page.mouse.down();
  await page.mouse.move(rect.x + rect.width * 0.8, y + 30, { steps: 6 });
  await page.mouse.up();
  await page.getByRole("button", { name: "Redact and save" }).click();
  const saved = await download(page, "Download redacted.pdf");
  expect(await pdfText(saved)).toEqual([""]);
  const [pixels] = await pdfRegionPixels(saved, [{ x: 250, y: (y - rect.y) * 841.89 / rect.height - 4, width: 70, height: 8 }]);
  expect(pixels.every((n, i) => i % 4 === 3 ? n === 255 : n < 16)).toBe(true);
});

test("redaction marks both parts of a phrase across adjacent font runs", async ({ page }) => {
  const doc = await PDFDocument.create();
  const sheet = doc.addPage([300, 400]);
  sheet.drawText("Example", { x: 30, y: 300, size: 14, font: await doc.embedFont(StandardFonts.Helvetica) });
  sheet.drawText("Client", { x: 90, y: 300, size: 14, font: await doc.embedFont(StandardFonts.HelveticaBold) });
  await open(page, "/redact-pdf", await doc.save());
  await page.getByLabel("Word or phrase").fill("Example Client");
  await page.getByRole("button", { name: "Find and mark" }).click();
  await expect(page.getByRole("list", { name: "Marked areas on page 1" }).getByRole("listitem")).toHaveCount(2);
  await page.getByRole("button", { name: "Redact and save" }).click();
  const saved = await download(page, "Download redacted.pdf");
  expect(await pdfText(saved)).toEqual([""]);
  const pixels = await pdfRegionPixels(saved, [{ x: 31, y: 90, width: 51, height: 10 }, { x: 91, y: 90, width: 36, height: 10 }]);
  for (const region of pixels) expect(region.every((n, i) => i % 4 === 3 ? n === 255 : n < 16)).toBe(true);
});
