import { registry } from "../../../apps/web/src/lib/registry";
import { expect, expectAccessible, test } from "./fixtures";

test("discovery motion pauses for hover, focus, explicit controls and offscreen content", async ({ page }, info) => {
  await page.goto("/");
  const root = page.getByRole("region", { name: "Discover what you can do", exact: true });
  await expect(root).toContainText(registry.filter(x => x.status === "available" && !x.variantOf).length + " available tools");
  const row = root.locator(".marquee-row").first(), track = row.locator(".marquee-track");
  await row.scrollIntoViewIfNeeded(); await page.mouse.move(1, 1);
  const state = () => track.evaluate(el => el.getAnimations()[0]?.playState);
  await expect.poll(state).toBe("running");
  const details = await track.evaluate(el => el.getAnimations()[0]!.effect!.getTiming());
  expect(Number(details.duration)).toBeGreaterThanOrEqual(28_000); expect(Number(details.duration)).toBeLessThanOrEqual(34_000);
  await row.hover(); await expect.poll(state).toBe("paused");
  await page.mouse.move(1, 1);
  const first = row.locator(".marquee-group:not(.marquee-copy) a").first();
  await first.focus();
  await expect(row).toHaveAttribute("data-keyboard", "true");
  const box = (await first.boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(0); expect(box.x + box.width).toBeLessThanOrEqual((await page.viewportSize())!.width);
  await expectAccessible(page);
  await first.evaluate(el => el.blur());
  const pause = root.getByRole("button", { name: "Pause motion", exact: true });
  if (info.project.name.startsWith("mobile")) await pause.tap(); else await pause.click();
  await expect(root).toHaveAttribute("data-paused", "true");
  await expect.poll(state).toBe("paused");
  const resume = root.getByRole("button", { name: "Resume motion", exact: true });
  if (info.project.name.startsWith("mobile")) await resume.tap(); else await resume.click();
  await root.getByRole("button", { name: "Pause motion", exact: true }).evaluate(el => el.blur()); await row.scrollIntoViewIfNeeded(); await page.mouse.move(1, 1);
  await expect(root).toHaveAttribute("data-paused", "false"); await expect.poll(state).toBe("running");
  if (info.project.name.startsWith("mobile")) {
    await row.tap({ position: { x: 2, y: 2 } });
    await expect(root).toHaveAttribute("data-paused", "true");
    await expect.poll(() => track.evaluate(el => el.getAnimations().some(a => a.playState === "running"))).toBe(false);
    await root.getByRole("button", { name: "Resume motion", exact: true }).tap();
    await root.getByRole("button", { name: "Pause motion", exact: true }).evaluate(el => el.blur());
    await expect(root).toHaveAttribute("data-paused", "false");
  }
  // A compact home can fit the headline and both rows in one viewport.
  // Scroll past discovery and verify geometry independently of the observer.
  await page.locator("footer").last().scrollIntoViewIfNeeded();
  await expect(row).not.toBeInViewport();
  await expect(row).toHaveAttribute("data-visible", "false");
  await expect.poll(() => track.evaluate(el => el.getAnimations().some(a => a.playState === "running"))).toBe(false);
  for (const anchor of await root.locator(".marquee-copy a").all()) await expect(anchor).toHaveAttribute("tabindex", "-1");
});

test("mini-demos have at most two loops and reduced motion keeps real static links", async ({ page }) => {
  await page.goto("/");
  const root = page.getByRole("region", { name: "Discover what you can do", exact: true });
  await root.locator("summary").click();
  const demos = root.locator(".demo-art"); await expect(demos).toHaveCount(8);
  await demos.first().scrollIntoViewIfNeeded(); await page.mouse.move(1, 1);
  const timings = await demos.first().evaluate(el => el.getAnimations({ subtree: true }).map(a => a.effect!.getTiming().iterations));
  expect(timings.length).toBeGreaterThan(0); expect(timings.every(n => Number(n) <= 2)).toBe(true);
  await expect.poll(() => demos.first().evaluate(el => el.getAnimations({ subtree: true }).every(a => a.playState === "finished")), { timeout: 10_000 }).toBe(true);
  await expect(demos.first().locator(".demo-output")).toHaveCSS("opacity", "1");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(root).toHaveAttribute("data-reduced", "true");
  expect(await root.evaluate(el => el.getAnimations({ subtree: true }).filter(a => a.playState === "running").length)).toBe(0);
  await expect(root.locator(".marquee-copy").first()).toBeHidden();
  await expect(root.locator('a[href="/merge-pdf"]').first()).toBeVisible();
  await expect(root).toContainText(registry.filter(x => x.status === "available" && !x.variantOf).length + " available tools");
  await expectAccessible(page);
});

test("a hidden-tab event pauses discovery without changing files or user preferences", async ({ page }) => {
  await page.goto("/");
  const root = page.locator(".motion-discovery"); await expect(root).toBeVisible();
  // Explicitly simulate the platform visibility property; this is not a physical-device test.
  await page.evaluate(() => { Object.defineProperty(document, "hidden", { configurable: true, value: true }); document.dispatchEvent(new Event("visibilitychange")); });
  await expect(root).toHaveAttribute("data-hidden", "true");
  expect(await root.evaluate(el => el.getAnimations({ subtree: true }).filter(a => a.playState === "running").length)).toBe(0);
  await page.evaluate(() => { delete (document as unknown as { hidden?: boolean }).hidden; document.dispatchEvent(new Event("visibilitychange")); });
  await expect(root).toHaveAttribute("data-hidden", "false");
  expect(await page.evaluate(() => localStorage.getItem("site.recent"))).toBeNull();
});
