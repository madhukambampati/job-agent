import { techVisualLive } from "../../../apps/web/src/lib/products";
import { expect, test } from "./fixtures";

test.skip(!techVisualLive, "TechVisual is pending in this build.");

test("TechVisual lesson links cover their headings and open from the center", async ({ page, isMobile }) => {
  await page.setViewportSize({ width: isMobile ? 390 : 1348, height: 844 });
  for (const id of ["web-request", "load-balancing", "tokenization"]) {
    await page.goto("/techvisual");
    const path = `/techvisual/${id}`;
    const link = page.getByRole("list", { name: "Labs" }).locator(`h2 > a[href="${path}"]`);
    await expect(link).toHaveCSS("display", "block");
    const title = await link.innerText();
    const heading = page.getByRole("heading", { level: 2, name: title, exact: true });
    await page.evaluate(() => document.fonts.ready);
    await heading.evaluate(el => el.scrollIntoView({ block: "center", behavior: "instant" }));
    const box = await heading.boundingBox();
    if (!box) throw new Error(`Missing heading for ${id}`);
    expect(await link.boundingBox()).toEqual(box);

    // A link locator can target the first line, missing the gap between wrapped lines.
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await expect(page).toHaveURL(path);
    await expect(page.getByRole("heading", { level: 1, name: title, exact: true })).toBeVisible();
  }
});
