import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";

const NOTICE = "Generated with Toolkit — verify details before use. Not legal/financial/medical advice.";
const GONE = ["rent-receipt-generator", "certificate-maker", "id-card-maker"];
const get = async (page: Page, click: Promise<void> | (() => Promise<void>)) => { const [d] = await Promise.all([page.waitForEvent("download"), typeof click === "function" ? click() : click]); return readFileSync(await d.path()); };
async function pages(bytes: Uint8Array) {
  const doc = await getDocument({ data: new Uint8Array(bytes), useSystemFonts: true }).promise, out: string[] = [];
  for (let i = 1; i <= doc.numPages; i++) out.push((await (await doc.getPage(i)).getTextContent()).items.map(x => "str" in x ? x.str + (x.hasEOL ? " " : "") : "").join("").replace(/\s+/g, " "));
  return out;
}

test("removed tools are gone from pages, search and the tool list", async ({ page }) => {
  for (const id of GONE) { await page.goto(`/${id}`); await expect(page.getByRole("heading", { name: /not found/i })).toBeVisible(); }
  const site = await page.request.get("/sitemap.xml");
  if (site.ok()) for (const id of GONE) expect(await site.text()).not.toContain(id);
  await page.goto("/tools");
  for (const id of GONE) await expect(page.locator(`a[href*="${id}"]`)).toHaveCount(0);
  for (const words of ["Bulk ID Card Maker", "Bulk Certificate Maker", "Rent Receipt Generator"]) {
    await page.getByRole("searchbox").first().fill(words); await page.waitForTimeout(400);
    for (const id of GONE) await expect(page.locator(`a[href*="${id}"]`)).toHaveCount(0);
  }
});

for (const [id, file, words] of [["rental-agreement-generator", "rental-agreement-draft", /DRAFT TEMPLATE generated with Toolkit — not a registered or legal agreement.*Not legal advice/], ["letter-writer", "leave-letter", NOTICE], ["biodata-maker", "biodata", NOTICE], ["medicine-schedule", "medicine-schedule", /Follow your doctor's prescription.*Not medical advice/]] as const) test(`${id} prints its notice on every page`, async ({ page }) => {
  await page.goto(`/${id}`); await page.getByRole("button", { name: "Fill with an example" }).click();
  const draft = page.getByRole("button", { name: "Write the draft" }); if (await draft.count()) await draft.click();
  await page.getByRole("button", { name: "Make PDF" }).click();
  const all = await pages(await get(page, () => page.getByRole("button", { name: `Download ${file}.pdf` }).click()));
  for (const p of all) if (typeof words === "string") expect(p).toContain(words); else expect(p).toMatch(words);
});

test("business papers show the notice on the sheet, in print and in the HTML file", async ({ page }) => {
  for (const id of ["receipt-generator", "quotation-generator", "purchase-order-generator", "credit-note-generator"]) {
    await page.goto(`/${id}`); await expect(page.locator(".invoice-sheet").getByText(NOTICE)).toHaveCount(1);
    await page.emulateMedia({ media: "print" }); await expect(page.locator(".invoice-sheet").getByText(NOTICE)).toBeVisible(); await page.emulateMedia({ media: null });
    expect((await get(page, () => page.getByRole("button", { name: /HTML/ }).first().click())).toString("utf8")).toContain(NOTICE);
  }
  await page.goto("/invoice-generator"); await expect(page.locator(".invoice-sheet")).toHaveCount(1); await expect(page.locator(".invoice-sheet").getByText(NOTICE)).toHaveCount(1);
});

test("optimized SVG and Markdown carry nothing that runs", async ({ page }) => {
  await page.goto("/svg-optimizer"); const result = page.getByRole("region", { name: "Result" });
  await page.getByLabel("SVG", { exact: false }).first().fill('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"><script>alert(1)</script><a href="javascript:alert(1)"><circle r="5"/></a><foreignObject><p>x</p></foreignObject></svg>');
  await expect(result.getByRole("textbox")).toHaveValue('<svg xmlns="http://www.w3.org/2000/svg"><a><circle r="5"/></a></svg>');
  await expect(result.getByTestId("note")).toContainText("4 unsafe parts removed");
  await page.goto("/html-to-markdown");
  await page.getByLabel("HTML", { exact: true }).fill('<a href="javascript:alert(1)">bad</a> <a href="data:text/html,x">worse</a> <a href="https://example.com">good</a> <a href="mailto:a@b.co">mail</a>');
  await expect(result.getByRole("textbox")).toHaveValue("bad worse [good](https://example.com) [mail](mailto:a@b.co)\n");
});

test("payment, gold, chat and security pages say what to check", async ({ page }) => {
  await page.goto("/upi-qr-code");
  await page.getByLabel("UPI ID").fill("asha@okbank"); await page.getByLabel("Name of the person or shop").fill("Asha Stores");
  await page.getByRole("button", { name: "Create QR code" }).click();
  const check = page.getByRole("region", { name: "Check who gets the money" });
  await expect(check).toContainText("Asha Stores"); await expect(check).toContainText("asha@okbank");
  expect(await check.evaluate(e => !!(e.compareDocumentPosition([...document.querySelectorAll("main button")].find(b => /^Download/.test(b.getAttribute("aria-label") ?? b.textContent ?? ""))!) & Node.DOCUMENT_POSITION_FOLLOWING))).toBe(true);
  expect((await new AxeBuilder({ page }).include("main").analyze()).violations.map(v => v.id)).toEqual([]);
  await page.goto("/gold-price-calculator");
  await expect(page.getByText("Price used (typed by you)")).toBeVisible(); await expect(page.getByTestId("note")).toContainText("not a live market price");
  for (const [id, text] of [["chat-to-pdf", /never uploaded.*right to share/], ["key-pair-generator", /never uploaded.*cannot be recovered/], ["jwt-generator", /never uploaded.*cannot be recovered/], ["file-locker", /nothing is uploaded.*cannot be recovered/], ["text-encryptor", /nothing is uploaded.*cannot be recovered/]] as const) {
    await page.goto(`/${id}`); await expect(page.locator("main").getByText(text).first()).toBeVisible();
    await expect(page.locator("main")).not.toContainText(/unbreakable|military|100% secure/i);
  }
});

test("making papers sends nothing out and sets no cookies", async ({ page, context }) => {
  const out: string[] = []; page.on("request", r => {
    const u = new URL(r.url());
    // Production's approved visitor count (docs/platform/VISITORS.md) is an empty request; anything in it is a failure.
    if (u.pathname === "/api/visitors" && !u.search && r.postData() === null) return;
    if (/^https?:$/.test(u.protocol) && (u.host !== new URL(page.url() === "about:blank" ? r.url() : page.url()).host || r.method() !== "GET")) out.push(`${r.method()} ${u.host}`); });
  for (const id of ["letter-writer", "medicine-schedule", "biodata-maker"]) {
    await page.goto(`/${id}`); await page.getByRole("button", { name: "Fill with an example" }).click();
    const draft = page.getByRole("button", { name: "Write the draft" }); if (await draft.count()) await draft.click();
    await page.getByRole("button", { name: "Make PDF" }).click(); await expect(page.locator("main").getByRole("button", { name: /^Download/ }).first()).toBeVisible();
  }
  expect(out).toEqual([]); expect(await context.cookies()).toEqual([]);
});
