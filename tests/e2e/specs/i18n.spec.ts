import { expect, expectAccessible, test } from "./fixtures";

test.describe("language", () => {
  test("switches the interface language and remembers the choice", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await page.getByRole("combobox", { name: "Language" }).selectOption("te");
    await expect(page.locator("html")).toHaveAttribute("lang", "te");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("మీ ఆల్-ఇన్-వన్ క్రియేటర్ స్టూడియో");
    await expect(page.getByText("నేర్చుకోండి. సృష్టించండి. పని చేయండి. జీవించండి.")).toBeVisible();
    await expect(page.getByRole("link", { name: "అన్ని టూల్స్ చూడండి" })).toBeVisible();
    await expect(page.getByText("టూల్ పేజీలు ప్రస్తుతానికి ఇంగ్లీష్‌లో మాత్రమే ఉన్నాయి.")).toBeVisible();

    await page.getByRole("searchbox", { name: "టూల్స్ వెతకండి" }).fill("regex");
    await page.keyboard.press("Enter");
    await expect(page.getByRole("heading", { name: "2 టూల్స్ దొరికాయి" })).toBeVisible();
    // Tool names stay in English and are marked as such for screen readers.
    await expect(page.getByRole("link", { name: /Regex Tester/ }).locator('[lang="en"]').first()).toBeVisible();

    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute("lang", "te");
    await expect(page).toHaveTitle(/నేర్చుకోండి/);
    await page.getByRole("combobox", { name: "భాష" }).selectOption("en");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Your All-in-One Creator Studio");
  });

  test("Telugu home page is accessible", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("combobox", { name: "Language" }).selectOption("te");
    await expectAccessible(page);
  });
});

test.describe("language from the browser", () => {
  test.use({ locale: "hi-IN" });

  test("starts in Hindi when the browser prefers it", async ({ page }) => {
    await page.goto("/settings");
    await expect(page.locator("html")).toHaveAttribute("lang", "hi");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("सेटिंग्स और आपका डेटा");
    await expect(page.getByText("तेलुगु और हिंदी अनुवाद ड्राफ़्ट हैं")).toBeVisible();
  });

  test("Hindi settings page is accessible", async ({ page }) => {
    await page.goto("/settings");
    await expectAccessible(page);
  });
});

test.describe("country preference", () => {
  test("is not set by default, and sets the invoice currency when chosen", async ({ page }) => {
    await page.goto("/settings");
    const country = page.getByLabel("Country", { exact: true });
    await expect(country).toHaveValue("");
    await page.goto("/invoice-generator");
    await expect(page.getByLabel("Currency", { exact: true })).toHaveValue("USD");

    await page.goto("/settings");
    await page.getByLabel("Country", { exact: true }).selectOption({ label: "India" });
    await page.goto("/invoice-generator");
    await expect(page.getByLabel("Currency", { exact: true })).toHaveValue("INR");
    await expect(page.getByLabel("Invoice preview")).toContainText("₹");
  });
});
