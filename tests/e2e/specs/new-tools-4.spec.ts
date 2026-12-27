import AxeBuilder from "@axe-core/playwright";
import { degrees, PDFDocument, rgb, StandardFonts } from "@cantoo/pdf-lib";
import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";

const SLIDES = new URL("../../../modules/pdf-tools/test/fixtures/slides.pptx", import.meta.url).pathname;
const save = async (page: Page) => { const [d] = await Promise.all([page.waitForEvent("download"), page.locator("main").getByRole("button", { name: /^Download/ }).first().click()]); return { name: d.suggestedFilename(), bytes: readFileSync(await d.path()) }; };
const choose = (page: Page, name: string, bytes: Uint8Array) => page.locator("main input[type=file]").first().setInputFiles({ name, mimeType: "application/pdf", buffer: Buffer.from(bytes) });
const open = (bytes: Uint8Array, password?: string) => getDocument({ data: new Uint8Array(bytes), useSystemFonts: true, password }).promise;
async function texts(bytes: Uint8Array) {
  const doc = await open(bytes), out: string[] = [];
  for (let i = 1; i <= doc.numPages; i++) out.push((await (await doc.getPage(i)).getTextContent()).items.map(x => "str" in x ? x.str + (x.hasEOL ? " " : "") : "").join("").replace(/\s+/g, " ").trim());
  return out;
}
async function pdf(lines: string[], turn = 0) {
  const doc = await PDFDocument.create(), font = await doc.embedFont(StandardFonts.Helvetica);
  for (const l of lines) { const p = doc.addPage([300, 400]); p.setRotation(degrees(turn)); if (l) for (let y = 60; y < 360; y += 20) p.drawText(l, { x: 30, y, size: 14, font }); }
  return doc;
}

test("new PDF pages are accessible and fit a 320 px screen", async ({ page, context }) => {
  test.setTimeout(90_000); await page.setViewportSize({ width: 320, height: 700 });
  const failures: string[] = [];
  context.on("requestfailed", request => {
    if (new URL(request.url()).pathname === "/sw.js") failures.push(request.failure()?.errorText ?? "unknown");
  });
  const errors: string[] = []; page.on("pageerror", e => errors.push(e.message)); page.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
  const form = await pdf(["Hello", ""]); form.getForm().createTextField("name").addToPage(form.getPage(0), { x: 30, y: 370, width: 200, height: 20 });
  const bytes = await form.save();
  for (const id of ["powerpoint-to-pdf", "fill-pdf-form", "annotate-pdf", "delete-blank-pdf-pages", "change-pdf-password"]) {
    await page.goto(`/${id}`); await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    // The static summary has a heading too. Check the interactive tool after it replaces that summary.
    await expect(page.locator('main input[type="file"]').first()).toBeAttached();
    if (id !== "powerpoint-to-pdf") await choose(page, "a.pdf", bytes);
    if (id === "fill-pdf-form") await expect(page.getByLabel("name", { exact: true })).toBeVisible();
    if (id === "annotate-pdf") { await expect(page.getByTestId("annotate-page")).toBeVisible(); await page.getByLabel("Your text").fill("Hi"); await page.getByRole("button", { name: "Add in the middle" }).click(); }
    if (id === "delete-blank-pdf-pages") await expect(page.getByText("1 blank page found.")).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth), id).toBeLessThanOrEqual(320);
    expect((await new AxeBuilder({ page }).include("main").analyze()).violations.map(v => `${id}: ${v.id} ${v.nodes[0]?.html}`)).toEqual([]);
  }
  // Keep the original navigation cadence. Only wait after the fifth tool.
  await page.waitForFunction(() => navigator.serviceWorker.controller?.state === "activated", null, { polling: 25, timeout: 5000 });
  await context.setOffline(true);
  try {
    expect((await page.reload())?.fromServiceWorker()).toBe(true);
    await expect(page.locator('main input[type="file"]').first()).toBeAttached();
  } finally {
    await context.setOffline(false);
  }
  expect(failures).toEqual([]);
  expect(errors).toEqual([]);
});

test("PowerPoint slides become pages with their text", async ({ page }) => {
  await page.goto("/powerpoint-to-pdf");
  await page.locator("main input[type=file]").first().setInputFiles(SLIDES);
  await page.getByRole("button", { name: "Convert to PDF" }).click();
  await expect(page.getByText(/1 hidden slide was left out/)).toBeVisible({ timeout: 30_000 });
  const { name, bytes } = await save(page), t = await texts(bytes);
  expect(name).toBe("slides.pdf"); expect(t).toHaveLength(4);
  expect(t[0]).toContain("Village school plan"); expect(t[1]).toContain("enough copies"); expect(t[2]).toContain("a web link"); expect(t[3]).toMatch(/Item.*Count.*Cost/);
});

