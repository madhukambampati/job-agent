import { expect, expectAccessible, test } from "./fixtures";

test("live task search finds real destinations immediately and supports keyboard navigation", async ({ page }) => {
  await page.goto("/");
  const input = page.getByRole("combobox", { name: "Search tools", exact: true });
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
  await expect(input).toBeFocused();
  await expect(first).toHaveAttribute("role", "option");
  await expect(first).toHaveAttribute("aria-selected", "true");
  await expect(input).toHaveAttribute("aria-activedescendant", (await first.getAttribute("id"))!);
  await input.press("Escape");
  await expect(input).toHaveAttribute("aria-expanded", "false");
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
  // The build also writes an H1 into the static summary. Only the interactive
  // tool records a visit, so wait for it before measuring or leaving the page.
  const recent = () => page.evaluate(() => JSON.parse(sessionStorage.getItem("site.recent") ?? "[]"));
  await expect(page.locator("#main h1")).toHaveText("Merge PDF");
  await expect.poll(recent).toEqual(["merge-pdf"]);
  const width = async () => (await page.getByRole("main").boundingBox())!.width;
  const original = await width();
  await page.getByRole("button", { name: "Collapse sidebar", exact: true }).click();
  expect(await width()).toBeGreaterThan(original + 200);
  await expect(page.locator("#desktop-sidebar")).toBeHidden();
  await page.getByRole("button", { name: "Expand sidebar", exact: true }).click();
  expect(await width()).toBe(original);
  await page.goto("/image-resizer");
  await expect(page.locator("#main h1")).toHaveText("Image Resizer");
  await expect.poll(recent).toEqual(["image-resizer", "merge-pdf"]);
  await page.goto("/recent");
  const remainingLink = page.getByRole("main").getByRole("link", { name: /^Image Resizer/ });
  await expect(remainingLink).toBeVisible();
  await page.getByRole("button", { name: "Remove Merge PDF from recent tools", exact: true }).click();
  await expect(page.getByRole("main").getByRole("link", { name: /^Merge PDF/ })).toHaveCount(0);
  await expect(remainingLink).toBeVisible();
  await expect.poll(recent).toEqual(["image-resizer"]);
  expect(await page.evaluate(() => localStorage.getItem("site.recent"))).toBeNull();
  await expectAccessible(page);
});

test("the displayed Spanish title also works as a query on home and in the directory",async({page})=>{
  await page.addInitScript(()=>localStorage.setItem("ui.locale","es"));
  await page.goto("/");
  const query="Seleccionar un color de la imagen";
  const input = page.getByRole("combobox", { name: "Buscar herramientas", exact: true });
  await input.fill(query);
  await expect(page.locator('a[data-live-result][href="/image-color-picker"],a[data-live-result][href="/image-colour-picker"]')).toContainText(query);
  await input.press("Enter");
  await expect(page.locator('a[data-tool-result]').filter({hasText:query}).first()).toBeVisible();
});

