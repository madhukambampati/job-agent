import { readFile } from "node:fs/promises";
import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";

const result = (page: Page) => page.getByRole("region", { name: "Result", exact: true });
const input = (page: Page) => page.locator("main textarea:not([readonly])").first();

async function download(page: Page, filename: string) {
  const [file] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Download " + filename, exact: true }).click(),
  ]);
  expect(file.suggestedFilename()).toBe(filename);
  return readFile(await file.path(), "utf8");
}

test("CSV exports keep leading spaces behind the formula guard", async ({ page }) => {
  for (const [path, data] of [
    ["/csv-delimiter-converter", "label;value\nA; =1+1\nB;-12.5"],
    ["/json-to-csv", JSON.stringify([{ label: "A", value: " =1+1" }, { label: "B", value: -12.5 }])],
  ] as const) {
    await page.goto(path);
    await input(page).fill(data);
    await expect(page.getByRole("checkbox", { name: /Protect against spreadsheet/ })).toBeChecked();
    expect(await download(page, "data.csv")).toBe("label,value\r\nA,' =1+1\r\nB,-12.5\r\n");
  }
});

test("XML preserves mixed content, stops on key collisions and YAML direction updates the example", async ({ page }) => {
  await page.goto("/xml-formatter");
  const xml = "<p>Hello <b>world</b>!</p>";
  await input(page).fill(xml);
  expect(await download(page, "data.xml")).toBe(xml + "\n");
  await page.goto("/json-to-xml");
  await input(page).fill('{"a b":1,"a_b":2}');
  await expect(result(page).getByRole("alert")).toContainText("Rename one of the keys");
  await expect(result(page).getByRole("button", { name: /Download/ })).toHaveCount(0);
  await page.goto("/yaml-to-json");
  await page.getByLabel("Direction", { exact: true }).selectOption("from");
  await page.getByRole("button", { name: "Try an example" }).click();
  await expect(page.getByLabel("JSON", { exact: true })).toHaveValue(/^\{/);
  expect(await download(page, "data.yaml")).toContain("name: Asha");
});

test("invalid Base32 is rejected in both modes and entity decoding names its download", async ({ page }) => {
  await page.goto("/base32");
  await page.getByLabel("Direction", { exact: true }).selectOption("decode");
  for (const pad of [true, false]) {
    await page.getByLabel(/Padding \(=\)/).setChecked(pad);
    await input(page).fill("M=Y");
    await expect(result(page).getByRole("alert")).toContainText("padding only at the end");
    await input(page).fill("M");
    await expect(result(page).getByRole("alert")).toContainText("Incomplete Base32");
    await input(page).fill("MY======");
    await expect(result(page).locator("textarea")).toHaveValue("f");
  }
  await page.goto("/html-entities");
  await page.getByLabel("Direction", { exact: true }).selectOption("decode");
  await input(page).fill("&lt;note&gt;");
  expect(await download(page, "unescaped.txt")).toBe("<note>");
});

test("edits retain the result field and checking a digest does not recompute hashes", async ({ page }) => {
  await page.goto("/remove-accents");
  await input(page).fill("café");
  const output = result(page).locator("textarea");
  await expect(output).toHaveValue("cafe");
  const original = await output.elementHandle();
  await input(page).pressSequentially(" plus");
  await expect(output).toHaveValue("cafe plus");
  expect(await original.evaluate(element => element.isConnected)).toBe(true);
  await page.goto("/file-checksum");
  const workers: string[] = [];
  page.on("worker", worker => workers.push(worker.url()));
  await page.locator("main input[type=file]").setInputFiles({ name: "abc.txt", buffer: Buffer.from("abc"), mimeType: "text/plain" });
  const sha = result(page).locator('dd[data-label="SHA-256"]');
  await expect(sha).toHaveText("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  const workerCount = workers.length;
  const expected = page.getByLabel(/Expected checksum/);
  await expected.pressSequentially("ba781");
  await expect(result(page).getByTestId("note")).toContainText("complete checksum");
  await expected.fill(await sha.innerText());
  await expect(result(page).getByTestId("note")).toContainText("trusted source");
  expect(workers.length).toBe(workerCount);
});

test("repeated password with a suffix stays weak and HMAC keys have password-manager hints", async ({ page }) => {
  await page.goto("/password-strength-checker");
  await page.getByLabel("Password", { exact: true }).fill("Aa1!Aa1!Aa1!Aa1!x");
  await expect(result(page).getByTestId("meter")).toHaveText(/weak/i);
  await page.goto("/hmac-generator");
  const key = page.getByLabel("Secret key", { exact: true });
  await expect(key).toHaveAttribute("type", "password");
  await expect(key).toHaveAttribute("autocomplete", "off");
  await expect(key).toHaveAttribute("data-1p-ignore", "true");
});

test("point-to-point addresses, invisible graphemes and block boundaries stay distinct", async ({ page }) => {
  await page.goto("/subnet-calculator");
  await page.getByLabel("IPv4 address with prefix or mask").fill("192.0.2.2/31");
  await expect(result(page).locator('dd[data-label="Broadcast"]')).toContainText("None");
  await expect(result(page).locator('dd[data-label="Last usable host"]')).toHaveText("192.0.2.3");
  await expect(result(page)).toContainText("Documentation");
  await page.goto("/unicode-inspector");
  await input(page).fill("A\u200bB");
  await expect(result(page).getByTestId("note")).toContainText("3 graphemes");
  await page.goto("/strip-html-tags");
  await page.getByRole("button", { name: "Try an example" }).click();
  await page.getByLabel("Keep paragraphs on separate lines").uncheck();
  await expect(result(page).locator("textarea")).toHaveValue("Notice Offices are closed on 25 Dec. Apply online Call & ask");
});