test("a form is filled, and a PDF without fields says so", async ({ page }) => {
  const doc = await pdf(["Form"]), f = doc.getForm(), p = doc.getPage(0);
  f.createTextField("full_name").addToPage(p, { x: 30, y: 370, width: 200, height: 20 });
  f.createCheckBox("agree").addToPage(p, { x: 30, y: 30, width: 15, height: 15 });
  const d = f.createDropdown("town"); d.addOptions(["Guntur", "Vizag"]); d.addToPage(p, { x: 100, y: 30, width: 100, height: 20 });
  await page.goto("/fill-pdf-form"); await choose(page, "form.pdf", await doc.save());
  await page.getByLabel("full name").fill("Asha Rao"); await page.getByLabel("agree").check(); await page.getByLabel("town").selectOption("Vizag");
  await page.getByRole("button", { name: "Save filled PDF" }).click();
  const { name, bytes } = await save(page), g = (await PDFDocument.load(bytes)).getForm();
  expect(name).toBe("form-filled.pdf");
  expect([g.getTextField("full_name").getText(), g.getCheckBox("agree").isChecked(), g.getDropdown("town").getSelected()]).toEqual(["Asha Rao", true, ["Vizag"]]);
  await page.getByLabel("full name").fill("ఆశ"); await page.getByRole("button", { name: "Save filled PDF" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "only Latin letters" })).toBeVisible();
  await choose(page, name, bytes);
  await expect(page.getByLabel("full name")).toHaveValue("Asha Rao");
  await page.getByLabel("full name").fill("New name");
  await page.getByRole("button", { name: "Save filled PDF" }).click();
  const updated = await save(page);
  expect(updated.name).toBe(name);
  expect((await PDFDocument.load(updated.bytes)).getForm().getTextField("full_name").getText()).toBe("New name");
  await page.goto("/fill-pdf-form"); await choose(page, "plain.pdf", await (await pdf(["Plain"])).save());
  await expect(page.getByText(/has no fields to fill/)).toBeVisible();
});

for (const turn of [0, 90]) test(`marks land where they are drawn on a page turned ${turn} degrees`, async ({ page }) => {
  await page.goto("/annotate-pdf"); await choose(page, "a.pdf", await (await pdf([""], turn)).save());
  const area = page.getByTestId("annotate-page"); await area.scrollIntoViewIfNeeded(); await expect(area).toBeVisible();
  const tap = async (x: number, y: number) => { await area.scrollIntoViewIfNeeded(); const b = (await area.boundingBox())!; return { x: b.x + b.width * x, y: b.y + b.height * y }; };
  await page.getByLabel("Your text").fill("Checked"); let p = await tap(0.2, 0.1); await page.mouse.click(p.x, p.y);
  await page.getByLabel("Your text").fill("సరే"); await page.getByRole("button", { name: "Add in the middle" }).click();
  await page.getByRole("button", { name: "Box", exact: true }).click();
  p = await tap(0.5, 0.2); await page.mouse.move(p.x, p.y); await page.mouse.down(); const q = { x: p.x + 60, y: p.y + 30 }; await page.mouse.move(q.x, q.y, { steps: 4 }); await page.mouse.up();
  await expect(page.getByRole("button", { name: /^Remove (Text|Box) / })).toHaveCount(3);
  await page.getByRole("button", { name: "Save PDF" }).click();
  const { bytes } = await save(page), doc = await open(bytes), pg = await doc.getPage(1), v = pg.getViewport({ scale: 1 });
  const item = (await pg.getTextContent()).items.find(i => "str" in i && i.str === "Checked") as { transform: number[] };
  const [x, y] = v.convertToViewportPoint(item.transform[4]!, item.transform[5]!);
  expect(Math.abs(x! / v.width - 0.2)).toBeLessThan(0.03); expect(Math.abs(y! / v.height - 0.1)).toBeLessThan(0.05);
});

