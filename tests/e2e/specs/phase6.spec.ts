import { readFile } from "node:fs/promises";
import type { Page } from "@playwright/test";
import { expect, expectAccessible, test } from "./fixtures";
import { expectOfflineCopy } from "./offline-ready";

const PAGES = [
  "/emi-calculator", "/interest-calculator", "/savings-planner", "/bill-splitter", "/wage-calculator", "/budget-planner",
  "/gpa-calculator", "/grade-calculator", "/attendance-calculator", "/pomodoro-timer", "/flashcards", "/citation-generator", "/student-resources",
  "/word-counter", "/text-cleaner", "/text-compare", "/date-calculator", "/percentage-calculator", "/unit-converter", "/password-generator",
];

async function fill(page: Page, label: string | RegExp, value: string) {
  const f = page.getByLabel(label, { exact: typeof label === "string" });
  await f.fill(value);
}

test("Phase 6 pages load and pass accessibility checks", async ({ page, context }) => {
  const failures: string[] = [];
  context.on("requestfailed", request => {
    if (new URL(request.url()).pathname === "/sw.js") failures.push(request.failure()?.errorText ?? "unknown");
  });
  test.setTimeout(120_000);
  for (const r of PAGES) {
    await page.goto(r);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expectAccessible(page);
  }
  // Only wait on the final page so a registration cancelled mid-sweep is observable.
  await expectOfflineCopy(page);
  await context.setOffline(true);
  try {
    expect((await page.reload())?.fromServiceWorker()).toBe(true);
    await fill(page, "Length", "24");
    await fill(page, "How many", "3");
    await page.getByRole("button", { name: "Generate" }).click();
    await expect(page.getByRole("list", { name: "Generated passwords" }).locator("code")).toHaveCount(3);
  } finally { await context.setOffline(false); }
  expect(failures).toEqual([]);
});

