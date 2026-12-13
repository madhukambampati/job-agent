import { readFile } from "node:fs/promises";
import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";

const field = (p: Page, label: string) => p.getByLabel(label, { exact: true });
const salary = (p: Page) => field(p, "Amount for Salary or stipend");
const remember = (p: Page) => p.getByLabel(/Remember this budget/);
async function saveBudget(p: Page) {
  await p.goto("/budget-planner");
  await salary(p).fill("3333.33");
  await field(p, "Amount for Rent").fill("1234");
  await remember(p).check();
}

test("clearing site data revokes saving in an already open budget tab", async ({ page, context }) => {
  await saveBudget(page);
  const settings = await context.newPage();
  await settings.goto("/settings");
  settings.once("dialog", d => void d.accept());
  const loaded = settings.waitForEvent("load");
  await settings.getByRole("main").getByRole("button", { name: "Clear all site data" }).click();
  await loaded;
  await expect(remember(page)).not.toBeChecked();
  await expect(salary(page)).toHaveValue("");
  await field(page, "Amount for Groceries").fill("250");
  await settings.getByLabel(/Protect the backup/).uncheck();
  const download = settings.waitForEvent("download");
  await settings.getByRole("button", { name: "Download backup" }).click();
  const backup = JSON.parse(await readFile((await (await download).path())!, "utf8"));
  expect(Object.keys(backup.data.localStorage).filter(k => k.startsWith("finance.budget."))).toEqual([]);
});

test("editing a second budget line in another tab preserves both changes", async ({ page, context }) => {
  await saveBudget(page);
  const other = await context.newPage();
  await other.goto("/budget-planner");
  await salary(other).fill("4444.44");
  await field(page, "Amount for Groceries").fill("210");
  await other.reload();
  await expect(salary(other)).toHaveValue("4,444.44");
  await expect(other.getByRole("region", { name: "Budget totals" })).toContainText("3,000.44");
});

test("the remembered budget keeps its currency precision until opt-out", async ({ page }) => {
  await page.goto("/budget-planner");
  const currency = page.getByRole("combobox", { name: "Display currency" });
  await currency.selectOption("KWD");
  await salary(page).fill("100.001");
  await field(page, "Amount for Rent").fill("99.995");
  await remember(page).check();
  await page.reload();
  await expect(currency).toHaveValue("KWD");
  await expect(page.getByRole("region", { name: "Budget totals" })).toContainText("0.006");
  await currency.selectOption("JPY");
  await page.reload();
  await expect(currency).toHaveValue("JPY");
  await remember(page).uncheck();
  await page.reload();
  await expect(salary(page)).toHaveValue("");
  await expect(currency).toHaveValue("");
});

test("the first instalment agrees with the schedule when a large extra payment clears the loan", async ({ page }) => {
  await page.goto("/emi-calculator");
  await field(page, "Loan amount").fill("1000");
  await field(page, "Interest rate (per year)").fill("12");
  await field(page, "Term (years)").fill("1");
  await field(page, "Extra payment each month (optional)").fill("1000");
  await expect(page.getByRole("region", { name: "Loan results" }).locator("dd").first()).toHaveText("1,010.00");
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download CSV" }).click();
  const rows = (await readFile((await (await download).path())!, "utf8")).trim().split("\n");
  expect(rows.slice(1)).toEqual(["1,1010.00,10.00,1000.00,0.00"]);
});

test("using the quoted deposit reaches the goal on time", async ({ page }) => {
  await page.goto("/savings-planner");
  await field(page, "Goal amount").fill("1000");
  await field(page, "Months to reach it").fill("3");
  const quote = page.getByRole("region", { name: "Monthly saving needed" }).locator("dd").first();
  await expect(quote).toHaveText("333.34");
  await field(page, "Or: I can save this much each month").fill(await quote.innerText());
  await expect(page.getByRole("region", { name: "Time to goal" })).toContainText("reach the goal in 3 months");
});

test("the tip and bill tools both round half cents up", async ({ page }) => {
  await page.goto("/bill-splitter");
  await field(page, "Bill total").fill("35.50");
  await field(page, "Tip or service charge").fill("15");
  await expect(page.getByText("Total with tip: 40.83")).toBeVisible();
  await expect(field(page, "Person 1 pays")).toHaveText("13.61");
  await page.goto("/tip-calculator");
  await field(page, "Bill").fill("35.50");
  await field(page, "Tip %").fill("15");
  await field(page, "People").fill("3");
  await expect(page.getByText("40.83", { exact: true })).toBeVisible();
});

test("five shared expenses settle in three payments in both the UI and CSV", async ({ page }) => {
  await page.goto("/bill-splitter");
  await field(page, "Shared expenses (who paid, who owes)").check();
  for (const name of ["Person 4", "Person 5"]) {
    await field(page, "New person").fill(name);
    await page.getByRole("button", { name: "Add person" }).click();
  }
  for (const [index, amount] of ["16", "14", "14", "2", "4"].entries()) {
    await page.getByRole("button", { name: "Add expense" }).click();
    const form = page.getByRole("form", { name: "New expense" });
    await form.getByLabel("Description").fill(`Item ${index + 1}`);
    await form.getByLabel(/^Amount/).fill(amount);
    await form.getByLabel("Paid by").selectOption({ label: `Person ${index + 1}` });
    await form.getByRole("button", { name: "Add", exact: true }).click();
  }
  const items = page.getByRole("list", { name: "Settle up" }).getByRole("listitem");
  await expect(items).toHaveText([
    /Person 5 pays Person 1\s*\$6\.00/,
    /Person 4 pays Person 2\s*\$4\.00/,
    /Person 4 pays Person 3\s*\$4\.00/,
  ]);
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download CSV" }).click();
  const csv = await readFile((await (await download).path())!, "utf8");
  expect(csv.trim().split('"From","To","Amount"\n').at(-1)).toBe([
    '"Person 5","Person 1","6.00"',
    '"Person 4","Person 2","4.00"',
    '"Person 4","Person 3","4.00"',
  ].join("\n"));
});
