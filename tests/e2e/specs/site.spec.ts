import { expect, expectAccessible, test } from "./fixtures";

test.describe("site", () => {
  test("unknown addresses show a not-found page inside the site", async ({ page }) => {
    await page.goto("/no-such-page");
    await expect(page.getByRole("heading", { level: 1, name: "Page not found" })).toBeVisible();
    await expect(page.getByRole("navigation", { name: "Main" })).toBeVisible();
    await page.getByRole("link", { name: "Go to all tools" }).click();
    await expect(page).toHaveURL(/\/$/);
  });

  test("not-found page is accessible", async ({ page }) => {
    await page.goto("/no-such-page");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expectAccessible(page);
  });
});
