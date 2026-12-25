import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { PDFDocument } from "@cantoo/pdf-lib";
import { zipSync, strToU8, unzipSync } from "fflate";

const save = async (page: Page, name: string) => { const [d] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: `Download ${name}` }).click()]); return readFileSync(await d.path()); };
const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");

for (const [id, file, pages] of [["rent-receipt-generator", "rent-receipts", 1], ["biodata-maker", "biodata", 1], ["exam-seating-plan", "seating-plan", 3], ["medicine-schedule", "medicine-schedule", 1], ["rental-agreement-generator", "rental-agreement-draft", 1], ["letter-writer", "leave-letter", 1]] as const) test(`${id} makes its PDF`, async ({ page }) => {
  await page.goto(`/${id}`);
  await page.getByRole("button", { name: /^(Make PDF|Write the draft)$/ }).click();
  await expect(page.getByText(/^Fill in:/)).toBeVisible();
  await page.getByRole("button", { name: "Fill with an example" }).click();
  const draft = page.getByRole("button", { name: "Write the draft" });
  if (await draft.count()) { await draft.click(); await expect(page.getByLabel("Read it and change anything you need")).toHaveValue(/Asha Reddy/); }
  await page.getByRole("button", { name: "Make PDF" }).click();
  const doc = await PDFDocument.load(await save(page, `${file}.pdf`));
  if (pages > 1) expect(doc.getPageCount()).toBe(pages); else expect(doc.getPageCount()).toBeLessThanOrEqual(2);
});

test("chat to PDF reads an exported ZIP and can hide numbers", async ({ page }) => {
  await page.goto("/chat-to-pdf");
  const chat = "25/12/2026, 21:42 - Asha: Hello\n25/12/2026, 21:45 - +91 98765 43210: Fine\n26/12/2026, 08:00 - Asha: IMG-1.png (file attached)\n";
  await page.locator("input[type=file]").setInputFiles({ name: "chat.zip", mimeType: "application/zip", buffer: Buffer.from(zipSync({ "_chat.txt": strToU8(chat), "IMG-1.png": png })) });
  await expect(page.getByText("3 messages, 2 people, 1 photos")).toBeVisible();
  await page.getByLabel("Which one is you?").selectOption("Asha");
  await page.getByLabel("Hide phone numbers").check();
  await page.getByRole("button", { name: "Make PDF" }).click();
  expect((await PDFDocument.load(await save(page, "chat.pdf"))).getPageCount()).toBe(1);
  await page.locator("input[type=file]").first().setInputFiles({ name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("just some notes") });
  await expect(page.getByText(/No messages were found/)).toBeVisible();
});

test("invitation saves a picture and a 5 × 7 page", async ({ page }) => {
  await page.goto("/invitation-maker");
  await page.getByLabel("Language on the card").selectOption("te");
  await expect(page.getByLabel("Event title")).toHaveValue("వివాహ మహోత్సవం");
  await page.getByRole("button", { name: "Make invitation" }).click();
  const image = await save(page, "invitation.png");
  expect([image.readUInt32BE(16), image.readUInt32BE(20)]).toEqual([1500, 2100]);
  const p = (await PDFDocument.load(await save(page, "invitation.pdf"))).getPage(0).getSize();
  expect(Math.round(p.width)).toBe(360); expect(Math.round(p.height)).toBe(504);
});

test("certificates: one page a person, and a wrong column is reported", async ({ page }) => {
  await page.goto("/certificate-maker");
  await page.getByLabel("Or open an Excel or CSV file").setInputFiles({ name: "a.csv", mimeType: "text/csv", buffer: Buffer.from('Name,Event,Place\n"Rao, Asha",Quiz,First\nRavi,Quiz,Second\nMina,Quiz,Third\n') });
  await page.getByRole("button", { name: "Make 3" }).click();
  expect((await PDFDocument.load(await save(page, "certificates.pdf"))).getPageCount()).toBe(3);
  await page.getByLabel("Save as").selectOption("png");
  await page.getByRole("button", { name: "Make 3" }).click();
  expect(Object.keys(unzipSync(await save(page, "certificates.zip"))).sort()).toEqual(["Mina.png", "Rao Asha.png", "Ravi.png"]);
  await page.getByLabel("Words below the name").fill("for {Prize}");
  await expect(page.getByText("No column is called: Prize")).toBeVisible();
});

test("ID cards match photos and share an A4 sheet", async ({ page }) => {
  await page.goto("/id-card-maker");
  await page.getByLabel("Photos").setInputFiles({ name: "101.png", mimeType: "image/png", buffer: png });
  await page.getByRole("button", { name: "Make 2" }).click();
  await expect(page.getByText("2 people · 1 without a photo")).toBeVisible();
  const doc = await PDFDocument.load(await save(page, "id-cards.pdf"));
  expect(doc.getPageCount()).toBe(1); expect(Math.round(doc.getPage(0).getWidth())).toBe(595);
});