test("a pointer press keeps live results open through activation", async ({ page, isMobile }) => {
  await page.goto("/");
  const input = page.locator("#tool-search");
  await input.fill("make my PDF smaller");
  const result = page.locator('#tool-search-results a[href="/compress-pdf"]').first();
  await expect(result).toBeVisible();
  if (isMobile) {
    await result.tap();
  } else {
    await result.hover();
    await page.mouse.down();
    try {
      await expect(input).toBeFocused();
      await expect(result).toBeVisible();
    } finally {
      await page.mouse.up();
    }
  }
  await expect(page).toHaveURL(/\/compress-pdf$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Compress PDF");
});

test("search ranks close titles, announces a single suggestion and clears an empty search", async ({ page }) => {
  await page.goto("/");
  const input = page.getByRole("combobox", { name: "Search tools", exact: true });
  const popup = page.getByRole("region", { name: "Search suggestions" });
  const list = popup.getByRole("listbox");
  await input.fill("invoice");
  await expect(popup.getByRole("status")).toHaveText("1 suggested tool. Use arrow keys to navigate.");
  await expect(input).toHaveAttribute("aria-expanded", "true");
  await expect(input).toHaveAttribute("aria-controls", (await list.getAttribute("id"))!);
  await expect(list.getByRole("option")).toHaveCount(1);
  await input.fill("pdf");
  await expect(list.getByRole("option").first()).toHaveAttribute("href", "/merge-pdf");
  await input.press("ArrowDown");
  await input.press("ArrowDown");
  await expect(list.getByRole("option", { selected: true })).toHaveAttribute("href", "/compress-pdf");
  await expect(input).toBeFocused();
  await input.fill("zzzznotatool");
  await expect(list).toHaveCount(0);
  await expect(popup).not.toContainText("View all results (0)");
  await popup.getByRole("button", { name: "Browse all tools" }).click();
  await expect(page).toHaveURL(/\/tools$/);
  const search = page.getByRole("searchbox", { name: "Search tools" });
  await expect(search).toHaveValue("");
  await expect.poll(() => page.locator("a[data-tool-result]").count()).toBeGreaterThan(200);
  await search.fill("marge pdf");
  await expect(page.locator("a[data-tool-result]").first()).toHaveAttribute("href", "/merge-pdf");
  await page.getByRole("button", { name: "Did you mean “merge pdf”?" }).click();
  await expect(search).toHaveValue("merge pdf");
});

test("the focused skip link, menu controls and document name fit their regions", async ({ page, browserName, context }) => {
  let linkKey = "Tab";
  if (browserName === "webkit") {
    // With some macOS keyboard settings, only Option+Tab includes links.
    // Probe plain HTML first so an app focus regression cannot change the key.
    await page.setContent('<a href="#target">Link</a><input id="target">');
    await page.keyboard.press("Tab");
    if (await page.locator("input:focus").count()) linkKey = "Alt+Tab";
  }
  const failures: string[] = [];
  context.on("requestfailed", request => {
    if (new URL(request.url()).pathname === "/sw.js") failures.push(request.failure()?.errorText ?? "unknown");
  });
  // Observe the real lookup, without delaying the next navigation to let it finish.
  await page.addInitScript(() => {
    const sw = navigator.serviceWorker;
    const lookup = sw.getRegistration.bind(sw);
    sw.getRegistration = scope => {
      performance.mark("offline-lookup");
      return lookup(scope);
    };
  });
  await page.goto("/");
  const skip = page.getByRole("link", { name: "Skip to content" });
  await skip.waitFor({ state: "attached" });
  await page.keyboard.press(linkKey);
  await expect(skip).toBeFocused();
  expect(await page.evaluate(() => performance.getEntriesByName("offline-lookup").length)).toBe(1);
  const skipBox = (await skip.boundingBox())!;
  const mast = (await page.getByRole("banner").boundingBox())!;
  expect(skipBox.y + skipBox.height).toBeLessThanOrEqual(mast.y);
  await page.keyboard.press("Enter");
  await expect(page.getByRole("main")).toBeFocused();
  await expect(page.locator('nav[aria-label="Quick navigation"]')).toHaveCount(1);
  await expect(page.locator('nav[aria-label="Header navigation"]')).toHaveCount(1);
  await page.getByRole("button", { name: "Menu", exact: true }).click();
  const controls = page.getByRole("dialog", { name: "Menu" }).locator("a, summary, button");
  expect(await controls.count()).toBeGreaterThan(20);
  expect(await controls.evaluateAll(nodes => Math.min(...nodes.map(n => n.getBoundingClientRect().height)))).toBeGreaterThanOrEqual(44);
  await page.keyboard.press("Escape");
  const widget = page.locator('section[aria-labelledby="passport-heading"]');
  const text = widget.getByText("Australian passport photo (printed)", { exact: true }).filter({ visible: true });
  await expect(text).toBeVisible();
  expect(await text.evaluate(el => el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight)).toBe(true);
  await page.goto("/tools?group=image");
  await expect(page).toHaveTitle(/^Image Tools · /);
  await page.getByRole("list", { name: "Quick tools" }).getByRole("link", { name: "PDF Tools" }).click();
  await expect(page).toHaveTitle(/^PDF Tools · /);
  // A document opened during activation can stay uncontrolled in WebKit.
  // Verify the worker and the files needed for this route before cutting the
  // network. Verify actual control of the document that loads offline below.
  await page.waitForFunction(async () => {
    const registration = await navigator.serviceWorker.getRegistration();
    if (registration?.active?.state !== "activated") return false;
    const assets = performance.getEntriesByType("resource").map(r => new URL(r.name, location.href))
      .filter(url => url.origin === location.origin && url.pathname.startsWith("/assets/") && !url.search)
      .map(url => url.pathname);
    if (!assets.length) return false;
    const files = await Promise.all([...new Set(["/", ...assets])].map(path => caches.match(path, { ignoreVary: true })));
    return files.every(file => file?.ok);
  }, null, { polling: 50, timeout: 5000 });
  await context.setOffline(true);
  try {
    expect((await page.reload())?.fromServiceWorker()).toBe(true);
    expect(await page.evaluate(() => navigator.serviceWorker.controller?.state)).toBe("activated");
    await expect(page).toHaveTitle(/^PDF Tools · /);
    await expect(page.locator("#tool-search")).toBeVisible();
  } finally {
    await context.setOffline(false);
  }
  expect(failures).toEqual([]);
});