test("only empty pages are ticked, and deleting needs a second yes with the page numbers", async ({ page }) => {
  const doc = await pdf(["One", "", "", "", "", "", ""]), font = await doc.embedFont(StandardFonts.Helvetica), at = (n: number) => doc.getPage(n - 1);
  at(3).drawText("7", { x: 148, y: 10, size: 5, font }); // a tiny page number
  at(4).drawText("Hidden", { x: 30, y: 200, size: 10, font, color: rgb(1, 1, 1) });
  at(5).drawLine({ start: { x: 30, y: 200 }, end: { x: 50, y: 200 }, thickness: 0.5, color: rgb(0.8, 0.8, 0.8) }); // faint pencil
  for (let y = 60; y < 360; y += 20) at(7).drawText("Text", { x: 30, y, size: 14, font });
  doc.getForm().createTextField("sign").addToPage(at(6), { x: 30, y: 30, width: 100, height: 20, borderWidth: 0 });
  await page.goto("/delete-blank-pdf-pages"); await choose(page, "scan.pdf", await doc.save());
  await expect(page.getByText("1 blank page found. 1 page to check yourself.")).toBeVisible();
  expect(await page.getByRole("checkbox").evaluateAll(b => b.map(x => [/Page \d+$/.exec(x.closest("label")!.textContent!)?.[0], (x as HTMLInputElement).checked]))).toEqual([["Page 2", true], ["Page 5", false]]);
  await page.getByText("5 pages with content, always kept").click();
  for (const s of ["Page 1: has text", "Page 3: has text", "Page 4: has text", "Page 6: has a form field, note or link"]) await expect(page.getByText(s)).toBeVisible();
  await page.getByLabel("Page 5").check(); await page.getByRole("button", { name: "Delete 2 pages…" }).click();
  await expect(page.getByRole("heading", { name: "Delete pages 2, 5?" })).toBeVisible();
  await expect(page.locator("main").getByRole("button", { name: /^Download/ })).toHaveCount(0);
  await page.getByLabel("Page 5").uncheck(); await page.getByRole("button", { name: "Delete 1 page…" }).click();
  await page.getByRole("button", { name: "Yes, delete page 2" }).click();
  expect((await texts((await save(page)).bytes)).map(x => x.split(" ")[0])).toEqual(["One", "7", "Hidden", "", "", "Text"]);
});

test("a password is changed only by someone who knows the old one", async ({ page }) => {
  const doc = await pdf(["Secret"]); await doc.encrypt({ userPassword: "old-Pass-123", ownerPassword: "old-Pass-123" });
  await page.goto("/change-pdf-password"); await choose(page, "locked.pdf", await doc.save({ useObjectStreams: false }));
  const ask = page.getByLabel("Password for locked.pdf");
  await ask.fill("wrong"); await ask.press("Enter"); await expect(page.getByRole("alert").filter({ hasText: "doesn't open" })).toBeVisible();
  await ask.fill("old-Pass-123"); await ask.press("Enter");
  await expect(ask).toHaveCount(0);
  for (const l of ["New password", "New password again"]) await page.getByLabel(l, { exact: true }).fill("brand-New-456");
  await page.getByRole("button", { name: "Save with the new password" }).click();
  const { name, bytes } = await save(page);
  expect(name).toBe("locked-new-password.pdf");
  await expect(open(bytes, "old-Pass-123")).rejects.toThrow(); expect((await open(bytes, "brand-New-456")).numPages).toBe(1);
});

test("quotation, order, credit note and receipt use their own words and keep invoice numbers apart", async ({ page }) => {
  for (const [id, title, party, second] of [["quotation-generator", "Quotation", "Quotation for", "Valid until"], ["purchase-order-generator", "Purchase Order", "Supplier", "Deliver by"], ["credit-note-generator", "Credit Note", "Credit to", ""], ["receipt-generator", "Receipt", "Received from", ""]] as const) {
    await page.goto(`/${id}`);
    await expect(page.getByLabel("Document title")).toHaveValue(title);
    await expect(page.getByRole("group", { name: party, exact: true })).toBeVisible();
    if (second) await expect(page.getByLabel(second)).not.toHaveValue(""); else await expect(page.getByLabel("Due date")).toHaveCount(0);
    expect((await new AxeBuilder({ page }).include("main").analyze()).violations.map(v => `${id}: ${v.id}`)).toEqual([]);
  }
  await page.getByLabel(/Remember my business details/).check(); await page.getByLabel("Business or your name").fill("Asha Stores");
  await expect.poll(() => page.evaluate(() => JSON.stringify(Object.values(localStorage)))).toContain("Asha Stores");
  await page.goto("/invoice-generator");
  await expect(page.getByLabel("Business or your name")).toHaveValue("Asha Stores"); await expect(page.getByLabel("Document title")).toHaveValue("Invoice"); await expect(page.getByLabel("Invoice number", { exact: true })).toHaveValue("INV-0001");
  await page.goto("/quotation-generator"); await expect(page.getByLabel("Quotation number", { exact: true })).toHaveValue("QUO-0001");
  const [d] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download PDF", exact: true }).click()]);
  expect(d.suggestedFilename()).toBe("QUO-0001.pdf");
});
