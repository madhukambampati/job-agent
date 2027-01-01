import { invoicePrintMedia } from "./browser-controls";
import { readFile, writeFile } from "node:fs/promises";
import { PDFDocument } from "@cantoo/pdf-lib";
import { pdfText } from "../../../modules/pdf-tools/test/samples";
import te from "../../../apps/web/src/i18n/content/te.json" with { type: "json" };
import hi from "../../../apps/web/src/i18n/content/hi.json" with { type: "json" };
import es from "../../../apps/web/src/i18n/content/es.json" with { type: "json" };
import ar from "../../../apps/web/src/i18n/content/ar.json" with { type: "json" };
import { unexpectedTransfer, expect, expectAccessible, test } from "./fixtures";

const inputs = { en: ["2", "50.00"], te: ["౨", "౫౦.౦౦"], hi: ["२", "५०.००"], es: ["2", "50,00"], ar: ["٢", "٥٠٫٠٠"] };
function amount(value: string, locale: string) {
  let s = [...value].map(c => c >= "٠" && c <= "٩" ? String(c.charCodeAt(0) - 0x660) : c).join("").replace(/[^\d.,٫٬-]/g, "");
  s = locale === "es" ? s.replace(/\./g, "").replace(",", ".") : s.replace(/[,٬]/g, "").replace("٫", ".");
  return Number(s);
}

