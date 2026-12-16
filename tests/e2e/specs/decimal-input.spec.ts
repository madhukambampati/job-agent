import { expect, test } from "./fixtures";

test.describe("Decimal input follows the interface language", () => {
  // Keep the browser in English to catch accidental use of the OS locale.
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("ui.locale", "es"));
  });

  test("percentages and units accept comma decimals and reject malformed grouping", async ({ page }) => {
    await page.goto("/percentage-calculator");
    const percent = page.getByLabel("Percent", { exact: true });
    const result = page.getByLabel("What is X% of Y? result");
    for (const input of ["25,5", "25.5"]) {
      await percent.fill(input);
      await percent.blur();
      await expect(result).toHaveText("51");
    }
    await page.getByLabel("Of", { exact: true }).fill("1.200,50");
    await expect(result).toHaveText("306,1275");
    await percent.fill("2,5,5");
    await expect(percent).toHaveAttribute("aria-invalid", "true");
    await expect(result).toHaveText("—");

    await page.goto("/unit-converter");
    const value = page.getByLabel("Value", { exact: true });
    await value.fill("25,5");
    await value.blur();
    await expect(page.getByText("25,5 Centimetre = 10,03937008 Inch")).toBeVisible();
    await value.fill("1,2,3");
    await expect(value).toHaveAttribute("aria-invalid", "true");
    await expect(page.locator("main [aria-live=polite]").filter({ hasText: "Centimetre" })).toHaveCount(0);
  });

  test("formatter and number to words keep decimals, precision and language changes", async ({ page }) => {
    await page.goto("/number-formatter");
    const input = page.getByLabel("Number", { exact: true });
    const result = page.getByRole("region", { name: "Result", exact: true });
    const international = result.locator('dd[data-label="International grouping"]');
    await input.fill("25,5");
    await expect(international).toHaveText("25.5");
    await input.fill("1.234,50");
    await expect(international).toHaveText("1,234.5");
    await input.fill("1,234,567");
    await expect(result.getByRole("alert")).toBeVisible();
    await expect(international).toHaveCount(0);

    await page.goto("/number-to-words");
    const words = result.getByLabel("In words");
    await input.fill("25,50");
    await expect(words).toHaveValue("Twenty-five point five zero");
    await input.fill("1,234");
    await expect(words).toHaveValue("One point two three four");
    await page.getByRole("combobox", { name: "Idioma", exact: true }).selectOption("en");
    await expect(input).toHaveValue("1.234");
    await expect(words).toHaveValue("One point two three four");
    await input.fill("25,5");
    await expect(result.getByRole("alert")).toBeVisible();
    await expect(words).toHaveCount(0);
  });
});
