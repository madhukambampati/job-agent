import { setupCopy } from "./browser-controls";
import { expect, expectAccessible, test } from "./fixtures";

test("search shortcuts focus the visible field on home, tools and tool pages", async ({ page }) => {
  for (const route of ["/", "/tools", "/json-formatter"]) {
    await page.goto(route);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await page.locator("body").click({ position: { x: 1, y: 1 } });
    await page.keyboard.press("Control+k");
    await expect(page.getByLabel("Search tools", { exact: true }).filter({ visible: true })).toBeFocused();
    await page.getByRole("heading", { level: 1 }).click();
    await page.keyboard.press("/");
    await expect(page.getByLabel("Search tools", { exact: true }).filter({ visible: true })).toBeFocused();
  }
});

test("Clear removes copy feedback and summary results offer copy and download", async ({ page, browserName }) => {
  await setupCopy(page, browserName);
  await page.goto("/json-flatten");
  await page.getByRole("button", { name: "Try an example" }).click();
  const result = page.getByRole("region", { name: "Result", exact: true });
  await expect(result.locator("textarea")).not.toHaveValue("");
  await result.getByRole("button", { name: "Copy", exact: true }).click();
  await expect(result.getByRole("status")).toHaveText("Copied.");
  await page.getByRole("button", { name: "Clear", exact: true }).click();
  await expect(result.getByRole("status")).toBeEmpty();
  await expect(result.locator("textarea")).toHaveCount(0);
  for (const route of ["/readability-checker", "/fancy-text"]) {
    await page.goto(route);
    await page.getByRole("button", { name: "Try an example" }).click();
    await expect(page.getByRole("button", { name: "Copy result", exact: true })).toBeVisible();
    const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download result", exact: true }).click()]);
    expect(download.suggestedFilename()).toMatch(/\.txt$/);
  }
});

test("custom government paths display the approval disclaimer", async ({ page }) => {
  for (const route of ["/passport-photo", "/document-checker", "/signature-resizer"]) {
    await page.goto(route);
    if (route !== "/signature-resizer") await page.getByRole("combobox", { name: "Requirement", exact: true }).selectOption("custom");
    await expect(page.getByRole("note").filter({ hasText: "No approval guarantee." })).toBeVisible();
    await expectAccessible(page);
  }
});

test("blank lookups list results and sitemap is XML", async ({ page, request }) => {
  for (const route of ["/http-status-codes", "/mime-type-lookup"]) {
    await page.goto(route);
    await expect(page.getByRole("region", { name: "Result", exact: true }).getByRole("cell").first()).toBeVisible();
  }
  const sitemap = await request.get("/sitemap.xml");
  expect(sitemap.ok()).toBe(true);
  expect(sitemap.headers()["content-type"]).toContain("xml");
  expect(await sitemap.text()).toContain('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">');
});

test("Arabic Help has translated FAQs", async ({ page }) => {
  await page.goto("/help");
  await page.getByLabel("Language", { exact: true }).selectOption("ar");
  const question = page.locator("summary").filter({ hasText: "كيف أبدأ؟" });
  await expect(question).toBeVisible();
  await question.click();
  await expect(page.locator("#start").getByRole("link", { name: "كل الأدوات", exact: true })).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expectAccessible(page);
});
