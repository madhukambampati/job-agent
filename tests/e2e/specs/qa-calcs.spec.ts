import { readFile } from "node:fs/promises";
import { expect, test } from "./fixtures";

test("underage input retires the adult estimate and download actions", async ({ page }) => {
  await page.goto("/calorie-calculator");
  const age = page.getByLabel("Age", { exact: true });
  const results = page.getByRole("region", { name: "Result", exact: true });
  await expect(results).toContainText("Estimated daily need");
  await age.fill("17");
  await expect(page.getByText("Enter 18 or more.")).toBeVisible();
  await expect(results).not.toContainText("kcal/day");
  await expect(results.getByRole("button")).toHaveCount(0);
  await age.fill("18");
  await expect(results).toContainText("kcal/day");
  await expect(results.getByRole("button", { name: "Download result" })).toBeEnabled();
});

test("speed and distance hide and ignore the unknown quantity", async ({ page }) => {
  await page.goto("/speed-distance-time");
  await expect(page.getByLabel("Time (hours)")).toHaveCount(0);
  await page.getByLabel("Distance (km)").clear();
  await page.getByLabel("Find", { exact: true }).selectOption("distance");
  await expect(page.getByLabel("Distance (km)")).toHaveCount(0);
  await page.getByLabel("Speed (km/h)").fill("60");
  await expect(page.locator('dd[data-label="Distance"]')).toHaveText("90.00 km");
  await page.getByLabel("Find", { exact: true }).selectOption("speed");
  await page.getByLabel("Distance (km)").fill("0");
  await expect(page.locator('dd[data-label="Pace"]')).toHaveText("Undefined at zero distance");
});

test("GPA preserves typed decimals and minus signs, explains exclusions and adds unique courses", async ({ page }) => {
  await page.goto("/gpa-calculator");
  await page.getByRole("button", { name: "Add grade" }).click();
  await page.getByRole("list", { name: "Grade scale" }).getByLabel("Grade", { exact: true }).last().fill("AA");
  const points = page.getByLabel("Points for AA", { exact: true });
  await points.pressSequentially("9.5");
  await expect(points).toHaveValue("9.5");
  await page.getByLabel("Grade for Course 1").selectOption("AA");
  await expect(page.getByText(/^GPA: 9\.50/)).toBeVisible();
  await points.clear();
  await points.pressSequentially("-1");
  await expect(points).toHaveValue("-1");
  await expect(page.getByText(/Grade points must be zero/)).toBeVisible();
  await expect(page.getByText(/^GPA: —/)).toBeVisible();
  await points.fill("9.5");
  await page.getByLabel("Credits for Course 1").fill("-1");
  await expect(page.getByText(/Course 1 is excluded/)).toBeVisible();
  await page.getByRole("button", { name: "Remove Course 2" }).click();
  await page.getByRole("button", { name: "Add course" }).click();
  await expect(page.getByLabel("Grade for Course 3")).toHaveCount(1);
  await expect(page.getByLabel("Grade for Course 4")).toBeVisible();
  await page.getByLabel("Term 1 GPA").fill("8");
  await expect(page.getByText(/Term 1 is excluded/)).toBeVisible();
  await page.getByLabel("Term 1 credits").fill("3");
  await expect(page.getByText(/Term 1 is excluded/)).toHaveCount(0);
  await expect(page.getByText("CGPA: 8.00")).toBeVisible();
});

test("scientific history restores angle and clears errors, memory replaces digits", async ({ page }) => {
  await page.goto("/scientific-calculator");
  const expr = page.getByLabel("Expression", { exact: true });
  await expr.fill("sin(90)");
  await expr.press("Enter");
  await page.getByRole("radio", { name: "Radians" }).click();
  await expr.fill("1/0");
  await expr.press("Enter");
  await expect(page.locator("#calc-result")).toHaveText("Division by zero");
  await page.getByRole("button", { name: /Reuse sin\(90\).*degrees/ }).click();
  await expect(page.getByRole("radio", { name: "Degrees" })).toBeChecked();
  await expect(page.locator("#calc-result")).toHaveText("= 1");
  await expr.fill("7");
  await page.getByRole("button", { name: "M+", exact: true }).click();
  await expr.fill("3");
  await page.getByRole("button", { name: "MR", exact: true }).click();
  await expect(expr).toHaveValue("7");
  await expr.fill("3+");
  await page.getByRole("button", { name: "MR", exact: true }).click();
  await expect(expr).toHaveValue("3+7");
});