for (const [locale, input] of Object.entries(inputs)) test(`invoice ${locale}: localized controls, native decimals, printed labels and saved PDF pixels`, async ({ page, isMobile, browserName }, info) => {
  test.setTimeout(60_000);
  const text = (key: string) => ({ te, hi, es, ar } as Record<string, Record<string, string>>)[locale]?.[key] ?? key;
  const uploads: string[] = [];
  page.on("request", r => { if (unexpectedTransfer(r)) uploads.push(r.url()); });
  await page.addInitScript(l => { localStorage.setItem("ui.locale", l); window.print = () => {}; }, locale);
  await page.goto("/invoice-generator");
  await expect(page.getByText(text("Download PDF includes selectable text. Picture PDF keeps only the images. Printed PDFs may copy some scripts incorrectly. For exact Unicode text, use HTML. All exports stay on this device."), { exact: true })).toBeVisible();
  await page.getByLabel(text("Business or your name"), { exact: true }).fill("Invoice");
  await page.getByLabel(text("Client name"), { exact: true }).fill("Synthetic Client — నమూనా");
  await page.getByRole("combobox", { name: text("Currency"), exact: true }).selectOption("USD");
  const item = page.getByRole("group", { name: text("Item {item}").replace("{item}", "1"), exact: true });
  await item.getByLabel(text("Description"), { exact: true }).fill('User-written Tax Invoice <img src="https://example.invalid/private.png">');
  await item.getByLabel(text("Qty"), { exact: true }).fill(input[0]!);
  await item.getByLabel(text("Unit price"), { exact: true }).fill(input[1]!);
  await item.getByLabel(`${text("Tax")} %`, { exact: true }).fill("10");
  await page.getByRole("button", { name: text("Advanced Invoice"), exact: true }).click();
  await page.getByLabel(text("Discount"), { exact: true }).fill("10");
  await page.getByLabel(text("Shipping (not taxed)"), { exact: true }).fill("5");
  await page.getByLabel(text("Amount already paid"), { exact: true }).fill("4");
  if (isMobile) await page.getByRole("button", { name: text("Show preview"), exact: true }).click();
  const preview = page.getByRole("region", { name: text("Invoice preview"), exact: true });
  expect(amount(await preview.getByText(text("Total"), { exact: true }).locator("xpath=following-sibling::dd[1]").innerText(), locale)).toBe(104);
  expect(amount(await preview.getByText(text("Balance due"), { exact: true }).locator("xpath=following-sibling::dd[1]").innerText(), locale)).toBe(100);
  await expect(preview).toContainText("User-written Tax Invoice");
  const jsonPending = page.waitForEvent("download"); await page.getByRole("button", { name: text("Save invoice file"), exact: true }).click();
  const json = JSON.parse(await readFile((await (await jsonPending).path())!, "utf8"));
  expect(json.items[0].quantity).toBe("2"); expect(json.items[0].unitPrice).toBe("50.00"); expect(json.seller.name).toBe("Invoice");
  const htmlPending = page.waitForEvent("download"); await page.getByRole("button", { name: text("Download HTML (selectable text)"), exact: true }).click();
  const htmlFile = await htmlPending, htmlPath = info.outputPath(`invoice-localized-${locale}-${info.project.name}.html`);
  await htmlFile.saveAs(htmlPath); const html = await readFile(htmlPath, "utf8");
  expect(html).not.toContain("<script"); expect(html).not.toContain('<img src="https://');
  const exported = await page.context().newPage(), resourceRequests: string[] = [];
  exported.on("request", r => { if (!r.url().startsWith("data:")) resourceRequests.push(r.url()); });
  await exported.goto(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);
  await expect(exported.getByText(text("Balance due"), { exact: true })).toBeVisible();
  await expect(exported.getByText('User-written Tax Invoice <img src="https://example.invalid/private.png">', { exact: true })).toBeVisible();
  await expect(exported.locator("script,img")).toHaveCount(0);
  await expectAccessible(exported); expect(resourceRequests).toEqual([]);
  expect(await exported.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  const lines = exported.getByRole("region", { name: text("Items"), exact: true });
  await expect(lines).toHaveAttribute("tabindex", "0");
  const moneyLines = await lines.locator("tbody td").last().evaluate(cell => {
    const range = document.createRange(); range.selectNodeContents(cell);
    const rects = [...range.getClientRects()];
    return { tops: rects.map(r => r.top), lineHeight: parseFloat(getComputedStyle(cell).fontSize) };
  });
  expect(Math.max(...moneyLines.tops) - Math.min(...moneyLines.tops)).toBeLessThan(moneyLines.lineHeight);
  if (isMobile) expect(await lines.evaluate(el => el.scrollWidth > el.clientWidth)).toBe(true);
  await exported.screenshot({ path: info.outputPath(`invoice-html-${locale}-${info.project.name}.png`), fullPage: true });
  await exported.close();
  const pending = page.waitForEvent("download"); await page.getByRole("button", { name: text("Download PDF"), exact: true }).click();
  const saved = await pending, path = info.outputPath(`invoice-localized-${locale}-${info.project.name}.pdf`);
  await saved.saveAs(path); const bytes = await readFile(path), pdf = await PDFDocument.load(bytes);
  expect(pdf.getPageCount()).toBe(1); expect(pdf.getTitle()).toContain(text("Invoice"));
  const direct = (await pdfText(new Uint8Array(bytes))).join("").normalize("NFC").replace(/[\s\u061c\u200e\u200f]/g, "");
  for (const phrase of ["SyntheticClient", "నమూనా", "User-writtenTaxInvoice"]) expect(direct).toContain(phrase);
  await expectAccessible(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.getByRole("button", { name: text("Print / Save as PDF"), exact: true }).click();
  const printedText = browserName === "webkit"
    ? await invoicePrintMedia(page, "A4")
    : (await pdfText(new Uint8Array(await page.pdf({ format: "A4", path: info.outputPath(`invoice-localized-print-${locale}-${info.project.name}.pdf`) })))).join(" ");
  await writeFile(info.outputPath(`invoice-localized-print-${locale}-${info.project.name}.txt`), printedText);
  expect(printedText).toContain("User-written Tax Invoice"); expect(printedText).toContain("Invoice");
  if (locale === "en" || locale === "es") expect(printedText.normalize("NFC").replace(/[\s\u061c\u200e\u200f]/g, "")).toContain(text("Balance due").normalize("NFC").replace(/\s/g, ""));
  // Telugu/Hindi/Arabic copy failures are preserved as known browser output limitations in the report.
  // Their full Unicode labels are independently verified in the standalone HTML above.
  if (browserName === "chromium" && ["te", "hi", "ar"].includes(locale)) info.annotations.push({ type: "known-output-limitation", description: "Chromium PDF print can corrupt copied complex-script text; explicit warning and UTF-8 HTML alternative are verified." });
  await page.screenshot({ path: info.outputPath(`invoice-form-${locale}-${info.project.name}.png`), fullPage: true });
  await page.goto("/pdf-viewer");
  await page.getByLabel("Choose a PDF", { exact: true }).setInputFiles({ name: "synthetic-invoice.pdf", mimeType: "application/pdf", buffer: bytes });
  const canvas = page.locator('[data-page="1"] canvas'); await expect(canvas).toBeVisible();
  const png = await canvas.evaluate((c: HTMLCanvasElement) => c.toDataURL("image/png").split(",")[1]!);
  await writeFile(info.outputPath(`invoice-pdf-${locale}-${info.project.name}.png`), Buffer.from(png, "base64"));
  const ink = await canvas.evaluate((c: HTMLCanvasElement) => {
    const rgba = c.getContext("2d")!.getImageData(0, 0, c.width, c.height).data;
    let count = 0; for (let i = 0; i < rgba.length; i += 4) if (rgba[i]! < 180 && rgba[i + 1]! < 180 && rgba[i + 2]! < 180) count++; return count;
  });
  expect(ink).toBeGreaterThan(1000); expect(uploads).toEqual([]);
});

test("invoice language changes preserve canonical and legacy amounts; invalid groups block export", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("ui.locale", "es"));
  await page.goto("/invoice-generator");
  await page.getByLabel(es["Unit price"], { exact: true }).fill("1.234,56");
  await page.getByRole("combobox", { name: "Idioma", exact: true }).selectOption("en");
  await expect(page.getByLabel("Unit price", { exact: true })).toHaveValue("1,234.56");
  const pending = page.waitForEvent("download"); await page.getByRole("button", { name: "Save invoice file", exact: true }).click();
  const stored = JSON.parse(await readFile((await (await pending).path())!, "utf8"));
  expect(stored.items[0].unitPrice).toBe("1234.56");
  stored.items[0].unitPrice = "1,234.56";
  const choose = page.waitForEvent("filechooser"); await page.getByRole("button", { name: "Open invoice file", exact: true }).click();
  await (await choose).setFiles({ name: "legacy-invoice.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(stored)) });
  await page.getByRole("combobox", { name: "Language", exact: true }).selectOption("es");
  await expect(page.getByLabel(es["Unit price"], { exact: true })).toHaveValue("1234,56");
  const legacy = page.waitForEvent("download"); await page.getByRole("button", { name: es["Save invoice file"], exact: true }).click();
  expect(JSON.parse(await readFile((await (await legacy).path())!, "utf8")).items[0].unitPrice).toBe("1,234.56");
  await page.getByRole("combobox", { name: "Idioma", exact: true }).selectOption("en");
  await page.getByLabel("Unit price", { exact: true }).fill("1.23,456");
  await expect(page.getByLabel("Unit price", { exact: true })).toHaveAttribute("aria-invalid", "true");
  let downloads = 0; page.on("download", () => downloads++);
  await page.getByRole("button", { name: "Download PDF", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("Fix the highlighted fields first."); expect(downloads).toBe(0);
});
