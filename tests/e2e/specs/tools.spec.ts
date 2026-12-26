import { careerKitLive } from "../../../apps/web/src/lib/products";
import { readFile } from "node:fs/promises";
import { expect, expectAccessible, test } from "./fixtures";

test.describe("home", () => {
  test("shows the studios and tool groups, and searches tools", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Your files. Your tools. Your device.");
    await expect(page.getByRole("link", { name: "Open Design Studio" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Open Video Studio" })).toBeVisible();
    await expect(page.getByRole("link", { name: /PDF Tools/ }).first()).toBeVisible();
    await page.getByRole("searchbox", { name: "Search tools" }).fill("regular expression");
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/tools$/);
    await expect(page.getByRole("heading", { name: "3 tools found" })).toBeVisible();
    await page.getByRole("link", { name: /Regex Tester/ }).click();
    await expect(page).toHaveURL(/\/regex-tester$/);
    await expect(page).toHaveTitle(/Regex Tester/);
    await expect(page.getByRole("heading", { name: "How to use" })).toBeVisible();
  });

  test("All tools lists working tools and filters by group", async ({ page }) => {
    await page.goto("/tools");
    for (const name of ["Invoice Generator", "Markdown Editor", "Regex Tester", "Scientific Calculator Pro", ...(careerKitLive ? ["Job Search and Application Tracker"] : [])]) {
      await expect(page.getByRole("link", { name: new RegExp(name) })).toBeVisible();
    }
    await page.getByRole("list", { name: "Quick tools" }).getByRole("link", { name: "PDF Tools" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "PDF Tools" })).toBeVisible();
    await expect(page.getByRole("link", { name: /Merge PDF/ })).toBeVisible();
    await expect(page.getByRole("link", { name: /Invoice Generator/ })).toHaveCount(0);
  });

  test("directory shortcut rows expand, return focus and keep secondary categories reachable", async ({ page }) => {
    await page.goto("/tools");
    const shortcuts = page.getByRole("list", { name: "Image Converter shortcuts" });
    const expand = page.locator('button[aria-controls="shortcuts-image-converter"]');
    await expect(expand).toHaveAttribute("aria-expanded", "false");
    await expand.click();
    await expect(expand).toHaveAttribute("aria-expanded", "true");
    expect(await shortcuts.evaluate(list => list.scrollHeight <= list.clientHeight + 1)).toBe(true);
    await shortcuts.getByRole("link").last().focus();
    await page.keyboard.press("Escape");
    await expect(page.locator("#tool-search")).toBeFocused();
    await expand.click();
    await expect(expand).toHaveAttribute("aria-expanded", "false");
    await page.getByRole("button", { name: "Browse by category" }).click();
    await page.locator('#directory-groups').getByRole("link", { name: "Financial Tools" }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Financial Tools");
    await expect(page.locator("a[data-tool-result][href='/emi-calculator']")).toBeVisible();
  });

  test("the passport widget shows official rules and opens the photo tool", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("combobox", { name: "Country" }).selectOption("United States");
    await page.getByRole("combobox", { name: "Document" }).selectOption({ label: "US passport photo (printed)" });
    await expect(page.getByText("Printed size 51 × 51 mm")).toBeVisible();
    await page.getByRole("link", { name: "Make or check my photo" }).click();
    await expect(page).toHaveURL(/\/passport-photo\?standard=us-passport-print/);
  });

  test("is accessible, and the tool page how-to steps can be hidden", async ({ page }) => {
    await page.goto("/");
    await expectAccessible(page);
    await page.goto("/merge-pdf");
    await page.getByRole("button", { name: "Show how to use", exact: true }).click();
    await page.getByRole("button", { name: "Hide steps" }).click();
    await expect(page.getByText("Put them in order")).toHaveCount(0);
    await page.reload();
    await expect(page.getByRole("button", { name: "Show how to use" })).toBeVisible();
    await expectAccessible(page);
  });

  test("the menu works on small screens", async ({ page, isMobile }) => {
    test.skip(!isMobile, "The sidebar is always visible on wide screens.");
    await page.goto("/");
    const menu = page.getByRole("button", { name: "Menu", exact: true });
    await menu.focus();
    await menu.press("Enter");
    await expect(page.getByRole("button",{name:"Close menu"})).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(menu).toBeFocused();
    await menu.click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.mouse.click(page.viewportSize()!.width - 5, 100);
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await menu.click();
    await page.getByRole("dialog").getByRole("link", { name: "Help & Guides" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Help & Guides" })).toBeVisible();
    await expect(page.getByRole("dialog")).toHaveCount(0);
  });
});

test.describe("scientific calculator", () => {
  test("evaluates typed expressions and keeps history", async ({ page }) => {
    await page.goto("/scientific-calculator");
    const input = page.getByRole("textbox", { name: "Expression" });
    await input.fill("2sin(30)+5!");
    await expect(page.locator("#calc-result")).toHaveText("= 121");
    await input.press("Enter");
    await expect(input).toHaveValue("121");
    await expect(page.getByRole("button", { name: "Reuse 2sin(30)+5! equals 121" })).toBeVisible();
  });

  test("works from the keypad, continues from the answer, and explains errors", async ({ page }) => {
    await page.goto("/scientific-calculator");
    for (const k of ["7", "times", "6", "equals"]) await page.getByRole("button", { name: k, exact: true }).click();
    const input = page.getByRole("textbox", { name: "Expression" });
    await expect(input).toHaveValue("42");
    for (const k of ["divided by", "0", "equals"]) await page.getByRole("button", { name: k, exact: true }).click();
    await expect(page.locator("#calc-result")).toHaveText("Division by zero");
  });

  test("switches between degrees and radians", async ({ page }) => {
    await page.goto("/scientific-calculator");
    const input = page.getByRole("textbox", { name: "Expression" });
    await input.fill("sin(90)");
    await expect(page.locator("#calc-result")).toHaveText("= 1");
    await page.getByRole("radio", { name: "Radians" }).click();
    await input.fill("cos(pi)");
    await expect(page.locator("#calc-result")).toHaveText("= -1");
  });

  test("is accessible", async ({ page }) => {
    await page.goto("/scientific-calculator");
    await expectAccessible(page);
  });
});

test.describe("regex tester", () => {
  test("highlights matches, shows groups, and previews replacements", async ({ page }) => {
    const workers: string[] = [];
    page.on("worker", worker => { if (worker.url().includes("regex.worker")) workers.push(worker.url()); });
    await page.goto("/regex-tester");
    await expect(page.getByRole("status").filter({ hasText: "match" })).toHaveText("2 matches");
    await expect(page.locator("mark")).toHaveText(["2026-12-05", "2027-01-15"]);
    await expect(page.getByRole("cell", { name: /1 year:\s*"2026"/ })).toBeVisible();
    expect(workers).toHaveLength(0);
    await page.getByRole("checkbox", { name: "Replace" }).check();
    await expect(page.locator("output")).toHaveText("Released 05/12/2026, patched 15/01/2027.");
    expect(workers).toHaveLength(1);
    await page.getByRole("checkbox", { name: "Replace" }).uncheck();
    await expect(page.locator("output")).toHaveCount(0);
    await expect(page.locator("#rx-status")).toHaveText("2 matches");
  });

  test("reports syntax errors", async ({ page }) => {
    await page.goto("/regex-tester");
    await page.getByLabel("Regular expression").fill("(unclosed");
    await expect(page.locator("#rx-status")).toContainText(/Invalid regular expression/i);
  });

  test("stops catastrophic backtracking without freezing the page", async ({ page, browserName }) => {
    await page.goto("/regex-tester");
    await page.getByLabel("Test text", { exact: true }).fill("a".repeat(40) + "!");
    await page.getByLabel("Regular expression").fill("(a+)+$");
    if (browserName === "webkit") {
      // WebKit can finish this non-match before the timeout. In that case
      // withhold one subsequent request to exercise the same watchdog and restart.
      const status = page.locator("#rx-status");
      await expect(status).toHaveText(/^(0 matches$|Stopped after )/, { timeout: 6000 });
      if (await status.textContent() === "0 matches") {
        await page.evaluate(() => {
          const send = Worker.prototype.postMessage;
          Worker.prototype.postMessage = function () { Worker.prototype.postMessage = send; };
        });
        await page.getByLabel("Regular expression").fill("a{39}");
      }
    }
    await expect(page.locator("#rx-status")).toContainText("catastrophic backtracking", { timeout: 6000 });
    // The page still responds, and a new pattern works in the restarted worker.
    await page.getByLabel("Regular expression").fill("a{40}");
    await expect(page.locator("#rx-status")).toHaveText(/^1 match/);
  });

  test("is accessible", async ({ page }) => {
    await page.goto("/regex-tester");
    await expectAccessible(page);
  });
});

test.describe("markdown editor", () => {
  test("renders a live preview and saves .md", async ({ page }) => {
    await page.goto("/markdown-editor");
    const src = page.getByRole("textbox", { name: "Markdown source" });
    await src.fill("# Trip plan\n\n**Pack** the bags\n\n- [x] Book flights");
    const preview = page.getByRole("region", { name: "Preview" });
    await expect(preview.getByRole("heading", { level: 1 })).toHaveText("Trip plan");
    await expect(preview.locator("strong")).toHaveText("Pack");
    await expect(preview.getByRole("checkbox")).toBeChecked();
    await expect(page.getByText("8 words")).toBeVisible();
    const download = page.waitForEvent("download");
    await page.getByRole("button", { name: "Save .md" }).click();
    const file = await download;
    expect(file.suggestedFilename()).toBe("trip-plan.md");
    expect(await readFile((await file.path())!, "utf8")).toBe("# Trip plan\n\n**Pack** the bags\n\n- [x] Book flights");
  });

  test("never renders HTML from the document", async ({ page }) => {
    await page.goto("/markdown-editor");
    await page.getByRole("textbox", { name: "Markdown source" }).fill('<img src=x onerror="window.__xss=1">\n\n[click](javascript:window.__xss=2)\n\n<script>window.__xss=3</script>');
    const preview = page.getByRole("region", { name: "Preview" });
    await expect(preview).toContainText("<img src=x");
    await expect(preview.locator("img, script")).toHaveCount(0);
    await expect(preview.locator('a[href^="javascript"]')).toHaveCount(0);
    expect(await page.evaluate(() => (window as unknown as { __xss?: number }).__xss)).toBeUndefined();
  });

  test("does not load remote images unless asked", async ({ page }) => {
    await page.goto("/markdown-editor");
    await page.getByRole("textbox", { name: "Markdown source" }).fill("![tracking pixel](https://tracker.invalid/pixel.gif)");
    await expect(page.getByRole("img", { name: "Image not loaded: tracking pixel" })).toBeVisible();
    await expect(page.getByLabel("Load remote images (contacts their servers)")).not.toBeChecked();
  });

  test("formats with toolbar and shortcuts", async ({ page }) => {
    await page.goto("/markdown-editor");
    const src = page.getByRole("textbox", { name: "Markdown source" });
    await src.fill("hello");
    await src.selectText();
    await page.getByRole("button", { name: "Bold (Ctrl/⌘+B)" }).click();
    await expect(src).toHaveValue("**hello**");
    await page.getByRole("button", { name: "Heading 2" }).click();
    await expect(src).toHaveValue("## **hello**");
  });

  test("is accessible", async ({ page }) => {
    await page.goto("/markdown-editor");
    await expectAccessible(page);
  });
});

test.describe("invoice generator", () => {
  async function fillBasic(page: import("@playwright/test").Page) {
    await page.goto("/invoice-generator");
    const from = page.getByRole("group", { name: "From" });
    await from.getByLabel("Business or your name").fill("Lotus Design Studio");
    await page.getByRole("group", { name: "Bill to" }).getByLabel("Client name").fill("Riverbank Cafe");
    await page.getByLabel("Currency", { exact: true }).selectOption("USD");
    const item = page.getByRole("group", { name: "Item 1" });
    await item.getByLabel("Description").fill("Logo design");
    await item.getByLabel("Qty").fill("2");
    await item.getByLabel("Unit price").fill("50");
    await item.getByLabel(/Tax %/).fill("10");
  }

  test("calculates totals in the printable preview", async ({ page, isMobile }) => {
    await fillBasic(page);
    if (isMobile) await page.getByRole("button", { name: "Show preview" }).click();
    const sheet = page.getByLabel("Invoice preview");
    await expect(sheet).toContainText("Lotus Design Studio");
    await expect(sheet).toContainText("Riverbank Cafe");
    await expect(sheet).toContainText("Subtotal$100.00");
    await expect(sheet).toContainText("Tax 10% on $100.00$10.00");
    await expect(sheet).toContainText("Total$110.00");
  });

  test("shows field errors instead of wrong totals", async ({ page }) => {
    await fillBasic(page);
    await page.getByRole("group", { name: "Item 1" }).getByLabel("Qty").fill("-1");
    await expect(page.getByText("Quantity can't be negative")).toBeVisible();
    await page.getByRole("button", { name: "Print / Save as PDF" }).click();
    await expect(page.getByText("Fix the highlighted fields first.")).toBeVisible();
  });

  test("saves and reopens an invoice file, and exports safe CSV", async ({ page }) => {
    await fillBasic(page);
    await page.getByRole("group", { name: "Item 1" }).getByLabel("Description").fill("=HYPERLINK(\"http://evil.invalid\")");
    const json = page.waitForEvent("download");
    await page.getByRole("button", { name: "Save invoice file" }).click();
    const saved = await json;
    expect(saved.suggestedFilename()).toBe("INV-0001.json");
    const csv = page.waitForEvent("download");
    await page.getByRole("button", { name: "Export items (CSV)" }).click();
    const csvText = await readFile((await (await csv).path())!, "utf8");
    expect(csvText).toContain("\"'=HYPERLINK(");

    await page.reload();
    await expect(page.getByRole("group", { name: "From" }).getByLabel("Business or your name")).toHaveValue("");
    const chooser = page.waitForEvent("filechooser");
    await page.getByRole("button", { name: "Open invoice file" }).click();
    await (await chooser).setFiles((await saved.path())!);
    await expect(page.getByRole("group", { name: "From" }).getByLabel("Business or your name")).toHaveValue("Lotus Design Studio");
    await expect(page.getByRole("group", { name: "Item 1" }).getByLabel("Unit price")).toHaveValue("50");
  });

  test("forgets business details unless asked to remember them", async ({ page }) => {
    await fillBasic(page);
    await page.reload();
    await expect(page.getByRole("group", { name: "From" }).getByLabel("Business or your name")).toHaveValue("");
    await fillBasic(page);
    await page.getByLabel("Remember my business details on this device").check();
    await page.reload();
    await expect(page.getByRole("group", { name: "From" }).getByLabel("Business or your name")).toHaveValue("Lotus Design Studio");
    await expect(page.getByRole("group", { name: "Bill to" }).getByLabel("Client name")).toHaveValue("");
    await page.getByLabel("Remember my business details on this device").uncheck();
    expect(await page.evaluate(() => localStorage.getItem("invoice.business"))).toBeNull();
  });

  test("starts a new invoice with the next number", async ({ page }) => {
    await fillBasic(page);
    page.once("dialog", (d) => d.accept());
    await page.getByRole("button", { name: "New invoice" }).click();
    await expect(page.getByLabel("Invoice number", { exact: true })).toHaveValue("INV-0002");
    await expect(page.getByRole("group", { name: "From" }).getByLabel("Business or your name")).toHaveValue("Lotus Design Studio");
    await expect(page.getByRole("group", { name: "Bill to" }).getByLabel("Client name")).toHaveValue("");
  });

  test("is accessible", async ({ page }) => {
    await page.goto("/invoice-generator");
    await expectAccessible(page);
  });
});

test.describe("careers", () => {
  test.skip(!careerKitLive, "CareerKit is pending in this build.");
  test("shows only fictional samples, off by default", async ({ page }) => {
    await page.goto("/careers?view=find");
    await expect(page.getByText("Live listings are not available yet")).toBeVisible();
    await expect(page.getByText(/fictional sample\)/)).toHaveCount(0);
    await page.getByLabel("Show fictional sample listings (not real jobs)").check();
    await expect(page.getByText(/Maplewave \(fictional sample\)/).first()).toBeVisible();
  });

  test("is accessible", async ({ page }) => {
    await page.goto("/careers?view=find");
    await expectAccessible(page);
  });
});