test("percentage limits, bonus marks, positive GCD and impossible temperatures are explicit", async ({ page }) => {
  await page.goto("/percentage-calculator");
  await page.getByLabel("From", { exact: true }).fill("0");
  await expect(page.getByText(/starting value is zero/)).toBeVisible();
  await page.getByLabel("Percent change", { exact: true }).fill("-100");
  await expect(page.getByText(/original value cannot be recovered/)).toBeVisible();
  await page.goto("/grade-calculator");
  await page.getByLabel("Target final grade (%)").fill("105");
  await expect(page.getByText(/requires extra credit/)).toBeVisible();
  await page.goto("/gcd-lcm-calculator");
  await page.getByLabel("Positive whole numbers").fill("0, 5");
  await expect(page.getByText(/positive whole numbers greater than zero/)).toBeVisible();
  await page.goto("/unit-converter");
  await page.getByLabel("Measure").selectOption("temperature");
  await page.getByLabel("Value", { exact: true }).fill("-274");
  await expect(page.getByText(/below absolute zero/)).toBeVisible();
  await page.getByLabel("Value", { exact: true }).fill("-273.15");
  await expect(page.getByText(/below absolute zero/)).toHaveCount(0);
});

test("flashcard TSV keeps review timing after download and reimport", async ({ page }) => {
  await page.goto("/flashcards");
  await page.getByLabel(/Or paste many/).fill("water,H2O");
  await page.getByRole("button", { name: "Add pasted cards" }).click();
  await page.getByRole("button", { name: /Study 1 due/ }).click();
  await page.getByRole("button", { name: "Show the answer" }).click();
  await page.getByRole("button", { name: "I got it right" }).click();
  await expect(page.getByText("1 card · 0 due now")).toBeVisible();
  const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Export (.tsv)" }).click()]);
  const buffer = await readFile(await dl.path());
  await page.reload();
  await page.locator('main input[type="file"]').setInputFiles({ name: "cards.tsv", mimeType: "text/tab-separated-values", buffer });
  await expect(page.getByText("1 card · 0 due now")).toBeVisible();
  await expect(page.getByRole("list", { name: "Cards" })).toContainText("box 2");
});

test("pomodoro transitions do not add a second to the displayed duration", async ({ page }) => {
  await page.goto("/pomodoro-timer");
  const timer = page.getByRole("timer");
  await expect(timer).toHaveText("25:00");
  await timer.evaluate(node => {
    new MutationObserver(() => {
      if (/^(05|25):01$/.test(node.textContent ?? "")) node.setAttribute("data-overshoot", "yes");
    }).observe(node, { childList: true, subtree: true, characterData: true });
  });
  await page.getByRole("button", { name: "Start", exact: true }).click();
  await page.getByRole("button", { name: "Skip to next" }).click();
  await expect(timer).toHaveText(/^(05:00|04:5\d)$/);
  await page.getByRole("button", { name: "Skip to next" }).click();
  await expect(timer).toHaveText(/^(25:00|24:5\d)$/);
  await expect(timer).not.toHaveAttribute("data-overshoot", "yes");
});

test("Markdown HTML export hides task bullets but keeps ordinary list bullets", async ({ page }) => {
  await page.goto("/markdown-editor");
  await page.getByLabel("Markdown source").fill("- [x] Done\n- [ ] Open\n- Ordinary");
  const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Export HTML" }).click()]);
  const exportPage = await page.context().newPage();
  await exportPage.setContent(await readFile(await dl.path(), "utf8"));
  await expect(exportPage.locator("li").first()).toHaveCSS("list-style-type", "none");
  await expect(exportPage.locator("li").last()).toHaveCSS("list-style-type", "disc");
});

test("training with paid exams appears in mixed-access resources", async ({ page }) => {
  await page.goto("/learning-resources");
  const title = page.getByRole("heading", { name: "Microsoft Learn training" });
  await page.getByLabel("Cost and access").selectOption("free-account");
  await expect(title).toHaveCount(0);
  await page.getByLabel("Cost and access").selectOption("mixed");
  await expect(title).toBeVisible();
});

test("Pomodoro refuses invalid durations and break intervals", async ({ page }) => {
  await page.goto("/pomodoro-timer");
  const start = page.getByRole("button", { name: "Start", exact: true });
  const focus = page.getByLabel("Focus (minutes)", { exact: true });
  for (const v of ["0", "-2", "601", "", "abc"]) {
    await focus.fill(v);
    await expect(start).toBeDisabled();
    await expect(page.getByRole("button", { name: "Skip to next" })).toBeDisabled();
  }
  await focus.fill("0.5");
  await expect(page.getByRole("timer")).toHaveText("00:30");
  const interval = page.getByLabel("Long break after this many focus sessions");
  await interval.fill("0");
  await expect(start).toBeDisabled();
  await interval.fill("4");
  await start.click();
  await expect(page.getByRole("button", { name: "Pause" })).toBeVisible();
});

test("changing password options removes stale output and copy controls", async ({ page }) => {
  await page.goto("/password-generator");
  const copy = page.getByRole("button", { name: "Copy password 1" });
  const length = page.getByLabel("Length", { exact: true });
  const generate = page.getByRole("button", { name: "Generate", exact: true });
  await expect(copy).toBeVisible();
  await length.fill("0");
  await expect(generate).toBeDisabled();
  await expect(copy).toHaveCount(0);
  await length.fill("24");
  await expect(copy).toHaveCount(0);
  await generate.click();
  await expect(copy).toBeVisible();
  await page.getByLabel(/Avoid look-alikes/).check();
  await expect(copy).toHaveCount(0);
});
