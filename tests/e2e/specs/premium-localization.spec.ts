import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { samplePdf, pdfText } from "../../../modules/pdf-tools/test/samples";
import { openPdf } from "../../../modules/pdf-tools/src/engine";
import { readImageInfo } from "../../../modules/image-tools/src/engine";
import te from "../../../apps/web/src/i18n/content/te.json" with { type: "json" };
import hi from "../../../apps/web/src/i18n/content/hi.json" with { type: "json" };
import es from "../../../apps/web/src/i18n/content/es.json" with { type: "json" };
import ar from "../../../apps/web/src/i18n/content/ar.json" with { type: "json" };
import { expect, expectAccessible, test } from "./fixtures";

// Independent expected interface labels; native-language wording still needs human review.
const labels = {
  en: ["Loan amount", "Interest rate (per year)", "Term (years)", "Loan results", "Choose PDFs", "Merge 2 PDFs", "Download", "Saved PDF preview", "Show how to use"],
  te: ["రుణ మొత్తం", "వడ్డీ రేటు (ఏడాదికి)", "కాలపరిమితి (సంవత్సరాలు)", "రుణ లెక్కల ఫలితాలు", "PDFలను ఎంచుకోండి", "2 PDFలను కలపండి", "డౌన్‌లోడ్", "సేవ్ చేసిన PDF ప్రివ్యూ", ""],
  hi: ["ऋण राशि", "ब्याज दर (प्रति वर्ष)", "अवधि (वर्ष)", "ऋण के परिणाम", "PDF चुनें", "2 PDF जोड़ें", "डाउनलोड", "सहेजे PDF का पूर्वावलोकन", ""],
  es: ["Importe del préstamo", "Tipo de interés anual", "Plazo (años)", "Resultados del préstamo", "Elegir archivos PDF", "Combinar 2 PDF", "Descargar", "Vista previa del PDF guardado", ""],
  ar: ["مبلغ القرض", "معدل الفائدة السنوي", "المدة (سنوات)", "نتائج القرض", "اختيار ملفات PDF", "دمج 2 ملفات PDF", "تنزيل", "معاينة ملف PDF المحفوظ", ""],
} as const;

