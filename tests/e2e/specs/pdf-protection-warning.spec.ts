import { readFile } from "node:fs/promises";
import { PDFDocument } from "@cantoo/pdf-lib";
import type { Page } from "@playwright/test";
import { openPdf, scanPdf } from "../../../modules/pdf-tools/src/engine";
import { pdfText, samplePdf } from "../../../modules/pdf-tools/test/samples";
import { releaseFlags } from "../../../packages/core/src/release";
import { expect, test, unexpectedTransfer } from "./fixtures";

const password = "sample-local-secret";
const file = (name: string, bytes: Uint8Array) => ({ name, mimeType: "application/pdf", buffer: Buffer.from(bytes) });
const button = (page: Page, name: string | RegExp) => page.getByRole("button", { name, exact: true });
const approve = (page: Page) => button(page, "I have permission to make an unprotected copy");
const warning = "This PDF is password-protected. The new copy will not be password-protected.";
const signing = "This PDF is password-protected. The signed copy will not be password-protected.";

async function enterPassword(page: Page, name: string, value = password) {
  const input = page.getByLabel("Password for " + name, { exact: true });
  await input.fill(value);
  await input.press("Enter");
}

async function readCopy(page: Page, name: string, pages: number) {
  const [dl] = await Promise.all([page.waitForEvent("download"), button(page, "Download " + name).click()]);
  const bytes = new Uint8Array(await readFile((await dl.path())!));
  expect(scanPdf(bytes).encrypted).toBe(false);
  expect((await openPdf(bytes)).getPageCount()).toBe(pages);
  return pdfText(bytes);
}

test("signing requires permission for this protected source and saves a readable unprotected copy", async ({ page }) => {
  const transfers: string[] = [];
  page.on("request", request => {
    if (unexpectedTransfer(request) || request.url().includes(password) || request.url().includes("signed-source")) transfers.push(request.url());
  });
  const source = await samplePdf(2, { password });
  await expect(openPdf(source)).rejects.toMatchObject({ code: "needs-password" });
  const input = page.getByLabel("Choose a PDF", { exact: true });
  await page.goto("/sign-pdf");
  await input.setInputFiles(file("signed-source.pdf", source));
  await enterPassword(page, "signed-source.pdf", "wrong");
  await expect(page.getByText("That password doesn't open this PDF.")).toBeVisible();
  await expect(approve(page)).toHaveCount(0);
  await enterPassword(page, "signed-source.pdf");
  await expect(page.getByText(signing, { exact: true })).toBeVisible();
  await expect(approve(page)).toHaveAccessibleDescription(signing);
  await expect(button(page, "Save signed PDF")).toHaveCount(0);
  await approve(page).click();
  await page.getByLabel("Your name", { exact: true }).fill("Jamie Example");
  await button(page, "Save signed PDF").click();
  expect(await readCopy(page, "signed-source-signed.pdf", 2)).toEqual(["PAGE-1", "PAGE-2"]);
  await input.setInputFiles(file("signed-source.pdf", source));
  await enterPassword(page, "signed-source.pdf");
  await expect(approve(page)).toBeVisible();
  await expect(button(page, /^Download .*\.pdf$/)).toHaveCount(0);
  expect(transfers).toEqual([]);
  expect(await page.context().cookies()).toEqual([]);
});

test("mixed merge cannot skip a protected file or reuse permission across pasted and dropped documents", async ({ page }) => {
  await page.goto("/merge-pdf");
  await page.getByLabel("Choose PDFs", { exact: true }).setInputFiles([
    file("a.pdf", await samplePdf(1, { text: () => "A" })),
    file("b.pdf", await samplePdf(1, { text: () => "B" })),
  ]);
  await expect(button(page, "Merge 2 PDFs")).toBeEnabled();
  const deliver = async (kind: "paste" | "drop", name: string, bytes: Uint8Array) => {
    await page.locator(".file-drop-surface").first().evaluate((target, data) => {
      const transfer = new DataTransfer();
      transfer.items.add(new File([new Uint8Array(data.bytes)], data.name, { type: "application/pdf" }));
      if (data.kind === "paste") window.dispatchEvent(new ClipboardEvent("paste", { clipboardData: transfer }));
      else target.dispatchEvent(new DragEvent("drop", { dataTransfer: transfer, bubbles: true }));
    }, { kind, name, bytes: Array.from(bytes) });
  };
  const restricted = await PDFDocument.load(await samplePdf(1, { text: () => "C" }));
  restricted.encrypt({ userPassword: "", ownerPassword: "synthetic-owner", permissions: { copying: false } });
  await deliver("paste", "c.pdf", await restricted.save());
  await expect(page.getByText("This PDF has restrictions. The new copy will not keep them.")).toBeVisible();
  await expect(button(page, /^Merge (?:\d+ )?PDFs$/)).toBeDisabled();
  await approve(page).click();
  await expect(button(page, "Merge 3 PDFs")).toBeEnabled();
  await deliver("drop", "d.pdf", await samplePdf(1, { password, text: () => "D" }));
  await enterPassword(page, "d.pdf");
  await expect(page.getByText(warning, { exact: true })).toBeVisible();
  await button(page, "Move d.pdf up").click();
  await expect(button(page, /^Merge (?:\d+ )?PDFs$/)).toBeDisabled();
  await approve(page).click();
  await button(page, "Merge 4 PDFs").click();
  expect(await readCopy(page, "a-merged.pdf", 4)).toEqual(["A", "B", "D", "C"]);
});

test("rewriting tools require consent and their new copies reopen without a password", async ({ page }) => {
  test.setTimeout(120_000);
  const source = await samplePdf(2, { password });
  const cases = [
    ["split-pdf", "Split into 2 PDFs", "doc-pages-1.pdf"],
    ["organize-pdf", "Save 2 pages", "doc-organized.pdf"],
    ["compress-pdf", "Compress PDF", "doc-compressed.pdf"],
    ["watermark-pdf", "Add watermark", "doc-watermark.pdf"],
    ["pdf-header-footer", "Add header and footer", "doc-header-footer.pdf"],
    ["crop-pdf", "Crop PDF", "doc-cropped.pdf"],
    ["redact-pdf", "Redact and save", "redacted.pdf"],
  ] as const;
  for (const [route, action, name] of cases) {
    if (route === "redact-pdf" && !releaseFlags["redact-pdf"]) continue;
    await test.step(route, async () => {
      await page.goto("/" + route);
      await page.getByLabel("Choose a PDF", { exact: true }).setInputFiles(file("doc.pdf", source));
      await enterPassword(page, "doc.pdf");
      await expect(approve(page)).toHaveAccessibleDescription(warning);
      await expect(button(page, action).and(page.locator(":enabled"))).toHaveCount(0);
      await approve(page).click();
      if (route === "organize-pdf") await button(page, "Rotate page 1 right").click();
      if (route === "crop-pdf") await page.getByLabel("Left", { exact: true }).fill("4");
      if (route === "redact-pdf") {
        await page.getByLabel("Word or phrase").fill("PAGE-1");
        await button(page, "Find and mark").click();
        await expect(page.getByText("Marked 1 match on page 1.")).toBeVisible();
      }
      await button(page, action).click();
      const text = await readCopy(page, name, route === "split-pdf" ? 1 : 2);
      if (route === "redact-pdf") expect(text).toEqual(["", ""]);
      else expect(text[0]).toContain("PAGE-1");
    });
  }
});
