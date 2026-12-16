import { careerKitLive } from "../../../apps/web/src/lib/products";
import { expect, expectAccessible, test } from "./fixtures";

test.skip(!careerKitLive, "CareerKit is pending in this build.");

const NORTHGATE = /Northgate \(fictional sample\)/;
const TIDEPOOL = /Tidepool \(fictional sample\)/;

test.describe("CareerKit", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/careers?view=find");
    await page.getByLabel("Show fictional sample listings (not real jobs)").check();
  });

  test("sponsorship is read from the posting and quoted; relocation is not sponsorship", async ({ page }) => {
    const northgate = page.locator("article").filter({ hasText: NORTHGATE });
    await expect(northgate).toContainText("Visa: says no sponsorship");
    await expect(northgate).toContainText("Posting says: “We are not able to offer visa sponsorship for this role.”");
    await expect(page.locator("article").filter({ hasText: TIDEPOOL })).toContainText("Visa: says sponsorship is offered");
    // QA audit: a posting that says nothing is labelled unknown, never left blank.
    await expect(page.locator("article").filter({ hasText: /Maplewave/ }).first()).toContainText("Visa: sponsorship unknown (the posting doesn't say)");

    await page.locator("#job-preferences > summary").click();
    await page.getByLabel("Visa sponsorship").selectOption("hide-unavailable");
    await expect(page.getByText(NORTHGATE)).toHaveCount(0);
    await expect(page.getByText(/Maplewave \(fictional sample\)/).first()).toBeVisible();
    await page.getByLabel("Visa sponsorship").selectOption("offered");
    await expect(page.locator("article")).toHaveCount(1);
    await expect(page.getByText(TIDEPOOL).first()).toBeVisible();
    await page.getByRole("button", { name: "Remove Sponsorship offered filter" }).click();
    await expect(page.getByText(NORTHGATE).first()).toBeVisible();
    await expectAccessible(page);
  });

  test("scores are labelled as an estimated match", async ({ page }) => {
    await page.getByRole("button", { name: "Try a sample resume" }).click();
    await expect(page.getByRole("img", { name: /^Estimated match \d+ out of 100$/ }).first()).toBeVisible();
  });

  test("the resume keeps its document headings and the cover note keeps plain paragraphs", async ({ page }) => {
    await page.getByRole("button", { name: "Try a sample resume" }).click();
    await page.getByRole("button", { name: "Tailor application" }).first().click();
    const resume = page.getByLabel("Tailored resume preview", { exact: true });
    const note = page.getByLabel("Cover note preview", { exact: true });
    await expect(resume.getByRole("heading").first()).toBeVisible();
    await expect(note.locator("p").first()).toBeVisible();
    await expect(note.getByRole("heading")).toHaveCount(0);
  });
});

test("the Careers country follows the site country until changed", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("ui.country", "GB"));
  await page.goto("/careers?view=find");
  await page.getByLabel("Show fictional sample listings (not real jobs)").check();
  await expect(page.getByText(NORTHGATE).first()).toBeVisible();
  await expect(page.getByText(/Maplewave \(fictional sample\)/)).toHaveCount(0);
  await page.locator("#job-preferences > summary").click();
  await expect(page.getByLabel("Job country")).toHaveValue("UK");
  await expect(page.getByText("From your country setting.")).toBeVisible();
  await page.getByLabel("Job country").selectOption("");
  await expect(page.getByText(/Maplewave \(fictional sample\)/).first()).toBeVisible();
});
