import { expect, expectAccessible, test } from "./fixtures";

test("BMI respects digit-by-digit input and never presents an invalid or stale result", async ({ page }) => {
  await page.goto("/bmi-calculator");
  const height = page.getByLabel("Height (cm)", { exact: true });
  const weight = page.getByLabel("Weight (kg)", { exact: true });
  const result = page.getByRole("region", { name: "Result", exact: true });
  const bmi = result.locator('dd[data-label="BMI"]');
  await expect(weight).toHaveValue("70");
  for (const value of ["165", "182", "170"]) {
    await height.selectText();
    for (const [i, digit] of [...value].entries()) {
      await height.pressSequentially(digit);
      await expect(height).toHaveValue(value.slice(0, i + 1));
    }
    await height.press("Tab");
    await expect(height).toHaveValue(value);
    await expect(bmi).toHaveText((70 / (Number(value) / 100) ** 2).toFixed(1));
  }
  for (const [field, value, message] of [
    [height, "0", "Enter 30 or more."], [height, "-5", "Enter 30 or more."],
    [height, "261", "Enter 260 or less."], [height, "", "Enter a number."],
    [weight, "0", "Enter 1 or more."], [weight, "501", "Enter 500 or less."],
  ] as const) {
    await field.fill(value);
    await expect(field).toHaveValue(value);
    await expect(field).toHaveAttribute("aria-invalid", "true");
    await expect(field).toHaveAccessibleDescription(message);
    await expect(result.locator("dd,button")).toHaveCount(0);
    await field.fill(field === height ? "170" : "70");
    await expect(bmi).toHaveText("24.2");
  }
  await weight.fill("68.5");
  await height.fill("170.5");
  await expect(bmi).toHaveText("23.6");
  await height.clear();
  await expectAccessible(page);
});

test("shrink photo opens the compressor from suggestions and finds it in the directory", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("searchbox", { name: "Search tools", exact: true }).fill("shrink photo");
  const suggestion = page.locator("a[data-live-result]").first();
  await expect(suggestion).toHaveAttribute("href", "/image-compressor");
  await suggestion.click();
  await expect(page.locator("#main h1")).toHaveText("Image Compressor");
  await page.goto("/tools?q=shrink%20photo");
  await expect(page.locator('a[data-tool-result][href="/image-compressor"]')).toBeVisible();
});

test("Help keeps all nine questions, answers and destinations when switching languages", async ({ page }) => {
  await page.goto("/help");
  const guides = page.locator("#main details");
  await expect(guides).toHaveCount(9);
  const headings = guides.locator("summary");
  const answers = guides.locator("p");
  const english = [...await headings.allTextContents(), ...await answers.allTextContents()];
  expect(english).toHaveLength(18);
  for (const summary of await headings.all()) await summary.click();
  const lang = page.getByRole("combobox").filter({ has: page.locator('option[value="te"]') }).first();
  for (const [locale, start, script] of [
    ["te", "ఎలా ప్రారంభించాలి?", /[\u0C00-\u0C7F]/],
    ["hi", "मैं कैसे शुरू करूँ?", /[\u0900-\u097F]/],
    ["es", "¿Cómo empiezo?", /[a-z]/i], ["ar", "كيف أبدأ؟", /[\u0600-\u06FF]/],
  ] as const) {
    await lang.selectOption(locale);
    await expect(headings.first()).toHaveText(start);
    await expect(page.locator("html")).toHaveAttribute("dir", locale === "ar" ? "rtl" : "ltr");
    await expect(page.locator("#main details[open]")).toHaveCount(9);
    const translated = [...await headings.allTextContents(), ...await answers.allTextContents()];
    expect(translated).toHaveLength(18);
    translated.forEach((value, index) => {
      expect(value, locale).toMatch(script);
      expect(value.trim(), locale).not.toBe(english[index]!.trim());
    });
    const paths = await guides.locator("a").evaluateAll(links => links.map(a => a.getAttribute("href")));
    expect(paths).toEqual(["/tools", "/privacy", "/settings", "/settings#offline-heading", "/unlock-pdf", "/compress-pdf"]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  }
  await lang.selectOption("en");
  await expect(headings.first()).toHaveText("How do I start?");
  await guides.locator('a[href="/compress-pdf"]').click();
  await expect(page.locator("#main h1")).toHaveText("Compress PDF");
});

for (const path of ["/image-to-text", "/pdf-ocr"]) {
  test(`${path} supports switching from English to Hindi with no implicit model request`, async ({ page, guard }) => {
    await page.goto(path);
    const picker = page.getByRole("group", { name: "Languages in the document" });
    const english = picker.getByRole("checkbox", { name: "English" });
    const hindi = picker.getByRole("checkbox", { name: "Hindi" });
    const gate = page.getByRole("region", { name: "Download the model" });
    await expect(gate).toContainText("English text model");
    await english.press("Space");
    await expect(english).not.toBeChecked();
    await expect(picker.getByRole("alert")).toHaveText("Select at least one language to continue.");
    await expect(gate).toHaveCount(0);
    await expect(page.locator("main input[type=file]")).toHaveCount(0);
    await expectAccessible(page);
    await hindi.press("Space");
    await expect(picker.getByRole("alert")).toHaveCount(0);
    await expect(gate).toContainText("Hindi text model");
    await expect(gate).not.toContainText("English text model");
    expect(guard.requests.filter(url => url.includes("/models/"))).toEqual([]);
  });
}

test("JWT verification notice is scoped to the decoder", async ({ page }) => {
  for (const id of ["password-strength-checker", "hash-generator", "hash-identifier", "file-checksum", "hmac-generator", "random-token-generator", "jwt-decoder"]) {
    await page.goto("/" + id);
    const notice = page.locator('[data-safeguard="' + id + '"]');
    await expect(notice).toContainText("Processing is local.");
    if (id === "jwt-decoder") await expect(notice).toContainText("Decoding does not verify a token.");
    else await expect(notice).not.toContainText("Decoding");
  }
});

test("email limits agree with both pages, metadata and the actual output", async ({ page }) => {
  const list = Array.from({ length: 100 }, (_, i) => "sample" + i + "@example.invalid");
  for (const path of ["/extract-from-text", "/extract-emails"]) {
    await page.goto(path);
    await expect(page.locator("#main header p").first()).toContainText("up to 100 email addresses");
    await expect(page.locator('meta[name="description"]')).toHaveAttribute("content", /up to 100 email addresses/);
    const text = page.getByLabel("Text", { exact: true });
    const output = page.getByLabel("Found", { exact: true });
    await text.fill([...list, list[0]].join(" "));
    await expect(output).toHaveValue(list.join("\n"));
    await text.fill([...list, "extra@example.invalid"].join(" "));
    await expect(page.getByRole("alert")).toContainText("Limit the selection to 100 addresses.");
    await expect(output).toHaveCount(0);
    await text.fill("a".repeat(50_001));
    await expect(page.getByRole("alert")).toContainText("50,000 characters");
    await text.fill(list[0]!);
    await expect(output).toHaveValue(list[0]!);
  }
});
