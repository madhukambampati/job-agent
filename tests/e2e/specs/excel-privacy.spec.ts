import { readFile } from "node:fs/promises";
import type { Page } from "@playwright/test";
import { unzipSync, zipSync } from "fflate";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { expect, test, unexpectedTransfer } from "./fixtures";

const fixture = (name: string) => new URL(`../fixtures/${name}.xlsx`, import.meta.url).pathname;
const picker = (page: Page) => page.locator('main input[type="file"]').first();
async function download(page: Page) {
  const [saved] = await Promise.all([
    page.waitForEvent("download"),
    page.locator("main").getByRole("button", { name: /^Download/ }).first().click(),
  ]);
  return readFile((await saved.path())!);
}

for (const route of ["excel-to-csv", "excel-converter"]) {
  test(`${route} excludes hidden data until chosen for that file and keeps elapsed hours`, async ({ page }) => {
    const json = route === "excel-converter";
    const transfers: string[] = [];
    page.on("request", r => { if (unexpectedTransfer(r)) transfers.push(r.method()); });
    await page.goto(`/${route}`);
    const sheet = page.getByLabel("Sheet", { exact: true });
    const preview = page.getByRole("region", { name: "Table preview" });
    const include = page.getByRole("checkbox", { name: /Include hidden sheets/ });
    await picker(page).setInputFiles(fixture("Publishing"));
    await expect(include).toBeVisible({ timeout: 20_000 });
    await expect(include).not.toBeChecked();
    await expect(sheet.locator("option")).toHaveText(["Menu"]);
    await expect(preview).toContainText("Seasonal");
    await expect(preview).not.toContainText(/HIDDEN|Internal/);
    if (json) await page.getByLabel("Save as").selectOption("json");
    const convert = page.getByRole("button", { name: json ? "Convert to JSON" : "Convert to CSV" });
    await convert.click();
    const visible = (await download(page)).toString();
    if (json) expect(JSON.parse(visible)).toEqual([{ ID: "Seasonal", Price: 2 }]);
    else expect(visible).toBe("\uFEFFID,Price\r\nSeasonal,2\r\n");

    await include.click();
    await expect(include).toBeChecked();
    await expect(page.getByRole("heading", { name: "Result", exact: true })).toHaveCount(0);
    await expect(preview).toContainText("HIDDENCOL123");
    await expect(preview).toContainText("HIDDENROW456");
    await sheet.selectOption("all");
    await convert.click();
    const zip = unzipSync(await download(page));
    expect(Object.keys(zip)).toHaveLength(3);
    expect(Object.values(zip).map(v => Buffer.from(v).toString()).join(" ")).toMatch(/HIDDENSHEET789.*VERYHIDDEN111/s);

    await picker(page).setInputFiles(fixture("Hours"));
    await expect(preview).toContainText("46:10");
    await expect(include).toHaveCount(0);
    await convert.click();
    const out = (await download(page)).toString();
    for (const t of ["2:10", "24:10", "46:10", "09:30:00"]) expect(out).toContain(t);
    expect(out).not.toContain("1900-");

    // A second workbook has two visible sheets and one veryHidden sheet.
    const parts = unzipSync(await readFile(fixture("Publishing")));
    const path = "xl/workbook.xml";
    parts[path] = Buffer.from(Buffer.from(parts[path]!).toString().replace('state="hidden"', 'state="visible"'));
    await picker(page).setInputFiles({ name: "next.xlsx", buffer: Buffer.from(zipSync(parts)), mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
    await expect(include).toBeVisible({ timeout: 20_000 });
    await expect(include).not.toBeChecked();
    await sheet.selectOption("all");
    await convert.click();
    const next = unzipSync(await download(page));
    expect(Object.keys(next)).toHaveLength(2);
    expect(Object.values(next).map(v => Buffer.from(v).toString()).join(" ")).not.toMatch(/HIDDENCOL|HIDDENROW|VERYHIDDEN/);
    expect(transfers).toEqual([]);
  });
}

for (const route of ["excel-to-pdf", "file-to-pdf"]) {
  test(`${route} skips hidden sheets and cells in the saved PDF and keeps elapsed hours`, async ({ page }) => {
    test.slow();
    const transfers: string[] = [];
    page.on("request", r => { if (unexpectedTransfer(r)) transfers.push(r.method()); });
    for (const name of ["Publishing", "Hours"]) {
      await page.goto(`/${route}`);
      await picker(page).setInputFiles(fixture(name));
      await expect(page.getByText(/PDF skips hidden Excel/)).toBeVisible();
      await page.getByRole("button", { name: "Convert to PDF" }).click();
      const task = getDocument({ data: new Uint8Array(await download(page)), useSystemFonts: true });
      const pdf = await task.promise;
      expect(pdf.numPages).toBe(1);
      const text = (await (await pdf.getPage(1)).getTextContent()).items.map(x => "str" in x ? x.str : "").join(" ");
      if (name === "Publishing") {
        await expect(page.getByText(/were left out of the PDF/)).toBeVisible();
        expect(text).toContain("Seasonal");
        expect(text).not.toMatch(/HIDDEN|Internal|Working/);
      } else {
        for (const t of ["2:10", "24:10", "46:10", "09:30:00"]) expect(text).toContain(t);
        expect(text).not.toContain("1900-");
      }
      await task.destroy();
    }
    expect(transfers).toEqual([]);
  });
}

for (const route of ["excel-to-csv", "excel-converter"]) {
  test(`${route} distinguishes unsaved formula values from genuine empty cells`, async ({ page }) => {
    const parts = unzipSync(await readFile(fixture("book")));
    parts["xl/worksheets/sheet1.xml"] = new TextEncoder().encode(
      '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>' +
      '<row r="1"><c r="A1"><f>2+3</f><v>5</v></c><c r="B1"><f>3+4</f></c><c r="C1"/><c r="D1"><f>1+4</f><v/></c></row>' +
      '</sheetData></worksheet>');
    await page.goto("/" + route);
    await picker(page).setInputFiles({ name: "results.xlsx", mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", buffer: Buffer.from(zipSync(parts)) });
    await expect(page.getByText(/2 formula cells have no saved result/)).toBeVisible();
    await page.getByRole("button", { name: "Convert to CSV" }).click();
    const csv = (await download(page)).toString("utf8").trim();
    expect(csv).toContain("5,[No saved result],,[No saved result]");
    expect(csv).not.toContain("3+4");
  });
}
