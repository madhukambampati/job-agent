import rows from "../../../scripts/i18n/tool-phrases.json" with { type: "json" };
import { expect, expectAccessible, test } from "./fixtures";

for (const [i, locale] of ["en","te","hi","es","ar"].entries()) {
  const tx = (key: string) => rows.find(row => row[0] === key)?.[i] ?? key;
  test(`Localized timeline ${locale}`, async ({ page }) => {
    await page.addInitScript(l => localStorage.setItem("ui.locale", l), locale);
    const button = (key: string) => page.getByRole("button", { name: tx(key), exact: true });
    await page.goto("/video-studio");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(tx("Video Studio"));
    await expect(page.getByRole("link", { name: tx("Trim"), exact: true })).toHaveAttribute("href", "/trim-video");
    await button("Add text").click();
    await page.getByRole("tab", { name: tx("Export"), exact: true }).click();
    await expect(button("Export video")).toBeVisible();
    await expect(page.getByText(tx("No unmuted clips contain an audio track. This export will have no sound."))).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await expectAccessible(page);
  });
}
