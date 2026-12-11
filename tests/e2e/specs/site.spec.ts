import { expect, expectAccessible, test } from "./fixtures";

test.describe("site", () => {
  test("unknown addresses show a not-found page inside the site", async ({ page, baseURL, guard }) => {
    guard.expectedNotFound.add(new URL("/no-such-page", baseURL).href);
    const response = await page.goto("/no-such-page");
    if (new URL(baseURL!).protocol === "https:") expect(response?.status()).toBe(404);
    await expect(page.getByRole("heading", { level: 1, name: "Page not found" })).toBeVisible();
    await expect(page).toHaveTitle(/^Page not found · /);
    await expect(page.getByRole("banner")).toBeVisible();
    await page.getByRole("link", { name: "Go to all tools" }).click();
    await expect(page).toHaveURL(/\/$/);
  });

  test("not-found page is accessible", async ({ page, baseURL, guard }) => {
    guard.expectedNotFound.add(new URL("/no-such-page", baseURL).href);
    await page.goto("/no-such-page");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expectAccessible(page);
  });

  test("the home page links to AppDoctor in a new tab", async ({ page }) => {
    await page.goto("/");
    const link = page.getByRole("link", { name: /AppDoctor/ });
    await expect(link).toHaveAttribute("href", "https://appdoctor.pages.dev");
    await expect(link).toHaveAttribute("target", "_blank");
    await expect(link).toHaveAttribute("rel", "noopener noreferrer");
  });
});
