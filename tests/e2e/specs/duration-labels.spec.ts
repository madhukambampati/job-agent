import { expect, test } from "./fixtures";

test("date results use the right unit for each age, total and birthday countdown", async ({ page }) => {
  await page.goto("/date-calculator");
  const age = page.getByRole("region", { name: "Age", exact: true });
  const birth = age.getByLabel("Date of birth");
  const asOf = age.getByLabel("Age on");

  await birth.fill("2000-02-29");
  await asOf.fill("2024-02-28");
  await expect(age).toContainText("Next birthday in 1 day (turning 24, a Thursday).");
  await asOf.fill("2024-02-29");
  await expect(age).toContainText("Birthday today: turning 24.");

  await birth.fill("2023-01-01");
  await asOf.fill("2023-01-02");
  await expect(age).toContainText("0 years, 0 months, 1 day");
  await expect(age).toContainText("0 months · 0 weeks · 1 day.");
  await asOf.fill("2023-01-08");
  await expect(age).toContainText("0 months · 1 week · 7 days.");
  await asOf.fill("2023-02-01");
  await expect(age).toContainText("1 month · 4 weeks · 31 days.");
  await asOf.fill("2024-02-02");
  await expect(age).toContainText("1 year, 1 month, 1 day");
});

test("elapsed days and inclusive weekdays have independent singular and plural labels", async ({ page }) => {
  await page.goto("/date-calculator");
  const span = page.getByRole("region", { name: "Between two dates" });
  const end = span.getByLabel("End date");
  await span.getByLabel("Start date").fill("2026-03-08");
  await end.fill("2026-03-09");
  await expect(span).toContainText("1 day (0 years, 0 months, 1 day) · 1 weekday (");
  await end.fill("2026-03-10");
  await expect(span).toContainText("2 days (0 years, 0 months, 2 days) · 2 weekdays (");
  await end.fill("2026-03-08");
  await expect(span).toContainText("0 days (0 years, 0 months, 0 days) · 0 weekdays (");
});

test("savings labels match the quoted term, total months and years and months remaining", async ({ page }) => {
  await page.goto("/savings-planner");
  const term = page.getByLabel("Months to reach it");
  const quote = page.getByRole("region", { name: "Monthly saving needed" });
  const deposit = page.getByLabel("Or: I can save this much each month");
  const time = page.getByRole("region", { name: "Time to goal" });
  await page.getByLabel("Goal amount").fill("1000");
  await term.fill("12");
  await expect(quote).toContainText("83.34");
  await deposit.fill("83.34");
  await expect(time).toContainText("12 months (1 year 0 months).");
  await deposit.fill("80");
  await expect(time).toContainText("13 months (1 year 1 month).");
  await term.fill("1");
  await expect(quote.getByText("1 month", { exact: true })).toBeVisible();
  await deposit.fill("1000");
  await expect(time).toContainText("1 month (0 years 1 month).");
});
