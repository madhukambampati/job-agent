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

test("removed tools are gone from pages, search and the tool list", async ({ page, baseURL }) => {
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  // Require both Playwright navigation and a real browser load for each document.
  await page.addInitScript(() => {
    window.addEventListener("load", () => performance.mark("document-loaded"), { once: true });
  });
  for (const id of GONE) {
    const path = `/${id}`;
    const response = await page.goto(path);
    // Vite preview returns the app shell. Hosted deployments must return a real 404.
    if (baseURL!.startsWith("https:")) expect(response?.status(), path).toBe(404);
    await page.waitForFunction(expected => location.pathname === expected &&
      document.readyState === "complete" && performance.getEntriesByName("document-loaded").length === 1, path);
    await expect(page.locator("main.prerender")).toHaveCount(0);
    await expect(page.locator("#main").getByRole("heading", { level: 1, name: "Page not found" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Go to all tools" })).toBeVisible();
  }
  const site = await page.request.get("/sitemap.xml");
  if (site.ok()) for (const id of GONE) expect(await site.text()).not.toContain(id);
  await page.goto("/tools");
  for (const id of GONE) await expect(page.locator(`a[href*="${id}"]`)).toHaveCount(0);
  for (const words of ["Bulk ID Card Maker", "Bulk Certificate Maker", "Rent Receipt Generator"]) {
    await page.getByRole("searchbox").first().fill(words); await page.waitForTimeout(400);
    for (const id of GONE) await expect(page.locator(`a[href*="${id}"]`)).toHaveCount(0);
  }
  expect(errors).toEqual([]);
});

for (const [id, file, words] of [["rental-agreement-generator", "rental-agreement-draft", /DRAFT TEMPLATE generated with Toolkit — not a registered or legal agreement.*Not legal advice/], ["letter-writer", "leave-letter", NOTICE], ["biodata-maker", "biodata", NOTICE], ["medicine-schedule", "medicine-schedule", /Follow your doctor's prescription.*Not medical advice/]] as const) test(`${id} prints its notice on every page`, async ({ page }) => {
  await page.goto(`/${id}`); await page.getByRole("button", { name: "Fill with an example" }).click();
  const draft = page.getByRole("button", { name: "Write the draft" }); if (await draft.count()) await draft.click();
  await page.getByRole("button", { name: "Make PDF" }).click();
  const all = await pages(await get(page, () => page.getByRole("button", { name: `Download ${file}.pdf` }).click()));
  for (const p of all) if (typeof words === "string") expect(p).toContain(words); else expect(p).toMatch(words);
});

test("business papers show the notice on the sheet, in print and in the HTML file; invoices don't", async ({ page }) => {
  for (const id of ["receipt-generator", "quotation-generator", "purchase-order-generator", "credit-note-generator"]) {
    await page.goto(`/${id}`); await expect(page.locator(".invoice-sheet").getByText(NOTICE)).toHaveCount(1);
    await page.emulateMedia({ media: "print" }); await expect(page.locator(".invoice-sheet").getByText(NOTICE)).toBeVisible(); await page.emulateMedia({ media: null });
    expect((await get(page, () => page.getByRole("button", { name: /HTML/ }).first().click())).toString("utf8")).toContain(NOTICE);
  }
  await page.goto("/invoice-generator"); await expect(page.locator(".invoice-sheet")).toHaveCount(1); await expect(page.getByText(NOTICE)).toHaveCount(0);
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

test("the sheet, print view and HTML export use each document’s own labels", async ({ page }) => {
  for (const [id, party, date] of [
    ["quotation-generator", "Quotation for", "Valid until"],
    ["purchase-order-generator", "Supplier", "Deliver by"],
    ["credit-note-generator", "Credit to", null],
    ["receipt-generator", "Received from", null],
    ["invoice-generator", "Bill to", "Due"],
  ] as const) {
    await page.goto("/" + id);
    const sheet = page.locator(".invoice-sheet");
    await expect(sheet).toBeAttached();
    const toggle = page.getByRole("button", { name: "Show preview", exact: true });
    if (await toggle.isVisible()) await toggle.click();
    for (const media of ["screen", "print"] as const) {
      await page.emulateMedia({ media });
      await expect(sheet.getByText(party, { exact: true })).toBeVisible();
      if (date) await expect(sheet.getByText(date, { exact: true })).toBeVisible();
      else await expect(sheet.getByText("Due", { exact: true })).toHaveCount(0);
    }
    await page.emulateMedia({ media: null });
    const html = (await get(page, () => page.getByRole("button", { name: /HTML/ }).first().click())).toString("utf8");
    expect(html).toContain(">" + party + "<");
    if (date) expect(html).toContain(">" + date + "<");
    if (id !== "invoice-generator") expect(html).not.toContain(">Bill to<");
  }
});

test("schedule exports retain directions and reject invalid or partially parsed times", async ({ page }) => {
  await page.goto("/medicine-schedule");
  await page.getByRole("button", { name: "Fill with an example" }).click();
  const list = page.getByLabel(/^One medicine per line/);
  const make = page.getByRole("button", { name: "Make PDF" });
  const download = page.getByRole("button", { name: "Download medicine-schedule.pdf" });
  await list.fill("A, 1 unit, morning before food\nB, 2 units, 12:00, after food");
  await make.click();
  const out = (await pages(await get(page, () => download.click()))).join(" ");
  expect(out).toContain("before food");
  expect(out).toContain("after food");
  for (const input of ["25:00", "08:76", "morning bedtime"]) {
    await list.fill("A, 1 unit, " + input);
    await make.click();
    await expect(page.getByText(/Check line 1/)).toBeVisible();
    await expect(download).toHaveCount(0);
  }
});

test("rental month ends and single student labels survive export", async ({ page }) => {
  await page.goto("/rental-agreement-generator");
  await page.getByRole("button", { name: "Fill with an example" }).click();
  await page.getByLabel("Start date", { exact: true }).fill("2027-01-31");
  await page.getByLabel("Length (months)", { exact: true }).fill("1");
  await page.getByRole("button", { name: "Write the draft" }).click();
  await expect(page.getByLabel("Read it and change anything you need")).toHaveValue(/1 month, from 31 January 2027 to 28 February 2027/);
  await page.getByRole("button", { name: "Make PDF" }).click();
  const read = async (file: string) => pages(await get(page, () => page.getByRole("button", { name: "Download " + file + ".pdf" }).click()));
  expect((await read("rental-agreement-draft")).join(" ")).toContain("28 February 2027");
  await page.goto("/exam-seating-plan");
  await page.getByRole("button", { name: "Fill with an example" }).click();
  await page.getByLabel(/^One class per line/).fill("A: 1-9");
  await page.getByLabel("Rows in a room").fill("2");
  await page.getByLabel("Seats in a row").fill("2");
  await page.getByRole("button", { name: "Make PDF" }).click();
  const seats = await read("seating-plan");
  expect(seats).toHaveLength(3);
  expect(seats[2]).toMatch(/1 student\b/);
});

test("the noise WAV has exactly the requested duration including the loop transition", async ({ page }) => {
  await page.goto("/noise-generator");
  for (const [kind, seconds] of [["pink", 1], ["white", 3], ["brown", 6]] as const) {
    await page.getByLabel("Sound", { exact: true }).selectOption(kind);
    await page.getByLabel(/^Length of the file/).fill(String(seconds));
    await page.getByRole("button", { name: "Make WAV file" }).click();
    const wav = await get(page, () => page.getByRole("button", { name: "Download " + kind + "-noise.wav" }).click());
    expect(wav.toString("ascii", 0, 4)).toBe("RIFF");
    expect(wav.readUInt32LE(40)).toBe(seconds * wav.readUInt32LE(24) * wav.readUInt16LE(32));
  }
});
