import { expect, expectAccessible, test } from "./fixtures";

test("premium theme uses accessible semantic foreground and control pairs in both modes", async ({ page }, testInfo) => {
  await page.goto("/settings");
  for (const dark of [false, true]) {
    const ratios = await page.evaluate((dark) => {
      document.documentElement.classList.toggle("dark", dark);
      const css = getComputedStyle(document.documentElement);
      const luminance = (value: string) => {
        const raw = value.trim().replace("#", "");
        const hex = raw.length === 3 ? [...raw].map(c => c + c).join("") : raw;
        const channels = [0, 2, 4].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(c => c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
        return channels[0]! * 0.2126 + channels[1]! * 0.7152 + channels[2]! * 0.0722;
      };
      const pairs = [
        ["foreground", "background", 4.5], ["muted-foreground", "background", 4.5], ["muted-foreground", "card", 4.5],
        ["primary-foreground", "primary", 4.5], ["primary-foreground", "primary-hover", 4.5],
        ["accent-foreground", "accent", 4.5], ["success-foreground", "success", 4.5],
        ["destructive-foreground", "destructive", 4.5], ["warning-foreground", "warning", 4.5],
        ["sidebar-foreground", "sidebar", 4.5], ["ring", "background", 3], ["input", "card", 3],
      ] as const;
      return pairs.map(([fg, bg, required]) => {
        const a = luminance(css.getPropertyValue(`--${fg}`)), b = luminance(css.getPropertyValue(`--${bg}`));
        return { fg, bg, required, ratio: (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05) };
      });
    }, dark);
    for (const { fg, bg, required, ratio } of ratios) expect(ratio, `${dark ? "dark" : "light"} ${fg} on ${bg}`).toBeGreaterThanOrEqual(required);
    await testInfo.attach(dark ? "dark-contrast" : "light-contrast", { body: JSON.stringify(ratios, null, 2), contentType: "application/json" });
    await expectAccessible(page);
  }
});

test("premium shared surfaces fit the requested viewport range and reduced-motion mode", async ({ page }) => {
  test.setTimeout(120_000);
  await page.emulateMedia({ reducedMotion: "reduce" });
  for (const width of [320, 375, 390, 430, 768, 1024, 1280, 1440, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    for (const route of ["/", "/tools", "/settings", "/compress-pdf", "/add-text-to-image"]) {
      await page.goto(route);
      await expect(page.locator("#main h1").first()).toBeVisible();
      await page.evaluate(() => document.fonts.ready.then(() => true));
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${route} at ${width}px`).toBe(true);
      expect(await page.evaluate(() => document.getAnimations().filter(a => a.playState === "running").length)).toBe(0);
    }
  }
});

test("a wide tool label wraps inside the reduced-motion list on a narrow screen", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 900 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const chip = page.locator(".marquee-group a").first();
  await expect(chip).toBeVisible();
  // Stress fallback font metrics without relying on locally installed fonts.
  const widths = await chip.evaluate((link) => {
    link.textContent = "A long localized label " + "W".repeat(40);
    return [link.scrollWidth, link.clientWidth, document.documentElement.scrollWidth, window.innerWidth];
  });
  expect(widths[0]).toBeLessThanOrEqual(widths[1]!);
  expect(widths[2]).toBeLessThanOrEqual(widths[3]!);
});

test("wrapped shortcut links and audio track controls leave room for touch at 320px", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 844 });
  await page.goto("/base64-decode");
  const crumbs = page.getByRole("navigation", { name: "Breadcrumb" }).getByRole("link");
  await expect(crumbs).toHaveCount(3);
  for (const link of await crumbs.all()) {
    expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(24);
  }
  await crumbs.last().click();
  await expect(page).toHaveURL(/\/base64$/);

  await page.goto("/audio-studio");
  for (const name of [/ volume$/i, / pan$/i]) {
    const slider = page.getByRole("slider", { name }).first();
    await expect(slider).toBeVisible();
    expect((await slider.boundingBox())!.height).toBeGreaterThanOrEqual(24);
    const before = await slider.inputValue();
    await slider.press("ArrowLeft");
    await expect(slider).not.toHaveValue(before);
    await slider.press("ArrowRight");
    await expect(slider).toHaveValue(before);
  }
});

test("keyboard users can scroll overflowing Markdown code blocks", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 844 });
  await page.goto("/markdown-editor");
  await page.locator("#md-input").fill("~~~\n" + "example ".repeat(30) + "\n~~~");
  const code = page.locator(".md-preview pre");
  await expect(code).toHaveAttribute("tabindex", "0");
  await code.focus();
  // An instantaneous key down/up can miss a native scroll frame on WebKit.
  await page.keyboard.press("ArrowRight", { delay: 85 });
  await expect.poll(() => code.evaluate(el => el.scrollLeft)).toBeGreaterThan(0);
  await page.locator("#md-input").fill("~~~\nsmall\n~~~");
  await expect(code).toHaveText("small");
  await expect(code).not.toHaveAttribute("tabindex", "0");
});
