import { ar } from "../../../apps/web/src/i18n/ar";
import { te } from "../../../apps/web/src/i18n/te";
import { hi } from "../../../apps/web/src/i18n/hi";
import { expect, expectAccessible, test } from "./fixtures";

test.describe("language", () => {
  test("switches the interface language and remembers the choice", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await page.getByRole("combobox", { name: "Language" }).selectOption("te");
    await expect(page.locator("html")).toHaveAttribute("lang", "te");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("మీ ఫైళ్లు. మీ సాధనాలు. మీ పరికరం.");
    await expect(page.getByRole("heading", { name: "మీ ఫైల్‌తో ప్రారంభించండి", exact: true })).toBeVisible();
    await expect(page.getByRole("link", { name: "అన్ని టూల్స్ చూడండి" })).toBeVisible();
    await expect(page.getByText(te["home.toolsInEnglish"]!)).toBeVisible();

    await page.getByRole("combobox", { name: "టూల్స్ వెతకండి" }).fill("regex");
    await page.keyboard.press("Enter");
    await expect(page.getByRole("heading", { name: "3 టూల్స్ దొరికాయి" })).toBeVisible();
    // Both the title and description have Telugu drafts. Test English fallback on a different tool.
    const result = page.locator('a[data-tool-result][href="/regex-tester"]');
    await expect(result.locator("[data-tool-name]")).toHaveText("Regex తనిఖీ");
    await expect(result).toContainText("JavaScript రెగ్యులర్ ఎక్స్‌ప్రెషన్‌లను పరీక్షించండి.");
    await expect(result.locator('[lang="en"]')).toHaveCount(0);
    await page.goto("/tools?q=date%20calculator");
    const fallback = page.locator('a[data-tool-result][href="/date-calculator"] [lang="en"]');
    await expect(fallback).toContainText("Exact age in years");

    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute("lang", "te");
    await expect(page).toHaveTitle(/మీ ఫైళ్లు/);
    await page.getByRole("combobox", { name: "భాష" }).selectOption("en");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Your files. Your tools. Your device.");
  });

  test("Telugu home page is accessible", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("combobox", { name: "Language" }).selectOption("te");
    await expectAccessible(page);
  });
});

test.describe("more languages", () => {
  test("English pages load no translation files; Arabic loads its own and turns the layout right to left", async ({ page }) => {
    const chunks: string[] = [];
    page.on("request", (r) => { const m = /\/assets\/(te|hi|es|ar)-[\w-]+\.js$/.exec(r.url()); if (m) chunks.push(m[1]); });
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Your files. Your tools. Your device.");
    expect(chunks).toEqual([]);
    await page.getByRole("combobox", { name: "Language" }).selectOption("ar");
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await expect(page.locator("html")).toHaveAttribute("lang", "ar");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("ملفاتك. أدواتك. جهازك.");
    // Independent shell and tool-content chunks, both for the selected locale.
    expect(chunks).toEqual(["ar", "ar"]);
    await expectAccessible(page);
    // Compact language control keeps native option names and fits a narrow phone width.
    await page.setViewportSize({ width: 426, height: 800 });
    const lang = page.getByRole("combobox", { name: "اللغة" }).first();
    const box = (await lang.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(426);
    await expect(lang.locator('option[value="ar"]')).toHaveText("العربية");
    await expect(lang.locator("..").locator('[aria-hidden][lang="en"]')).toHaveText("AR");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(426);
    // The choice is remembered and the language is ready before the first paint after a reload.
    await page.reload();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("ملفاتك. أدواتك. جهازك.");
    await page.goto("/settings");
    await expect(page.getByText(ar["settings.languageDraft"]!)).toBeVisible();
    await expectAccessible(page);
    await page.getByRole("combobox", { name: "اللغة" }).first().selectOption("en");
    await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
  });

  test("Arabic: native search finds image tools and Help shows draft Arabic guides", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("combobox", { name: "Language" }).selectOption("ar");
    await expect(page.locator("html")).toHaveAttribute("lang", "ar");
    await expect(page.getByRole("combobox", { name: "اللغة" }).first()).toBeVisible();
    await page.goto("/tools?q=" + encodeURIComponent("صورة"));
    await expect(page.locator('a[href="/image-resizer"]')).toBeVisible();
    await page.goto("/help");
    await expect(page.getByRole("note")).toContainText("ترجمة مسودة");
    await expect(page.locator("summary").filter({ hasText: "كيف أبدأ؟" })).toBeVisible();
    await expectAccessible(page);
  });

  test("Spanish home page and a tool page", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("combobox", { name: "Language" }).selectOption("es");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Tus archivos. Tus herramientas. Tu dispositivo.");
    await page.getByRole("combobox", { name: "Buscar herramientas" }).fill("regex");
    await page.keyboard.press("Enter");
    await expect(page.getByRole("heading", { name: "3 herramientas encontradas" })).toBeVisible();
    await expectAccessible(page);
    await page.goto("/merge-pdf");
    await expect(page.getByRole("button", { name: "Favorita", exact: true })).toBeVisible();
  });
});

test.describe("right to left on a small screen", () => {
  test.skip(({ isMobile }) => isMobile, "Uses its own 320 px viewport.");
  test.use({ viewport: { width: 320, height: 844 } });

  test("Arabic pages don't scroll sideways at 320 px", async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("ui.locale", "ar"));
    const wide: string[] = [];
    for (const r of ["/", "/tools", "/settings", "/my-data", "/merge-pdf", "/image-resizer", "/newcomer-uk", "/invoice-generator"]) {
      await page.goto(r);
      await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      const w = await page.evaluate(() => document.documentElement.scrollWidth);
      if (w > 320) wide.push(`${r}: ${w}px`);
    }
    expect(wide).toEqual([]);
  });
});

test.describe("language from the browser", () => {
  test.use({ locale: "hi-IN" });

  test("starts in Hindi when the browser prefers it", async ({ page }) => {
    await page.goto("/settings");
    await expect(page.locator("html")).toHaveAttribute("lang", "hi");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("सेटिंग्स और आपका डेटा");
    await expect(page.getByText(hi["settings.languageDraft"]!)).toBeVisible();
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
