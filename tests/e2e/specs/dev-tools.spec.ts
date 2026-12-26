import { readFile } from "node:fs/promises";
import type { Page } from "@playwright/test";
import { META } from "../../../modules/dev-tools/src/meta";
import { expect, expectAccessible, test } from "./fixtures";

// Developer, data, text, security and utility tools. Each page is checked for accessibility and
// for working on its own example; a few outputs are checked exactly, including downloads.

const result = (page: Page) => page.getByRole("region", { name: "Result", exact: true });
const output = (page: Page, label = "Result") => result(page).getByLabel(label, { exact: true });
const input = (page: Page, label: string) => page.getByLabel(label, { exact: true });
const row = (page: Page, label: string) => result(page).locator(`dd[data-label="${label}"]`);

async function download(page: Page, name: string) {
  const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: `Download ${name}`, exact: true }).click()]);
  expect(dl.suggestedFilename()).toBe(name);
  return readFile((await dl.path())!, "utf8");
}

test.describe("Developer, data, text and security tools", () => {
  test("every page loads, works on its example and passes accessibility checks", async ({ page }) => {
    test.setTimeout(300_000);
    for (const m of META) {
      await page.goto(`/${m.id}`);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      // Wait for the interactive tool before testing for an optional example button.
      await expect(result(page)).toBeAttached();
      const example = page.getByRole("button", { name: "Try an example" });
      if (await example.count()) await example.click();
      if (m.id === "hmac-generator") await expect(result(page).getByTestId("note")).toHaveText(/Type a secret key/);
      else if (m.id === "text-encryptor") await expect(result(page).getByTestId("note")).toHaveText(/Enter a passphrase/);
      else if (m.id !== "file-checksum" && m.id !== "password-strength-checker") {
        await expect(result(page).locator("textarea, dd, td").first(), m.id).toBeVisible();
        await expect(result(page).getByRole("alert"), m.id).toHaveCount(0);
      }
      await expectAccessible(page);
    }
  });

  test("JSON formatter shows where the mistake is, then formats and downloads", async ({ page }) => {
    await page.goto("/json-formatter");
    await input(page, "JSON").fill('{\n  "b": 1,\n  "a": [1, 2],\n}');
    await expect(result(page).getByRole("alert")).toContainText("line 4");
    await input(page, "JSON").fill('{"b":1,"a":[1,2]}');
    await page.getByLabel("Sort keys A–Z").check();
    await expect(output(page)).toHaveValue('{\n  "a": [\n    1,\n    2\n  ],\n  "b": 1\n}');
    expect(await download(page, "data.json")).toBe('{\n  "a": [\n    1,\n    2\n  ],\n  "b": 1\n}');
    await page.goto("/json-minifier");
    await input(page, "JSON").fill('{ "a" : [ 1 , 2 ] }');
    await expect(output(page)).toHaveValue('{"a":[1,2]}');
  });

  test("SQL imports and downloads preserve literal spaces, concatenation and exponents", async ({ page }) => {
    await page.goto("/sql-formatter");
    const source = "select 'Code ( A)' as label,'East'||' Coast' as region,1e3 as amount,count(x) from t where x in(1,2);";
    await input(page, "Open a text file").setInputFiles({ name: "source.sql", mimeType: "text/plain", buffer: Buffer.from(source) });
    const expected = "SELECT 'Code ( A)' AS label, 'East' || ' Coast' AS region, 1e3 AS amount, COUNT(x)\nFROM t\nWHERE x IN (1, 2);\n";
    await expect(output(page, "Formatted SQL")).toHaveValue(expected);
    expect(await download(page, "query.sql")).toBe(expected);
  });

  test("CSV to JSON and JSON to CSV round trip with quotes and formulas", async ({ page }) => {
    await page.goto("/csv-to-json");
    await page.getByLabel(/Convert exact numbers/).check();
    await input(page, "CSV").fill('name,score,note\nAsha,91,"says ""hi"", twice"\n');
    await expect(output(page, "JSON")).toHaveValue('[\n  {\n    "name": "Asha",\n    "score": 91,\n    "note": "says \\"hi\\", twice"\n  }\n]');
    await page.goto("/json-to-csv");
    await input(page, "JSON (an array of objects)").fill('[{"a":"=1+1","p":{"x":2}}]');
    expect(await download(page, "data.csv")).toBe("a,p.x\r\n'=1+1,2\r\n");
  });

  test("JSON exports cannot overwrite fields or round an invoice number", async ({ page }) => {
    await page.goto("/json-to-csv");
    const data = input(page, "JSON (an array of objects)");
    await data.fill('[{"invoiceNumber":1}]');
    await expect(output(page, "CSV")).toHaveValue(/invoiceNumber/);
    await data.fill('[{"invoiceNumber":9007199254740993}]');
    await expect(result(page).getByRole("alert")).toContainText("precision");
    await expect(result(page).getByRole("button", { name: /Download/ })).toHaveCount(0);
    await data.fill('[{"name.first":"old","name":{"first":"new"}}]');
    await expect(result(page).getByRole("alert")).toContainText("name.first");
    await data.fill('[{"invoiceNumber":"9007199254740993"}]');
    expect(await download(page, "data.csv")).toContain("9007199254740993");

    await page.goto("/json-flatten");
    await input(page, "JSON").first().fill('{"name.first":"old","name":{"first":"new"}}');
    await expect(result(page).getByRole("alert")).toContainText("name.first");
    await input(page, "Separator").fill("/");
    await expect(output(page, "JSON")).toHaveValue(/"name.first": "old"[\s\S]*"name\/first": "new"/);
  });

  test("statistics, ratio typing and timestamp validation", async ({ page }) => {
    await page.goto("/statistics-calculator");
    await input(page, "Numbers").fill("-.5, -.75, -.25");
    await expect(row(page, "Sum")).toHaveText("-1.5");
    await input(page, "Numbers").fill("10, 20, 3O, 40");
    await expect(result(page).getByRole("alert")).toContainText("value 3");
    await input(page, "Numbers").fill("5");
    await expect(row(page, "Standard deviation (sample)")).toContainText("at least two values");

    await page.goto("/ratio-calculator");
    const b = input(page, "B");
    await b.fill("4.5");
    await expect(row(page, "3 : 4.5 = 15 : ?")).toHaveText("22.5");
    await b.clear();
    await b.pressSequentially("3/4");
    await expect(b).toHaveValue("3/4");
    await expect(row(page, "3 : 3/4 = 15 : ?")).toHaveText("3.75");

    await page.goto("/timestamp-converter");
    await input(page, "Unix timestamp or date").fill("2025-02-29");
    await expect(result(page).getByRole("alert")).toContainText("doesn't exist");
    await input(page, "Unix timestamp or date").fill("2024-02-29");
    await expect(row(page, "ISO 8601 (UTC)")).toHaveText("2024-02-29T00:00:00.000Z");
  });

  test("Base64, JWT and timestamps", async ({ page }) => {
    await page.goto("/base64-encode");
    await input(page, "Text or Base64").fill("నమస్తే");
    await expect(output(page)).toHaveValue(Buffer.from("నమస్తే").toString("base64"));
    await page.getByRole("button", { name: "Use result as input" }).click();
    await page.getByLabel("Direction").selectOption("decode");
    await expect(output(page)).toHaveValue("నమస్తే");

    await page.goto("/jwt-decoder");
    await expect(page.locator('[data-safeguard="jwt-decoder"]')).toContainText("Decoding does not verify a token.");
    await page.getByRole("button", { name: "Try an example" }).click();
    await expect(row(page, "Algorithm")).toHaveText("HS256");
    await expect(row(page, "Status")).toHaveText("Expired");
    await expect(result(page)).toContainText("The signature is not checked");

    await page.goto("/timestamp-converter");
    await input(page, "Unix timestamp or date").fill("1700000000");
    await expect(row(page, "ISO 8601 (UTC)")).toHaveText("2023-11-14T22:13:20.000Z");
  });

  test("text tools: case, sorting, find and replace", async ({ page }) => {
    await page.goto("/case-converter");
    await input(page, "Text").fill("first name\nlast name");
    await page.getByLabel("Convert to").selectOption("snake");
    await expect(output(page)).toHaveValue("first_name\nlast_name");

    await page.goto("/sort-lines");
    await input(page, "Lines").fill("item 10\nitem 2\nitem 1");
    await expect(output(page, "Sorted")).toHaveValue("item 1\nitem 2\nitem 10");

    await page.goto("/find-and-replace");
    await input(page, "Text").fill("Cat and cat and category");
    await page.getByLabel("Find", { exact: true }).fill("cat");
    await page.getByLabel("Replace with").fill("dog");
    await page.getByLabel("Whole words only").check();
    await expect(output(page)).toHaveValue("dog and dog and category");
    await expect(result(page).getByTestId("note")).toHaveText("2 replacements");
    await expectAccessible(page);
  });

  test("security: hashes, file checksum comparison, password strength", async ({ page }) => {
    await page.goto("/hash-generator");
    await input(page, "Text").fill("abc");
    await expect(row(page, "SHA-256")).toHaveText("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
    await expect(row(page, "MD5 (not secure)")).toHaveText("900150983cd24fb0d6963f7d28e17f72");

    await page.goto("/file-checksum");
    await page.getByLabel("Expected checksum (optional, to compare)").fill("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
    await page.getByLabel(/Choose a file/).setInputFiles({ name: "abc.txt", mimeType: "text/plain", buffer: Buffer.from("abc") });
    await expect(result(page).getByTestId("note")).toContainText("Matches the expected SHA-256");
    await page.getByLabel("Expected checksum (optional, to compare)").clear();
    await expect(result(page).getByTestId("note")).toContainText("abc.txt · 3 bytes");

    await page.goto("/password-strength-checker");
    const pw = input(page, "Password");
    await expect(pw).toHaveAttribute("type", "password");
    await pw.fill("Passw0rd2024");
    await expect(result(page).getByTestId("meter")).toHaveText(/Very weak|Weak/);
    await pw.fill("correct horse battery staple violet");
    await expect(result(page).getByTestId("meter")).toHaveText("Very strong");
    await expectAccessible(page);
  });

  test("generators and utilities", async ({ page }) => {
    await page.goto("/uuid-generator");
    const first = await output(page, "UUIDs").inputValue();
    expect(first.split("\n")).toHaveLength(5);
    for (const u of first.split("\n")) expect(u).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    await page.getByRole("button", { name: "Generate new" }).click();
    await expect(output(page, "UUIDs")).not.toHaveValue(first);

    await page.goto("/color-converter");
    await input(page, "Colour").fill("#1e90ff");
    await expect(row(page, "RGB")).toHaveText("rgb(30, 144, 255)");
    await expect(page.getByRole("img", { name: "Colour sample #1e90ff" })).toBeVisible();

    await page.goto("/number-to-words");
    await input(page, "Number").fill("1234567");
    await page.getByLabel("Number system").selectOption("indian");
    await expect(output(page, "In words")).toHaveValue("Twelve lakh thirty-four thousand five hundred and sixty-seven");

    await page.goto("/roman-numeral-converter");
    await input(page, "Number or Roman numeral").fill("MCMXCIV");
    await expect(row(page, "Number")).toHaveText("1994");
  });
  test("second batch: calculators, converters, validators and text clean-up", async ({ page }) => {
    await page.goto("/bmi-calculator");
    await input(page, "Weight (kg)").fill("70");
    await input(page, "Height (cm)").fill("175");
    await expect(row(page, "BMI")).toHaveText("22.9");
    await expect(row(page, "Category (WHO adult ranges)")).toHaveText("Healthy weight");

    await page.goto("/gst-calculator");
    await input(page, "Amount").fill("1180");
    await page.getByLabel("The amount").selectOption("remove");
    await expect(row(page, "Before tax")).toHaveText("1,000.00");
    await expect(row(page, "Tax")).toHaveText("180.00");

    await page.goto("/time-zone-converter");
    await input(page, "Date and time").fill("2026-12-06 09:00");
    await expect(row(page, "America/Toronto")).toHaveText(/22:30 \(UTC-05:00\)/);

    await page.goto("/cron-explainer");
    await input(page, "Cron expression").fill("0 0 * * 0");
    await expect(output(page, "In words")).toHaveValue("At 00:00, on Sunday.");

    await page.goto("/rot13");
    await input(page, "Text").fill("Hello");
    await expect(output(page)).toHaveValue("Uryyb");

    await page.goto("/iban-validator");
    await input(page, "IBAN").fill("GB82WEST12345698765433");
    await expect(row(page, "Result")).toHaveText("Not valid");
    await expect(result(page).getByTestId("note")).toHaveText(/check digits/);

    await page.goto("/extract-emails");
    await input(page, "Text").fill("a@b.co, c@d.org; a@b.co");
    await expect(output(page, "Found")).toHaveValue("a@b.co\nc@d.org");

    await page.goto("/remove-line-breaks");
    await input(page, "Text").fill("one\ntwo\n\nthree");
    await expect(output(page)).toHaveValue("one two\n\nthree");
    await expectAccessible(page);
  });
});
