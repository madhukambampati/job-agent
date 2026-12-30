import { emptyInvoice } from "../../../modules/file-center/src/invoice/engine";
import { expect, test } from "./fixtures";
import { expectOfflineCopy } from "./offline-ready";

test("an invoice import starts offline setup before export and a fresh page works offline", async ({ page, context }) => {
  await page.addInitScript(() => {
    window.addEventListener("toolkit:offline-use", event => {
      if (!(event instanceof CustomEvent)) performance.mark("offline-request");
    });
  });
  await page.goto("/invoice-generator");
  const invoice = emptyInvoice(new Date(2026, 11, 30));
  invoice.seller.name = "Acacia Studio";
  const chosen = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Open invoice file", exact: true }).click();
  await (await chosen).setFiles({ name: "draft.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(invoice)) });
  await expect(page.getByLabel("Business or your name", { exact: true })).toHaveValue("Acacia Studio");
  expect(await page.evaluate(() => performance.getEntriesByName("offline-request").length)).toBeGreaterThan(0);
  await expectOfflineCopy(page);
  await context.setOffline(true);
  try {
    expect((await page.reload())?.fromServiceWorker()).toBe(true);
    await expect(page.getByRole("button", { name: "Open invoice file", exact: true })).toBeVisible();
    // No personal data was explicitly saved.
    await expect(page.getByLabel("Business or your name", { exact: true })).not.toHaveValue("Acacia Studio");
  } finally { await context.setOffline(false); }
});

test("reading a lesson leaves the sandbox idle until the first Run", async ({ page }) => {
  const requests: string[] = [];
  page.on("request", req => {
    if (new URL(req.url()).pathname === "/sandbox/runner/") requests.push(req.url());
  });
  await page.goto("/learn/how-the-web-works/rest-and-json");
  const editor = page.getByLabel("JavaScript code", { exact: true });
  await expect(editor).toBeVisible();
  const run = page.getByRole("button", { name: "Run", exact: true });
  await expect(run).toBeEnabled();
  expect(requests).toHaveLength(0);
  await run.click();
  await expect(page.getByRole("status").filter({ hasText: "The output doesn't match" })).toBeVisible();
  await expect(page.locator('iframe[title="Code sandbox"]')).toHaveAttribute("sandbox", "allow-scripts");
  expect(requests).toHaveLength(1);
  await editor.fill("console.log(182 + 3)");
  await run.click();
  await expect(page.getByRole("log", { name: "Output", exact: true })).toHaveText("185");
  expect(requests).toHaveLength(1);
});
