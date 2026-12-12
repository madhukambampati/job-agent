import { expect, expectAccessible, test } from "./fixtures";

test("live task search finds real destinations immediately and supports keyboard navigation", async ({ page }) => {
  await page.goto("/");
  const input = page.getByRole("searchbox", { name: "Search tools", exact: true });
  const cases = [
    ["make my PDF smaller", "/compress-pdf"], ["combine documents", "/merge-pdf"], ["reduce photo size", "/image-compressor"],
    ["convert iPhone photo", "/heic-to-jpg"], ["make an invoice", "/invoice-generator"], ["invoice maker", "/invoice-generator"],
    ["bill maker", "/invoice-generator"], ["remove bg", "/photo-studio"], ["bg remover", "/photo-studio"],
    ["poster maker", "/design-studio"], ["join videos", "/merge-videos"], ["passport photo size", "/passport-photo"],
    ["extract text from image", "/image-to-text"],
  ];
  for (const [query, route] of cases) {
    await input.fill(query!);
    const results = page.getByRole("region", { name: "Search suggestions", exact: true });
    await expect(results.locator(`a[data-live-result][href="${route}"]`), query).toBeVisible();
    await expect(page).toHaveURL(/\/$/);
  }
  await expectAccessible(page);
  await input.fill("invoice maker");
  await input.press("ArrowDown");
  const first = page.locator("a[data-live-result]").first();
  await expect(first).toBeFocused();
  await first.press("Escape");
  await expect(input).toBeFocused();
  await expect(page.getByRole("region", { name: "Search suggestions", exact: true })).toHaveCount(0);
  await input.fill("bill maker"); await input.press("ArrowDown"); await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/invoice-generator$/);
});

test("local search supports multilingual task intent, typo hints and useful empty results", async ({ page }) => {
  await page.goto("/");
  const input = page.locator("#tool-search");
  for (const query of ["నా PDF చిన్నదిగా చేయి", "pdf का आकार कम करें", "reducir mi pdf", "تصغير ملف pdf"]) {
    await input.fill(query);
    await expect(page.locator('a[data-live-result][href="/compress-pdf"]')).toBeVisible();
  }
  await input.fill("imge");
  await expect(page.getByRole("button", { name: "Did you mean “image”?", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Did you mean “image”?", exact: true }).click();
  await expect(input).toHaveValue("image");
  await input.fill("xyzzy-no-such-operation");
  const region = page.getByRole("region", { name: "Search suggestions", exact: true });
  await expect(region).toContainText("No exact result");
  await expect(region.getByRole("link", { name: "Merge PDF", exact: true })).toBeVisible();
  await expectAccessible(page);
});

test("sidebar width and individual recent removal preserve the remaining workspace", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/merge-pdf");
  await expect(page.getByRole("heading", { level: 1, name: "Merge PDF", exact: true })).toBeVisible();
  const width = async () => (await page.getByRole("main").boundingBox())!.width;
  const original = await width();
  await page.getByRole("button", { name: "Collapse sidebar", exact: true }).click();
  expect(await width()).toBeGreaterThan(original + 200);
  await expect(page.locator("#desktop-sidebar")).toBeHidden();
  await page.getByRole("button", { name: "Expand sidebar", exact: true }).click();
  expect(await width()).toBe(original);
  await page.goto("/image-resizer");
  await expect(page.getByRole("heading", { level: 1, name: "Image Resizer", exact: true })).toBeVisible();
  await page.goto("/recent");
  await page.getByRole("button", { name: "Remove Merge PDF from recent tools", exact: true }).click();
  await expect(page.getByRole("main").getByRole("link", { name: /^Merge PDF/ })).toHaveCount(0);
  await expect(page.getByRole("main").getByRole("link", { name: /^Image Resizer/ })).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("site.recent"))).toBeNull();
  await expectAccessible(page);
});

test("the displayed Spanish title also works as a query on home and in the directory",async({page})=>{
  await page.addInitScript(()=>localStorage.setItem("ui.locale","es"));
  await page.goto("/");
  const query="Seleccionar un color de la imagen";
  const input = page.getByRole("searchbox").first();
  await input.fill(query);
  await expect(page.locator('a[data-live-result][href="/image-color-picker"],a[data-live-result][href="/image-colour-picker"]')).toContainText(query);
  await input.press("Enter");
  await expect(page.locator('a[data-tool-result]').filter({hasText:query}).first()).toBeVisible();
});
