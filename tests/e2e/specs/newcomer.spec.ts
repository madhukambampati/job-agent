import { readFile } from "node:fs/promises";
import { expect, expectAccessible, test } from "./fixtures";

test.describe("Newcomer Hub (Canada)", () => {
  test("pages load and pass accessibility checks", async ({ page }) => {
    for (const r of ["/newcomer-canada", "/settlement-planner", "/work-hours-tracker", "/scam-awareness"]) {
      await page.goto(r);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await expectAccessible(page);
    }
  });

  test("hub filters official resources by province and remembers it; Job Bank link uses only the keyword", async ({ page }) => {
    await page.goto("/newcomer-canada");
    const items = page.getByRole("list", { name: "Resources" }).getByRole("listitem");
    await expect(items.first()).toBeVisible();
    const total = await items.count();
    await page.getByLabel("Province").selectOption("BC");
    await page.getByLabel("Topic").selectOption("housing");
    await expect(items).toHaveCount(2);
    await expect(items.getByRole("link", { name: /Residential tenancies/ })).toHaveAttribute("href", "https://www2.gov.bc.ca/gov/content/housing-tenancy/residential-tenancies");
    await expect(items.filter({ hasText: "Landlord and Tenant Board" })).toHaveCount(0);
    for (const link of await page.getByRole("list", { name: "Resources" }).getByRole("link").all()) await expect(link).toHaveAttribute("href", /^https:\/\//);
    await page.reload();
    await expect(page.getByLabel("Province")).toHaveValue("BC");
    await page.getByLabel("Topic").selectOption("all");
    await page.getByLabel("Province").selectOption("all");
    await expect(items).toHaveCount(total);
    await expect(page.getByText(/sends your keywords/)).toBeVisible();
    await expect(page.getByRole("link", { name: /Search Job Bank/ })).toHaveAttribute("rel", /noreferrer/);
    await page.getByLabel("Job keywords").fill("barista");
    await expect(page.getByRole("link", { name: /Search Job Bank/ })).toHaveAttribute("href", "https://www.jobbank.gc.ca/jobsearch/jobsearch?searchstring=barista");
  });

  test("settlement checklist: student steps, progress, opt-in saving", async ({ page }) => {
    await page.goto("/settlement-planner");
    await expect(page.getByLabel("Check the rules on how many hours you may work")).toHaveCount(0);
    await page.getByLabel(/I'm an international student/).check();
    await expect(page.getByLabel("Check the rules on how many hours you may work")).toBeVisible();
    await page.getByLabel("Apply for your Social Insurance Number (SIN)").check();
    await expect(page.getByText(/^1 of \d+ done$/)).toBeVisible();
    await page.reload();
    await expect(page.getByText(/^0 of \d+ done$/)).toBeVisible(); // not remembered without opt-in
    await page.getByLabel(/Remember my progress/).check();
    await page.getByLabel("Open a bank account").check();
    await page.reload();
    await expect(page.getByLabel("Open a bank account")).toBeChecked();
    await page.getByLabel(/Remember my progress/).uncheck();
    expect(await page.evaluate(() => localStorage.getItem("newcomer.plan.done"))).toBeNull();
  });

  test("work hours: weekly totals, limit, breaks, outside-Canada work and CSV", async ({ page }) => {
    await page.goto("/work-hours-tracker");
    await expect(page.getByText(/up to 24 hours per week/)).toBeVisible();
    const add = async (date: string, hours: string, outside = false) => {
      await page.getByLabel("Date", { exact: true }).fill(date);
      await page.getByLabel("Hours worked").fill(hours);
      if (outside) await page.getByLabel(/Remote work for an employer outside Canada/).check();
      await page.getByRole("button", { name: "Add shift" }).click();
      if (outside) await page.getByLabel(/Remote work for an employer outside Canada/).uncheck();
    };
    await add("2026-11-30", "10");
    await add("2026-12-01", "10");
    await add("2026-12-02", "6");
    await add("2026-12-03", "8", true);
    const weeks = page.getByRole("list", { name: "Weeks" }).getByRole("listitem");
    await expect(weeks).toHaveCount(1);
    await expect(weeks.first()).toContainText("Over your limit");
    await expect(weeks.first()).toContainText("Counted: 26 h of 24 h");
    await expect(weeks.first()).toContainText("employer outside Canada: 8 h");
    await page.getByLabel("Weekly limit during term").fill("30");
    await expect(weeks.first()).toContainText("Within your limit");
    await page.getByLabel("Weekly limit during term").fill("abc");
    await expect(page.getByText("Enter a number, for example 1200 or 12.5.")).toBeVisible();
    await page.getByLabel("Weekly limit during term").fill("24");
    await page.getByLabel("Break name").fill("Winter break");
    await page.getByLabel("First day").fill("2026-12-19");
    await page.getByLabel("Last day").fill("2027-01-04");
    await page.getByRole("button", { name: "Add break" }).click();
    await add("2026-12-22", "20");
    await expect(weeks.first()).toContainText("Scheduled break: no weekly limit");
    await expect(weeks.first()).toContainText("on break days: 20 h");
    const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download CSV" }).click()]);
    const csv = await readFile((await dl.path())!, "utf8");
    expect(csv.split("\n")).toHaveLength(6);
    expect(csv).toContain('"2026-12-03","8","","yes"');
    await expectAccessible(page);
    // Not saved without opt-in.
    expect(await page.evaluate(() => localStorage.getItem("newcomer.hours.shifts"))).toBeNull();
  });

  test("scam self-check escalates and links to official reporting", async ({ page }) => {
    await page.goto("/scam-awareness");
    await expect(page.getByRole("status")).toContainText("None of these signs ticked");
    await page.getByLabel(/deposit before you or someone you trust has seen/).check();
    await expect(page.getByRole("status")).toContainText("One warning sign");
    await page.getByLabel(/gift card, cryptocurrency or a money-transfer/).check();
    await expect(page.getByRole("status")).toContainText("Several warning signs");
    await page.getByLabel("A job offer").check();
    await expect(page.getByRole("status")).toContainText("None of these signs ticked");
    await expect(page.getByRole("link", { name: /Canadian Anti-Fraud Centre/ })).toHaveAttribute("href", "https://antifraudcentre-centreantifraude.ca/index-eng.htm");
  });
});

test.describe("Newcomer guides: United Kingdom and Australia", () => {
  test("pages load, filter by region, link only to official https pages and pass accessibility checks", async ({ page }) => {
    await page.goto("/newcomer-uk");
    await expect(page.getByRole("heading", { level: 1, name: "Newcomer Hub: United Kingdom" })).toBeVisible();
    const items = page.getByRole("list", { name: "Resources" }).getByRole("listitem");
    await expect(items).toHaveCount(9);
    await expect(page.getByText(/share code or your original immigration documents/).first()).toBeVisible();
    await expect(items.getByRole("link", { name: /Report Fraud/ })).toHaveAttribute("href", "https://www.reportfraud.police.uk/reporting-a-fraud/");
    await expect(items.filter({hasText:"Report Fraud"})).toContainText("Police Scotland on 101");
    await expectAccessible(page);

    await page.goto("/newcomer-australia");
    // QA audit: All, then NSW, then Victoria used to show nothing until a reload.
    await page.getByLabel("State").selectOption("all");
    await page.getByLabel("State").selectOption("NSW");
    await expect(items.filter({ hasText: "Consumer Affairs Victoria" })).toHaveCount(0);
    await page.getByLabel("State").selectOption("VIC");
    await expect(items.filter({ hasText: "Consumer Affairs Victoria" })).toHaveCount(1);
    await expect(items.filter({ hasText: "NSW Fair Trading" })).toHaveCount(0);
    await expect(items).not.toHaveCount(0);
    await page.getByLabel("State").selectOption("NSW");
    await page.getByLabel("Topic").selectOption("housing");
    await expect(items).toHaveCount(1);
    await expect(items.getByRole("link", { name: /Renting a place to live/ })).toHaveAttribute("href", "https://www.nsw.gov.au/housing-and-construction/renting-a-place-to-live");
    await page.reload();
    await expect(page.getByLabel("State")).toHaveValue("NSW");
    await page.getByLabel("Topic").selectOption("all");
    for (const link of await page.getByRole("list", { name: "Resources" }).getByRole("link").all()) await expect(link).toHaveAttribute("href", /^https:\/\//);
    await expect(page.getByRole("link", { name: /Open Workforce Australia/ })).toHaveAttribute("href", "https://www.workforceaustralia.gov.au/individuals/jobs/search");
    await expectAccessible(page);
  });
});

