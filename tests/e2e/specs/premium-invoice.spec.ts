import { invoicePrintMedia } from "./browser-controls";
import { readFile, writeFile } from "node:fs/promises";
import { PDFDocument } from "@cantoo/pdf-lib";
import { emptyInvoice } from "../../../modules/file-center/src/invoice/engine";
import { pdfText } from "../../../modules/pdf-tools/test/samples";
import { unexpectedTransfer, expect, expectAccessible, test } from "./fixtures";

test("browser print alone produces only the invoice on A4 and Letter, including from a collapsed preview", async ({ page, browserName }) => {
  await page.goto("/invoice-generator");
  await page.getByLabel("Business or your name", { exact: true }).fill("Sample Willow Studio");
  await page.getByLabel("Client name", { exact: true }).fill("Example Cafe");
  await page.getByRole("combobox", { name: "Currency", exact: true }).selectOption("USD");
  const item = page.getByRole("group", { name: "Item 1", exact: true });
  await item.getByLabel("Description", { exact: true }).fill("Sample design service");
  await item.getByLabel("Qty", { exact: true }).fill("3");
  await item.getByLabel("Unit price", { exact: true }).fill("234.56");
  await item.getByLabel(/Tax %/).fill("12.5");

  // No preview or print button click. This exercises the browser's own print command.
  for (const format of ["A4", "Letter"] as const) {
    const pages = browserName === "webkit" ? [await invoicePrintMedia(page, format)] : await pdfText(new Uint8Array(await page.pdf({ format })));
    expect(pages).toHaveLength(1);
    const text = pages.join("").normalize("NFKC").replace(/\s+/g, "");
    for (const value of ["SampleWillowStudio", "ExampleCafe", "Sampledesignservice", "703.68", "87.96", "791.64"]) {
      expect(text).toContain(value);
    }
    expect(text).not.toMatch(/Toolkit|QuickInvoice|InvoiceGenerator|Knownlimitations|Print\/SaveasPDF/i);
  }

  await item.getByLabel("Qty", { exact: true }).fill("-1");
  const invalid = browserName === "webkit" ? [await invoicePrintMedia(page, "A4")] : await pdfText(new Uint8Array(await page.pdf({ format: "A4" })));
  expect(invalid.join("").normalize("NFKC").replace(/\s+/g, "")).toBe("Fixthehighlightedfieldsfirst.");
  await expect(item.getByLabel("Qty", { exact: true })).toHaveValue("-1");
});

test("invoice direct PDF retains independently checked amounts and the print workflow", async ({ page, isMobile, browserName }, info) => {
  const transmissions: string[] = [];
  page.on("request", r => { if (unexpectedTransfer(r)) transmissions.push(r.url()); });
  await page.addInitScript(() => { window.print = () => {}; });
  await page.goto("/invoice-generator");
  await page.getByLabel("Business or your name", { exact: true }).fill("Synthetic Design Studio");
  await page.getByLabel("Client name", { exact: true }).fill("Example Cafe");
  await page.getByRole("combobox", { name: "Currency", exact: true }).selectOption("USD");
  await page.getByRole("searchbox", { name: "Search currencies", exact: true }).fill("Japanese");
  await expect(page.getByRole("combobox", { name: "Currency", exact: true }).locator('option[value="JPY"]')).toHaveCount(1);
  await page.getByRole("searchbox", { name: "Search currencies", exact: true }).clear();
  const item = page.getByRole("group", { name: "Item 1", exact: true });
  await item.getByLabel("Description", { exact: true }).fill("Original illustration");
  await item.getByLabel("Qty", { exact: true }).fill("2");
  await item.getByLabel("Unit price", { exact: true }).fill("50");
  await item.getByLabel(/Tax %/).fill("10");
  await page.getByRole("button", { name: "Advanced Invoice", exact: true }).click();
  await page.getByLabel("Discount", { exact: true }).fill("10");
  await page.getByLabel("Shipping (not taxed)", { exact: true }).fill("5");
  await page.getByLabel("Amount already paid", { exact: true }).fill("4");
  await page.getByRole("button", { name: "Quick Invoice", exact: true }).click();
  await expect(page.getByText("Advanced values are included", { exact: false })).toBeVisible();
  if (isMobile) await page.getByRole("button", { name: "Show preview", exact: true }).click();
  const preview = page.getByRole("region", { name: "Invoice preview", exact: true });
  // 2*50 - 10% + 10% tax on 90 + 5 shipping = 104; minus 4 paid = 100.
  await expect(preview).toContainText("Total$104.00");
  await expect(preview).toContainText("Balance due$100.00");
  const pending = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download PDF", exact: true }).click();
  const download = await pending;
  const directPath = info.outputPath(`invoice-direct-${info.project.name}.pdf`);
  await download.saveAs(directPath);
  const bytes = await readFile(directPath), pdf = await PDFDocument.load(bytes);
  expect(pdf.getPageCount()).toBe(1);
  expect(pdf.getPage(0).getWidth()).toBeCloseTo(595.28, 1);
  expect(pdf.getPage(0).getHeight()).toBeCloseTo(841.89, 1);
  const selectable = (await pdfText(new Uint8Array(bytes))).join("").replace(/\s+/g, "");
  for (const value of ["SyntheticDesignStudio", "ExampleCafe", "Originalillustration", "104.00", "100.00"]) expect(selectable).toContain(value);
  await expect(page.getByRole("region", { name: "Downloaded invoice PDF" })).toContainText("1 A4 page · selectable PDF");
  const picturePending = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download picture PDF", exact: true }).click();
  const picture = new Uint8Array(await readFile((await (await picturePending).path())!));
  expect(await pdfText(picture)).toEqual([""]);
  await expect(page.getByRole("region", { name: "Downloaded invoice PDF" })).toContainText("1 A4 page · picture PDF");
  await expectAccessible(page);
  await page.getByRole("button", { name: "Print / Save as PDF", exact: true }).click();
  const printedText = browserName === "webkit"
    ? await invoicePrintMedia(page, "A4")
    : (await pdfText(new Uint8Array(await page.pdf({ format: "A4", path: info.outputPath(`invoice-print-${info.project.name}.pdf`) })))).join(" ");
  expect(printedText).toContain("Synthetic Design Studio");
  expect(printedText).toContain("104.00"); expect(printedText).toContain("100.00");
  await page.goto("/pdf-viewer");
  await page.getByLabel("Choose a PDF", { exact: true }).setInputFiles({ name: "synthetic-invoice.pdf", mimeType: "application/pdf", buffer: bytes });
  const rendered = page.locator('[data-page="1"] canvas');
  await expect(rendered).toBeVisible();
  const ink = await rendered.evaluate((c: HTMLCanvasElement) => {
    const d = c.getContext("2d")!.getImageData(0, 0, c.width, c.height).data;
    let count = 0; for (let i = 0; i < d.length; i += 4) if (d[i]! < 180 && d[i + 1]! < 180 && d[i + 2]! < 180) count++;
    return count;
  });
  expect(ink).toBeGreaterThan(1000);
  // Capture the decoded PDF pixels; element screenshots include surrounding UI beyond a clipped scroller.
  const png = await rendered.evaluate((c: HTMLCanvasElement) => c.toDataURL("image/png").split(",")[1]!);
  await writeFile(info.outputPath(`invoice-direct-${info.project.name}.png`), Buffer.from(png, "base64"));
  expect(transmissions).toEqual([]);
});