test.describe("finance", () => {
  test("EMI: 100,000 at 12% for 1 year, schedule to zero, CSV", async ({ page }) => {
    await page.goto("/emi-calculator");
    await fill(page, "Loan amount", "100000");
    await fill(page, "Interest rate (per year)", "12");
    await fill(page, "Term (years)", "1");
    const res = page.getByRole("region", { name: "Loan results" });
    await expect(res).toContainText("8,884.88");
    const table = page.getByRole("region", { name: "Repayment schedule table" });
    await expect(table.locator("tbody tr")).toHaveCount(12);
    await expect(table.locator("tbody tr").last()).toContainText("0.00");
    const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download CSV" }).click()]);
    const csv = await readFile((await dl.path())!, "utf8");
    expect(csv.split("\n")).toHaveLength(13);
    await fill(page, "Loan amount", "abc");
    await expect(page.getByText("Enter a number, for example 1200 or 12.5.")).toBeVisible();
    await expect(res).toHaveCount(0);
  });

  test("compound interest: 1000 at 10% yearly for 2 years = 1,210.00", async ({ page }) => {
    await page.goto("/interest-calculator");
    await fill(page, "Starting amount", "1000");
    await fill(page, "Interest rate (per year)", "10");
    await fill(page, "Years", "2");
    await page.getByLabel("Compounded").selectOption("1");
    await expect(page.getByRole("region", { name: "Growth results" })).toContainText("1,210.00");
    await page.getByLabel("Simple interest").check();
    await expect(page.getByRole("region", { name: "Simple interest results" })).toContainText("1,200.00");
  });

  test("bill splitter shares add up to the cent", async ({ page }) => {
    await page.goto("/bill-splitter");
    await fill(page, "Bill total", "100");
    await expect(page.getByLabel("Person 1 pays")).toHaveText("33.34");
    await expect(page.getByLabel("Person 3 pays")).toHaveText("33.33");
    await fill(page, "Shares for Person 1", "2");
    await expect(page.getByLabel("Person 1 pays")).toHaveText("50.00");
  });

  test("shared expenses: who paid, balances, settle up, edit, export and reopen (QA audit scenario)", async ({ page }) => {
    await page.goto("/bill-splitter");
    await page.getByLabel("Shared expenses (who paid, who owes)").check();
    for (const [i, n] of ["A", "B", "C"].entries()) await page.getByLabel(`Name of person ${i + 1}`).fill(n);
    const add = async (desc: string, amount: string, payer: string) => {
      await page.getByRole("button", { name: "Add expense" }).click();
      const form = page.getByRole("form", { name: "New expense" });
      await form.getByLabel("Description").fill(desc);
      await form.getByLabel(/^Amount/).fill(amount);
      await form.getByLabel("Paid by").selectOption({ label: payer });
      await form.getByRole("button", { name: "Add", exact: true }).click();
    };
    await add("Dinner", "90", "A");
    await add("Taxi", "30", "B");
    const settle = page.getByRole("list", { name: "Settle up" });
    await expect(settle.getByRole("listitem")).toHaveText([/C pays A \$40\.00/, /B pays A \$10\.00/]);
    await expect(page.getByRole("row", { name: /^A / })).toContainText("gets back $50.00");
    await page.getByRole("button", { name: "Record payment from C to A" }).click();
    const payment = page.getByRole("form", { name: "Record payment", exact: true });
    await payment.getByLabel(/^Payment amount/).fill("15");
    await payment.getByRole("button", { name: "Save payment record" }).click();
    await expect(page.getByRole("row", { name: /^C / })).toContainText("owes $25.00");
    await expect(page.getByRole("region", { name: "Recorded payments" })).toContainText("C paid A $15.00");
    await page.getByRole("button", { name: "Record payment from C to A" }).click();
    await payment.getByRole("button", { name: "Save payment record" }).click();
    await expect(page.getByRole("row", { name: /^C / })).toContainText("settled");
    const removePayment = page.getByRole("button", { name: "Delete payment from C to A" });
    await removePayment.first().click();
    await removePayment.first().click();
    await expect(page.getByRole("row", { name: /^C / })).toContainText("owes $40.00");

    // Edit: the taxi is split by percentages, B 50%, C 50%.
    await page.getByRole("button", { name: "Edit Taxi" }).click();
    const form = page.getByRole("form", { name: "Edit expense" });
    await form.getByLabel("Split").selectOption("percent");
    await form.getByLabel("A", { exact: true }).fill("0");
    await form.getByLabel("B", { exact: true }).fill("50");
    await form.getByLabel("C", { exact: true }).fill("40");
    await form.getByRole("button", { name: "Save changes" }).click();
    await expect(page.getByRole("alert")).toContainText("add up to 90%, not 100%");
    await form.getByLabel("C", { exact: true }).fill("50");
    await form.getByRole("button", { name: "Save changes" }).click();
    await expect(settle.getByRole("listitem")).toHaveText([/C pays A \$45\.00/, /B pays A \$15\.00/]);
    await expectAccessible(page);

    const csvDl = page.waitForEvent("download");
    await page.getByRole("button", { name: "Download CSV" }).click();
    const csv = await readFile((await (await csvDl).path())!, "utf8");
    expect(csv).toContain('"C","0.00","45.00","-45.00"');

    const jsonDl = page.waitForEvent("download");
    await page.getByRole("button", { name: "Save group file" }).click();
    const file = (await (await jsonDl).path())!;
    await page.getByRole("button", { name: "Delete Dinner" }).click();
    await expect(settle.getByRole("listitem")).toHaveText([/C pays B \$15\.00/]);
    await page.getByLabel("Open group file").setInputFiles(file);
    await expect(settle.getByRole("listitem")).toHaveCount(2);

    // Nothing is kept after a reload unless "Remember" is ticked.
    await page.reload();
    await page.getByLabel("Shared expenses (who paid, who owes)").check();
    await expect(page.getByText("No expenses yet.")).toBeVisible();
  });

  test("wage conversion and overtime", async ({ page }) => {
    await page.goto("/wage-calculator");
    await fill(page, "Pay", "20");
    await expect(page.getByRole("region", { name: "Pay in each period" })).toContainText("41,600.00");
    await fill(page, "Hours worked this week", "45");
    await expect(page.getByText(/Total 950\.00/)).toBeVisible();
  });

  test("budget is not saved unless asked", async ({ page }) => {
    await page.goto("/budget-planner");
    await fill(page, "Amount for Salary or stipend", "3000");
    await fill(page, "Amount for Rent", "1200");
    await expect(page.getByRole("region", { name: "Budget totals" })).toContainText("1,800.00");
    expect(await page.evaluate(() => localStorage.getItem("finance.budget.lines"))).toBeNull();
    await page.getByLabel(/Remember this budget/).check();
    await expect.poll(() => page.evaluate(() => localStorage.getItem("finance.budget.lines"))).toContain("3000");
    await page.getByLabel(/Remember this budget/).uncheck();
    await expect.poll(() => page.evaluate(() => localStorage.getItem("finance.budget.lines"))).toBeNull();
  });
});

