import { readFile } from "node:fs/promises";
import { openPdf } from "../../../modules/pdf-tools/src/engine";
import { encodePng } from "../../../modules/gov-center/test/samples";
import rows from "../../../scripts/i18n/tool-phrases.json" with { type: "json" };
import { unexpectedTransfer, expect, expectAccessible, test } from "./fixtures";

for (const [i, locale] of ["en","te","hi","es","ar"].entries()) {
  const tx = (key: string) => rows.find(row => row[0] === key)?.[i] ?? key;
  test(`Design Studio ${locale} keeps user text and exports two correctly sized pages`, async ({ page }) => {
    const uploads: string[] = [];
    page.on("request", r => { if (unexpectedTransfer(r) || r.method() === "HEAD") uploads.push(r.url()); });
    await page.addInitScript(l => localStorage.setItem("ui.locale", l), locale);
    await page.goto("/design-studio");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(tx("Design Studio"));
    const button = (s: string) => page.getByRole("button", { name: tx(s), exact: true });
    const width = page.getByLabel(tx("Width (px)"), { exact: true });
    await width.fill("0");
    await button("Start with a blank page").click();
    await expect(page.getByRole("form", { name: tx("Custom size") }).getByRole("alert")).toBeVisible();
    await width.fill(["400","౪౦౦","४००","400","٤٠٠"][i]!);
    await page.getByLabel(tx("Height (px)"), { exact: true }).fill("300");
    await button("Start with a blank page").click();
    await button("Add text").click();
    const input = page.getByRole("textbox", { name: tx("Text"), exact: true });
    await input.fill("Teal నమూనా");
    await expect(page.getByTestId("design-canvas")).toContainText("నమూనా");
    await button("Duplicate page").click();
    const download = page.getByRole("region", { name: tx("Download"), exact: true });
    await download.getByRole("combobox", { name: tx("Format") }).selectOption("pdf");
    const [out] = await Promise.all([page.waitForEvent("download"), button("Export design").click()]);
    const pdf = await openPdf(new Uint8Array(await readFile((await out.path())!)));
    expect(pdf.getPages().map(p => p.getSize())).toEqual(Array(2).fill({ width: 300, height: 225 }));
    await expect(page.getByRole("heading", { name: tx("Last export") })).toBeFocused();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    expect(uploads).toEqual([]);
    await expectAccessible(page);
  });
}
test("incoming photo cannot replace a remembered design without consent", async ({ page, context }) => {
  const failures: string[] = [];
  context.on("requestfailed", request => {
    if (new URL(request.url()).pathname === "/sw.js") failures.push(request.failure()?.errorText ?? "unknown");
  });
  await page.goto("/design-studio");
  await page.getByRole("button", { name: "Start with a blank page" }).click();
  await page.getByLabel("Design name").fill("Do not replace");
  await page.getByRole("checkbox", { name: /Keep this design/ }).check();
  await page.waitForTimeout(900);
  await page.goto("/photo-studio");
  await page.getByLabel("Open a photo", { exact: true }).setInputFiles({ name: "sample.png", mimeType: "image/png", buffer: Buffer.from(encodePng(new Uint8Array(60*60*3).fill(200), 60, 60)) });
  await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download photo", exact: true }).click()]);
  const next = page.getByRole("region", { name: "Continue with exported photo" });
  await next.getByRole("combobox").selectOption("/design-studio");
  await next.getByRole("button", { name: "Open", exact: true }).click();
  await expect(page.getByTestId("design-canvas")).toBeVisible();
  await expect(page.getByRole("checkbox", { name: /Keep this design/ })).not.toBeChecked();
  await page.waitForTimeout(900);
  await page.reload();
  await expect(page.getByLabel("Design name")).toHaveValue("Do not replace");
  expect(failures).toEqual([]);
});
