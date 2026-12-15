import { readFile } from "node:fs/promises";
import { pdfText, samplePdf } from "../../../modules/pdf-tools/test/samples";
import { formatMessage } from "../../../packages/i18n/src/index";
import rows from "../../../scripts/i18n/tool-phrases.json" with { type: "json" };
import { expect, expectAccessible, test } from "./fixtures";

for (const [index, locale] of (["te", "hi", "es", "ar"] as const).entries()) {
  const tx = (source: string, vars?: Record<string, string | number>) => {
    const translation = rows.find(row => row[0] === source)?.[index + 1];
    if (!translation) throw new Error(`Missing ${locale} translation for ${source}`);
    return formatMessage(translation, locale, vars);
  };

  test(`Watermark PDF in ${locale} translates controls and validation and stamps both saved pages`, async ({ page }) => {
    const uploads: string[] = [];
    page.on("request", r => { if (!["GET", "HEAD"].includes(r.method()) || r.postDataBuffer()) uploads.push(r.url()); });
    await page.goto("/watermark-pdf");
    await page.getByRole("combobox", { name: "Language", exact: true }).selectOption(locale);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(tx("Add Watermark to PDF"));
    for (const label of ["Choose a PDF", "Watermark text", "Add watermark"]) expect(tx(label)).not.toBe(label);
    await expect(page.getByText(tx("Choose a PDF"), { exact: true })).toBeVisible();
    await page.getByLabel(tx("Choose a PDF"), { exact: true }).setInputFiles({
      name: "Sample.pdf", mimeType: "application/pdf", buffer: Buffer.from(await samplePdf(2)),
    });

    const options = page.getByRole("region", { name: tx("What to add"), exact: true });
    await expect(options).toHaveCSS("direction", locale === "ar" ? "rtl" : "ltr");
    const stamp = options.getByRole("textbox", { name: tx("Watermark text"), exact: true });
    const add = options.getByRole("button", { name: tx("Add watermark"), exact: true });
    await expect(options.getByRole("checkbox", { name: tx("Diagonal") })).toBeChecked();
    await options.getByText(tx("Look and pages"), { exact: true }).click();
    for (const label of ["Text size", "Colour", "Opacity", "Bold"]) {
      await expect(options.getByLabel(tx(label), { exact: true })).toBeVisible();
    }
    const pages = options.getByLabel(tx("Only these pages (empty for all)"), { exact: true });
    await pages.fill("0");
    await expect(pages).toHaveAccessibleDescription(tx("Pages are numbered from 1."));
    await expect(add).toBeDisabled();
    await pages.clear();

    await stamp.fill("漢");
    await add.click();
    await expect(page.getByRole("alert")).toHaveText(tx("These characters can't be drawn with the built-in PDF font: {characters}. Use Latin letters, digits and common punctuation.", { characters: "漢" }));
    const download = page.getByRole("button", { name: `${tx("Download")} Sample-watermark.pdf`, exact: true });
    await expect(download).toHaveCount(0);

    await stamp.fill("QA DRAFT");
    await add.click();
    await expect(page.getByText(tx("{count} pages stamped", { count: 2 }), { exact: true })).toBeVisible();
    await expect(page.getByRole("alert")).toHaveCount(0);
    const [file] = await Promise.all([page.waitForEvent("download"), download.click()]);
    expect(file.suggestedFilename()).toBe("Sample-watermark.pdf");
    const saved = await pdfText(new Uint8Array(await readFile((await file.path())!)));
    expect(saved).toEqual([expect.stringContaining("PAGE-1"), expect.stringContaining("PAGE-2")]);
    for (const text of saved) expect(text).toContain("QA DRAFT");
    expect(uploads).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await expectAccessible(page);
  });
}