for (const locale of Object.keys(labels) as (keyof typeof labels)[]) {
  const text = (key: string) => ({ te, hi, es, ar } as Record<string, Record<string, string>>)[locale]?.[key] ?? key;
  test(`localized EMI: ${locale} controls, invalid input and independently expected result`, async ({ page }, info) => {
    const [amount, rate, years, result] = labels[locale];
    await page.addInitScript(l => localStorage.setItem("ui.locale", l), locale);
    await page.goto("/emi-calculator");
    if ((page.viewportSize()?.width ?? 0) >= 1024) {
      const tagline = page.locator("#desktop-sidebar span.text-xs").first();
      expect(await tagline.evaluate(el => el.scrollWidth <= el.clientWidth && getComputedStyle(el).textOverflow !== "ellipsis")).toBe(true);
    }
    await expect(page.locator("html")).toHaveAttribute("dir", locale === "ar" ? "rtl" : "ltr");
    await page.getByLabel(amount, { exact: true }).fill("100000");
    await page.getByLabel(rate, { exact: true }).fill("12");
    await page.getByLabel(years, { exact: true }).fill("1");
    const region = page.getByRole("region", { name: result, exact: true });
    let monthly = (await region.locator("dd").first().innerText()).replace(/[\s\u061c\u200e\u200f]/g, "");
    monthly = [...monthly].map(c => c >= "٠" && c <= "٩" ? String(c.charCodeAt(0) - 0x660) : c).join("");
    monthly = locale === "es" ? monthly.replace(/\./g, "").replace(",", ".") : monthly.replace(/[,٬]/g, "").replace("٫", ".");
    expect(Number(monthly)).toBe(8884.88);
    await page.screenshot({ path: `/private/tmp/toolkit-premium-20261211/screenshots-progress/emi-result-${locale}-${info.project.name}.png`, fullPage: true });
    expect(await page.getByRole("heading", { level: 1 }).innerText()).not.toContain("undefined");
    if (locale !== "en") await expect(page.getByRole("heading", { level: 1 })).not.toHaveText("EMI and Loan Repayment Calculator");
    await page.getByLabel(amount, { exact: true }).fill("84, తెలుగు, 30");
    await expect(region).toHaveCount(0);
    await expect(page.getByLabel(amount, { exact: true })).toHaveAttribute("aria-invalid", "true");
    if (locale !== "en") await expect(page.locator('[id$="-error"]').first()).not.toHaveText(/Enter a number/);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await expectAccessible(page);
    await page.screenshot({ path: `/private/tmp/toolkit-premium-20261211/screenshots-progress/emi-${locale}-${info.project.name}.png`, fullPage: true });
  });

  test(`localized PDF merge: ${locale} real order, unchanged file names, preview and download`, async ({ page }, info) => {
    const [, , , , choose, merge, download, preview] = labels[locale];
    await page.addInitScript(l => localStorage.setItem("ui.locale", l), locale);
    const uploads: string[] = [];
    page.on("request", r => { if (!['GET', 'HEAD'].includes(r.method()) || r.postDataBuffer()) uploads.push(r.url()); });
    await page.goto("/merge-pdf");
    await page.getByLabel(choose, { exact: true }).setInputFiles([
      { name: "Original-synthetic-A.pdf", mimeType: "application/pdf", buffer: Buffer.from(await samplePdf(1, { text: () => "ALPHA" })) },
      { name: "Original-synthetic-B.pdf", mimeType: "application/pdf", buffer: Buffer.from(await samplePdf(1, { text: () => "BETA" })) },
    ]);
    const mergeButton = page.getByRole("button", { name: merge, exact: true });
    await expect(mergeButton).toBeEnabled(); await mergeButton.click();
    const button = page.getByRole("button", { name: `${download} Original-synthetic-A-merged.pdf`, exact: true });
    await expect(button).toBeVisible();
    const pending = page.waitForEvent("download"); await button.click();
    const saved = await pending;
    expect(saved.suggestedFilename()).toBe("Original-synthetic-A-merged.pdf");
    expect(await pdfText(new Uint8Array(await readFile((await saved.path())!)))).toEqual(["ALPHA", "BETA"]);
    await expect(page.getByRole("region", { name: preview, exact: true }).getByRole("img")).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await expectAccessible(page);
    await page.screenshot({ path: `/private/tmp/toolkit-premium-20261211/screenshots-progress/merge-${locale}-${info.project.name}.png`, fullPage: true });
    await writeFile(`/private/tmp/toolkit-premium-20261211/locale-merge-${locale}-${info.project.name}.json`, JSON.stringify({ locale, filename: saved.suggestedFilename(), independentlyReadPages: ["ALPHA", "BETA"], uploads }));
    expect(uploads).toEqual([]);
  });

  test(`localized PDF compression: ${locale} honest growth warning and untouched original`, async ({ page }) => {
    await page.addInitScript(l => localStorage.setItem("ui.locale", l), locale);
    await page.goto("/compress-pdf");
    const original = await samplePdf(1);
    await page.getByLabel(text("Choose a PDF"), { exact: true }).setInputFiles({ name: "Synthetic-original.pdf", mimeType: "application/pdf", buffer: Buffer.from(original) });
    await expect(page.getByRole("button", { name: text("Compress PDF"), exact: true })).toBeEnabled();
    await page.getByRole("radio").nth(1).check();
    await expect(page.getByText(text("Pages become pictures: text can't be selected, searched or read aloud by screen readers, and links and form fields are lost. Keep the original."), { exact: true })).toBeVisible();
    await page.getByRole("button", { name: text("Compress PDF"), exact: true }).click();
    await expect(page.getByRole("heading", { name: text("This made the file bigger"), exact: true })).toBeVisible();
    const pending = page.waitForEvent("download");
    await page.getByRole("button", { name: `${text("Download original")} Synthetic-original.pdf`, exact: true }).click();
    expect(await readFile((await (await pending).path())!)).toEqual(Buffer.from(original));
    const processed = page.waitForEvent("download");
    await page.getByRole("button", { name: `${text("Download processed copy")} Synthetic-original-compressed.pdf`, exact: true }).click();
    const bytes = new Uint8Array(await readFile((await (await processed).path())!));
    expect((await openPdf(bytes)).getPageCount()).toBe(1); expect(bytes.length).toBeGreaterThan(original.length);
    await expectAccessible(page);
  });

  test(`localized image conversion: ${locale} output format, actual PNG and unchanged name`, async ({ page }) => {
    await page.addInitScript(l => localStorage.setItem("ui.locale", l), locale);
    await page.goto("/image-converter");
    const input = fileURLToPath(new URL("../../../modules/image-tools/test/fixtures/photo.png", import.meta.url));
    await page.getByLabel(text("Choose images"), { exact: true }).setInputFiles(input);
    await page.getByLabel(text("Output format"), { exact: true }).selectOption("image/png");
    const name = text("Convert to {format}").replace("{format}", "PNG");
    await expect(page.getByRole("button", { name, exact: true })).toBeEnabled(); await page.getByRole("button", { name, exact: true }).click();
    const button = page.getByRole("button", { name: `${text("Download")} photo.png`, exact: true });
    await expect(button).toBeVisible();
    const pending = page.waitForEvent("download"); await button.click();
    const saved = await pending, bytes = new Uint8Array(await readFile((await saved.path())!));
    expect(saved.suggestedFilename()).toBe("photo.png");
    const actual = readImageInfo(bytes); expect(actual).not.toBeNull();
    expect(actual?.width).toBe(80); expect(actual?.height).toBe(60);
    await expectAccessible(page);
  });
}
