import { expect, expectAccessible, test } from "./fixtures";

// Owner-approved sponsor enquiries, without invented sponsors or audience numbers.
test("the sponsorship page offers an owner-approved X enquiry without invented sponsors or audience numbers", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("contentinfo").getByRole("link", { name: "Sponsorship" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Sponsorship information" })).toBeVisible();
  await expect(page.getByText("There are no sponsors yet.", { exact: false }).first()).toBeVisible();
  await expect(page.getByRole("link", { name: "Sponsor this space — DM me on X" })).toHaveAttribute("href", "https://x.com/Madhu9603008588");
  await expect(page.getByTestId("no-contact")).toHaveCount(0);
  await expect(page.getByText("The site has no analytics, so there are no visitor numbers to share.")).toBeVisible();
  await expect(page.getByText(/\d+ free tools that run in the browser/)).toBeVisible();
  await expect(page.getByText("Sponsored", { exact: true })).toHaveCount(0);
  await expectAccessible(page);
});

test("no feedback link is shown when no feedback address is configured", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("contentinfo").getByRole("link", { name: "Send feedback" })).toHaveCount(0);
});