test("invoice local export paginates multilingual fields and refuses invalid amounts", async ({ page }, info) => {
  await page.goto("/invoice-generator");
  const invoice = emptyInvoice(new Date(2026, 11, 11));
  invoice.seller.name = "నమూనా స్టూడియో · नमूना स्टूडियो"; invoice.client.name = "عميل تجريبي";
  invoice.currency = "INR";
  invoice.items = Array.from({ length: 60 }, (_, i) => ({ id: `synthetic-${i}`, description: `Item ${i + 1} — Original illustration with a deliberately long description that wraps onto another line.`, quantity: "1", unitPrice: "10", taxRate: "0" }));
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Open invoice file", exact: true }).click();
  await (await chooser).setFiles({ name: "synthetic.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(invoice)) });
  const pending = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download PDF", exact: true }).click();
  const download = await pending;
  await download.saveAs(info.outputPath(`invoice-multilingual-${info.project.name}.pdf`));
  const bytes = await readFile((await download.path())!);
  const pages = (await PDFDocument.load(bytes)).getPageCount();
  expect(pages).toBeGreaterThan(2);
  const extracted = await pdfText(new Uint8Array(bytes));
  expect(extracted).toHaveLength(pages);
  expect(extracted.every(text => text.trim().length > 0)).toBe(true);
  const content = extracted.join("").normalize("NFC").replace(/[\s\u200e\u200f]/g, "");
  for (const part of ["నమూనా", "नमूना", "Item1—Original", "Item60—Original"]) expect(content).toContain(part);
  await page.getByRole("group", { name: "Item 1", exact: true }).getByLabel("Qty", { exact: true }).fill("-1");
  await page.getByRole("button", { name: "Download PDF", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Fix the highlighted fields first." })).toBeVisible();
  await page.goto("/pdf-viewer");
  await page.getByLabel("Choose a PDF", { exact: true }).setInputFiles({ name: "synthetic-multilingual-invoice.pdf", mimeType: "application/pdf", buffer: bytes });
  for (const index of [1, pages]) {
    const jump = page.getByRole("spinbutton", { name: "Go to page", exact: true });
    await jump.fill(String(index)); await jump.press("Enter");
    const rendered = page.locator(`[data-page="${index}"] canvas`);
    await expect(rendered).toBeVisible();
    const png = await rendered.evaluate((c: HTMLCanvasElement) => c.toDataURL("image/png").split(",")[1]!);
    await writeFile(info.outputPath(`invoice-multilingual-${info.project.name}-page-${index}.png`), Buffer.from(png, "base64"));
  }
});
