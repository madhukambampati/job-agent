import { expect, expectAccessible, test } from "./fixtures";

// Phase 20 (D-121): sponsorship information without invented sponsors or numbers; feedback only
// when the owner configures an address (this build sets none).
test("the sponsorship page lists no sponsors or audience numbers, and says contact details aren't published", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("contentinfo").getByRole("link", { name: "Sponsorship" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Sponsorship information" })).toBeVisible();
  await expect(page.getByText("There are no sponsors yet.", { exact: false }).first()).toBeVisible();
  await expect(page.getByTestId("no-contact")).toBeVisible();
  await expect(page.getByText("The site has no analytics, so there are no visitor numbers to share.")).toBeVisible();
  await expect(page.getByText(/\d+ free tools that run in the browser/)).toBeVisible();
  await expect(page.getByText("Sponsored", { exact: true })).toHaveCount(0);
  await expectAccessible(page);
});

test("no feedback link is shown when no feedback address is configured", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("contentinfo").getByRole("link", { name: "Send feedback" })).toHaveCount(0);
});