test.describe("students", () => {
  test("GPA on an editable scale, and CGPA", async ({ page }) => {
    await page.goto("/gpa-calculator");
    await page.getByLabel("Grade for Course 1").selectOption("A");
    await page.getByLabel("Grade for Course 2").selectOption("B");
    await page.getByLabel("Grade for Course 3").selectOption("A");
    await expect(page.getByText(/^GPA: 3\.70/)).toBeVisible(); // (12+9+16)/10
    await fill(page, "Points for B", "2.5");
    await expect(page.getByText(/^GPA: 3\.55/)).toBeVisible();
    await expect(page.getByLabel("Start from")).toHaveValue("custom");
    await fill(page, "Term 1 GPA", "8");
    await fill(page, "Term 1 credits", "20");
    await fill(page, "Term 2 GPA", "9");
    await fill(page, "Term 2 credits", "20");
    await expect(page.getByText("CGPA: 8.50")).toBeVisible();
  });

  test("grade needed on the final", async ({ page }) => {
    await page.goto("/grade-calculator");
    await fill(page, "Mark for Assignments (%)", "90");
    await fill(page, "Mark for Midterm (%)", "70");
    await fill(page, "Target final grade (%)", "80");
    await expect(page.getByRole("region", { name: "Grade results" })).toContainText("Average so far78.0%"); // needed: (80*100 - 1800 - 2100)/50 = 82
    await expect(page.getByRole("region", { name: "Grade results" })).toContainText("82.0%");
  });

  test("attendance", async ({ page }) => {
    await page.goto("/attendance-calculator");
    await fill(page, "Classes held so far", "50");
    await fill(page, "Classes attended", "30");
    await expect(page.getByText(/Attend the next 30 classes in a row to reach 75%/)).toBeVisible();
    await fill(page, "Classes attended", "45");
    await expect(page.getByText(/You can miss 10 more classes/)).toBeVisible();
  });

  test("flashcards: import, study, spaced repetition", async ({ page }) => {
    await page.goto("/flashcards");
    await page.getByLabel(/Or paste many/).fill("H2O,water\n\"Paris, France\",capital\nbadline");
    await page.getByRole("button", { name: "Add pasted cards" }).click();
    await expect(page.getByText(/Added 2 cards\. Skipped line 3/)).toBeVisible();
    await page.getByRole("button", { name: "Study 2 due cards" }).click();
    await page.getByRole("button", { name: "Show the answer" }).click();
    await page.getByRole("button", { name: "I got it right" }).click();
    await page.getByRole("button", { name: "Show the answer" }).click();
    await page.getByRole("button", { name: "I got it wrong" }).click();
    // The wrong card is due again at once; the right one waits a day.
    await expect(page.getByText("2 cards · 1 due now")).toBeVisible();
    expect(await page.evaluate(() => localStorage.getItem("student.cards"))).toBeNull();

    // QA audit: a card can be edited without losing its progress.
    await page.getByRole("button", { name: "Edit card H2O" }).click();
    await expect(page.getByRole("heading", { name: "Edit card" })).toBeVisible();
    await expect(page.getByLabel("Front (question)")).toBeFocused();
    await page.getByLabel("Back (answer)").fill("water (dihydrogen monoxide)");
    await page.getByRole("button", { name: "Save changes" }).click();
    const list = page.getByRole("list", { name: "Cards" });
    await expect(list).toContainText("H2O — water (dihydrogen monoxide)");
    await expect(list.getByRole("listitem")).toHaveCount(2);
    await expect(page.getByText("2 cards · 1 due now")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Add cards" })).toBeVisible();
  });

  test("APA and MLA citation", async ({ page }) => {
    await page.goto("/citation-generator");
    await page.getByLabel("Source type").selectOption("article");
    await fill(page, "Given names of author 1", "Jane Ann");
    await fill(page, "Family name of author 1", "Smith");
    await fill(page, "Title", "Learning in the age of AI");
    await fill(page, "Year", "2024");
    await fill(page, "Journal", "Journal of Study");
    await fill(page, "Volume", "12");
    await fill(page, "Issue", "3");
    await fill(page, "Pages (e.g. 45-67)", "45-67");
    await fill(page, "DOI", "10.1234/abcd");
    const c = page.getByTestId("citation");
    await expect(c).toHaveText("Smith, J. A. (2024). Learning in the age of AI. Journal of Study, 12(3), 45–67. https://doi.org/10.1234/abcd");
    await expect(c.locator("i").first()).toHaveText("Journal of Study");
    await page.getByLabel("MLA 9th").check();
    await expect(c).toHaveText("Smith, Jane Ann. “Learning in the Age of AI.” Journal of Study, vol. 12, no. 3, 2024, pp. 45–67. https://doi.org/10.1234/abcd.");
    await page.getByRole("button", { name: "Add to list" }).click();
    await expect(page.getByRole("list", { name: "Reference list" }).getByRole("listitem")).toHaveCount(1);
  });

  test("resources link to official pages with check dates", async ({ page }) => {
    await page.goto("/student-resources");
    const items = page.getByRole("list", { name: "Resources" }).getByRole("listitem");
    await expect(items).toHaveCount(14);
    await page.getByLabel("Show").selectOption("scholarship");
    await expect(items).toHaveCount(8);
    await page.getByLabel("Search", { exact: true }).fill("germany");
    await expect(items).toHaveCount(1);
    await expect(items.getByRole("link")).toHaveAttribute("href", "https://www.daad.de/en/studying-in-germany/scholarships/daad-scholarships/");
    await expect(items).toContainText("checked 2026-12-05");
  });

  test("pomodoro counts down and can be paused", async ({ page }) => {
    await page.goto("/pomodoro-timer");
    await fill(page, "Focus (minutes)", "0.1");
    await page.getByRole("button", { name: "Reset" }).click();
    await expect(page.getByRole("timer")).toHaveText("00:06");
    await page.getByRole("button", { name: "Start" }).click();
    await expect(page.getByText(/Short break · 1 focus session done/)).toBeVisible({ timeout: 15_000 });
    await page.getByRole("button", { name: "Pause" }).click();
    await expect(page.getByRole("button", { name: "Resume" })).toBeVisible();
  });
});

test.describe("everyday", () => {
  test("word counter", async ({ page }) => {
    await page.goto("/word-counter");
    await page.getByLabel("Your text").fill("Hello world. How are you?\n\nSecond paragraph here.");
    const c = page.getByRole("definition");
    await expect(page.getByRole("list", { name: "Counts" }).or(page.locator("dl[aria-label=Counts]"))).toContainText("Words8");
    expect(await c.count()).toBeGreaterThan(5);
  });

  test("text cleaner removes duplicates and converts case", async ({ page }) => {
    await page.goto("/text-cleaner");
    await page.getByLabel("Text").fill(" b \na\nb\n");
    await page.getByLabel("Remove blank lines").check();
    await page.getByLabel("Sort lines").selectOption("asc");
    await page.getByRole("button", { name: "Clean up" }).click();
    await expect(page.getByLabel("Text")).toHaveValue("a\nb");
    await expect(page.getByText("1 duplicate line removed")).toBeVisible();
    await page.getByRole("button", { name: "UPPER CASE" }).click();
    await expect(page.getByLabel("Text")).toHaveValue("A\nB");
  });

  test("text compare", async ({ page }) => {
    await page.goto("/text-compare");
    await page.getByLabel("Original").fill("one\ntwo\nthree");
    await page.getByLabel("Changed").fill("one\n2\nthree");
    await page.getByRole("button", { name: "Compare" }).click();
    await expect(page.getByRole("heading", { name: "1 line added, 1 removed" })).toBeVisible();
    await expect(page.getByRole("list", { name: "Differences" })).toContainText("Removed: two");
  });

  test("age and date arithmetic", async ({ page }) => {
    await page.goto("/date-calculator");
    await page.getByLabel("Date of birth").fill("2000-02-29");
    await page.getByLabel("Age on").fill("2026-02-28");
    await expect(page.getByText("26 years, 0 months, 0 days")).toBeVisible();
    await page.getByLabel("From date").fill("2024-01-31");
    await fill(page, "Amount", "1");
    await page.getByLabel("Unit").selectOption("months");
    await expect(page.getByText("2024-02-29")).toBeVisible();
  });

  test("percentage and units", async ({ page }) => {
    await page.goto("/percentage-calculator");
    await expect(page.getByLabel("What is X% of Y? result")).toHaveText("30");
    await expect(page.getByLabel("Percentage change from X to Y result")).toHaveText("25%");
    await page.goto("/unit-converter");
    await page.getByLabel("Measure").selectOption("temperature");
    await fill(page, "Value", "98.6");
    await page.getByLabel("From", { exact: true }).selectOption("f");
    await page.getByLabel("To", { exact: true }).selectOption("c");
    await expect(page.getByText("98.6 Fahrenheit = 37 Celsius")).toBeVisible();
  });

  test("password generator", async ({ page }) => {
    await page.goto("/password-generator");
    await expect(page.locator('[data-safeguard="password-generator"]')).toContainText("generated on this device");
    await expect(page.locator("main")).not.toContainText(/decoding|verify a token/i);
    await fill(page, "Length", "24");
    await fill(page, "How many", "3");
    await page.getByRole("button", { name: "Generate" }).click();
    const codes = page.getByRole("list", { name: "Generated passwords" }).locator("code");
    await expect(codes).toHaveCount(3);
    for (const t of await codes.allTextContents()) {
      expect(t).toHaveLength(24);
      expect(t).toMatch(/[a-z]/); expect(t).toMatch(/[A-Z]/); expect(t).toMatch(/\d/);
    }
  });
});
