import { expect, expectAccessible, linkTabKey, productionOrigin, test } from "./fixtures";

const profile = "https://x.com/madhubabukm";

test("five navigation actions work, including Search from a tool and Recent history", async ({ page, isMobile }) => {
  await page.goto("/recent");
  await expect(page.getByRole("heading", { name: "Your next favourite tool is waiting" })).toBeVisible();
  const nav = page.getByRole("navigation", { name: isMobile ? "Quick navigation" : "Header navigation", exact: true }).filter({ visible: true });
  await expect(nav.getByRole("link")).toHaveCount(4);
  for (const name of ["Home", "Browse", "Recent", "Settings"]) await expect(nav.getByRole("link", { name, exact: true })).toBeVisible();
  await nav.getByRole("link", { name: "Browse", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: "All tools" })).toBeVisible();
  await page.goto("/json-formatter");
  await expect(page.getByRole("heading", { level: 1, name: /JSON Formatter/ })).toBeVisible();
  await nav.getByRole("button", { name: "Search — Search tools", exact: true }).click();
  await expect(page.getByLabel("Search tools", { exact: true }).filter({ visible: true })).toBeFocused();
  await nav.getByRole("link", { name: "Recent", exact: true }).click();
  const main = page.getByRole("main");
  await expect(main.getByRole("link", { name: /JSON Formatter/ })).toBeVisible();
  await expect(main).toContainText("Recent tools stay in this tab by default");
  expect(await page.evaluate(() => localStorage.getItem("site.recent"))).toBeNull();
  await expectAccessible(page);
  page.once("dialog", (dialog) => dialog.dismiss());
  await main.getByRole("button", { name: "Clear recent tools" }).click();
  await expect(main.getByRole("link", { name: /JSON Formatter/ })).toBeVisible();
  page.once("dialog", (dialog) => dialog.accept());
  await main.getByRole("button", { name: "Clear recent tools" }).click();
  await expect(main.getByRole("status")).toHaveText("Recent tools cleared.");
  await expect(main.getByRole("heading", { name: "Your next favourite tool is waiting" })).toBeVisible();
  await nav.getByRole("link", { name: "Settings", exact: true }).click();
  await expect(nav.getByRole("link", { name: "Settings", exact: true })).toHaveAttribute("aria-current", "page");
  await nav.getByRole("link", { name: "Home", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Your files. Your tools. Your device.");
});

test("coffee support and X sponsorship links use their approved destinations, with an honest community badge", async ({ page, guard }) => {
  await page.goto("/");
  await expect(page.getByText("Free for everyone", { exact: true })).toBeVisible();
  await expect(page.getByText(/4,000,000|million users/i)).toHaveCount(0);
  const support = page.getByRole("link", { name: "Buy me a coffee", exact: true });
  await expect(support).toHaveCount(2);
  const sponsor = page.getByRole("link", { name: "Sponsor this space — DM me on X", exact: true });
  await expect(sponsor).toHaveAttribute("href", profile);
  for (const link of await support.all()) await expect(link).toHaveAttribute("href", "https://buymeacoffee.com/madhubabu");
  for (const link of [...await support.all(), sponsor]) {
    await expect(link).toHaveAttribute("target", "_blank");
    await expect(link).toHaveAttribute("rel", "noopener noreferrer");
  }
  await expect(page.getByText("No sponsors yet.", { exact: false }).first()).toBeVisible();
  await expectAccessible(page);
  expect(guard.requests.some((url) => ["x.com", "buymeacoffee.com"].includes(new URL(url).hostname))).toBe(false);
  await page.goto("/merge-pdf");
  await expect(page.getByRole("heading", { name: "Sponsored by", exact: true })).toHaveCount(0);
});

test("compact language selection and bottom navigation fit 320 px in dark Arabic", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 844 });
  await page.addInitScript(() => localStorage.setItem("vite-ui-theme", "dark"));
  await page.goto("/");
  await expect(page.locator("html")).toHaveClass(/dark/);
  const language = page.getByRole("combobox", { name: "Language", exact: true });
  await expect(language.locator("option")).toHaveText(["English", "తెలుగు", "हिन्दी", "Español", "العربية"]);
  await language.selectOption("ar");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.getByRole("combobox", { name: "اللغة", exact: true }).locator("..").locator('[aria-hidden][lang="en"]')).toHaveText("AR");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  const nav = page.getByRole("navigation", { name: "التنقل السريع", exact: true }).filter({ visible: true });
  await expect(nav).toBeVisible();
  for (const action of await nav.getByRole("link").all()) {
    const box = (await action.boundingBox())!;
    expect(box.width).toBeGreaterThanOrEqual(44);
    expect(box.height).toBeGreaterThanOrEqual(44);
  }
  await expectAccessible(page);
});

test.describe("Responsive footer", () => {
  // On the first resize WebKit can keep the shorter device viewport even when
  // innerHeight changes. Start at the full height and verify each visible size.
  const initial = { width: 390, height: 844 };
  test.use({ viewport: initial, screen: initial });

  test("phone navigation leaves no exposed strip below it and page-end actions stay reachable", async ({ page, baseURL, browserName }) => {
    const linkKey = await linkTabKey(page, browserName);
    await page.goto("/");
    const nav = page.getByRole("navigation", { name: "Quick navigation", exact: true }).filter({ visible: true });
    const sponsor = page.getByRole("link", { name: "Sponsor this space — DM me on X", exact: true });
    const clearData = page.getByRole("contentinfo").getByRole("button", { name: "Clear all site data", exact: true });
    // Only the production footer includes the keyboard-accessible visitor privacy link.
    const visitor = baseURL === productionOrigin
      ? page.getByRole("contentinfo").locator('a[href="/privacy#visitor-count"]')
      : undefined;
    if (visitor) await expect(visitor).toBeVisible({ timeout: 10_000 });
    // Changing visible heights covers expanded/collapsed browser space, not native Safari chrome.
    for (const viewport of [initial, { width: 390, height: 500 }, { width: 844, height: 390 }, { width: 320, height: 568 }]) {
      await page.setViewportSize(viewport);
      await expect.poll(() => page.evaluate(() => ({
        width: window.visualViewport?.width,
        height: window.visualViewport?.height,
      }))).toEqual(viewport);
      await expect(nav).toBeVisible();
      const bar = (await nav.boundingBox())!;
      expect(bar.x).toBe(0);
      expect(bar.width).toBe(viewport.width);
      expect(bar.y + bar.height).toBe(viewport.height);
      await sponsor.scrollIntoViewIfNeeded();
      await sponsor.click({ trial: true });
      await page.evaluate(() => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: "instant" }));
      const footerAction = (await clearData.boundingBox())!;
      expect(footerAction.y).toBeGreaterThanOrEqual(0);
      expect(footerAction.y + footerAction.height).toBeLessThanOrEqual(bar.y);
      await clearData.focus();
      await page.keyboard.press(linkKey);
      if (visitor) {
        await expect(visitor).toBeFocused();
        const counter = (await visitor.boundingBox())!;
        expect(counter.y).toBeGreaterThanOrEqual(0);
        expect(counter.y + counter.height).toBeLessThanOrEqual(bar.y);
        await page.keyboard.press(linkKey);
      }
      await expect(nav.getByRole("link", { name: "Home", exact: true })).toBeFocused();
    }
  });
});
