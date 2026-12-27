import { expect, test } from "./fixtures";
import { expectOfflineCopy } from "./offline-ready";

type Visit = { path: string; heading: string } | { path: string; label: string; value: string };

test("rapid navigation after a colour scheme change keeps the new page available offline", async ({ page, context }) => {
  const failures: string[] = [];
  context.on("requestfailed", request => {
    if (new URL(request.url()).pathname === "/sw.js") failures.push(request.failure()?.errorText ?? "unknown failure");
  });
  const root = page.locator("html");
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/tools");
  await expect(root).toHaveClass(/dark/);
  await page.emulateMedia({ colorScheme: "light" });
  await expect(root).toHaveClass(/light/);
  await page.evaluate(() => localStorage.setItem("vite-ui-theme", "light"));
  await page.emulateMedia({ colorScheme: "dark" });
  await page.reload();
  await expect(page.locator("#main h1")).toHaveText("All tools");
  await expect(root).toHaveClass(/light/);
  const search = async () => {
    await page.locator("#tool-search").fill("invigilator");
    await expect(page.locator("a[data-tool-result]")).toHaveAttribute("href", "/exam-seating-plan");
  };
  await search();
  await expectOfflineCopy(page);
  await context.setOffline(true);
  try {
    expect((await page.reload())?.fromServiceWorker()).toBe(true);
    await search();
  } finally {
    await context.setOffline(false);
  }
  expect(failures).toEqual([]);
});

const sequences: Record<string, Visit[]> = {
  calculators: [
    { path: "/fd-calculator", label: "Maturity amount", value: "1,41,477.82" },
    { path: "/ppf-calculator", label: "Total deposited", value: "22,50,000.00" },
    { path: "/gold-price-calculator", label: "Total to pay", value: "1,13,300.00" },
    { path: "/land-area-converter", label: "Gunta (121 sq yd)", value: "40" },
  ],
  "PDF and text tools": [
    { path: "/pdf-attachments", heading: "PDF Attachment Extractor" },
    { path: "/pdf-color-check", heading: "PDF Colour Space Checker" },
    { path: "/pdf-size-analyzer", heading: "PDF Size Analyser" },
    { path: "/text-cleaner", heading: "Text Cleaner and Case Converter" },
    { path: "/work-hours-tracker", heading: "Student Work Hours Tracker (Canada)" },
    { path: "/string-escaper", heading: "String Escaper" },
    { path: "/remove-accents", heading: "Remove Accents" },
  ],
};

// Start each sequence in its own empty browser context. Waiting for the worker
// between visits would hide the cancellation on the outgoing document.
for (const [name, visits] of Object.entries(sequences)) {
  test(`rapid navigation through ${name} finishes loading without cancelling sw.js`, async ({ page, context }) => {
    const loaded: string[] = [];
    const failures: string[] = [];
    await page.addInitScript(() => {
      window.addEventListener("load", () => {
        if (document.querySelector("template#app-assets") && !document.querySelector('script[type="module"],link[rel="modulepreload"]')) {
          performance.mark("document-loaded-before-modules");
        }
      }, { once: true });
    });
    page.on("load", () => loaded.push(new URL(page.url()).pathname));
    context.on("requestfailed", request => {
      if (new URL(request.url()).pathname === "/sw.js") failures.push(request.failure()?.errorText ?? "unknown failure");
    });

    for (const visit of visits) {
      // In WebKit a result could render while the native load event never fired.
      const response = await page.goto(visit.path, { waitUntil: "load" });
      expect(response?.status(), visit.path).toBe(200);
      expect(await page.evaluate(() => performance.getEntriesByName("document-loaded-before-modules").length)).toBe(1);
      if ("heading" in visit) {
        await expect(page.locator("#main h1:visible")).toHaveText(visit.heading);
      } else {
        const result = page.getByRole("region", { name: "Result", exact: true });
        await expect(result.locator(`dd[data-label="${visit.label}"]`)).toHaveText(visit.value);
      }
    }

    await expect.poll(() => page.evaluate(() => navigator.serviceWorker.controller?.state)).toBe("activated");
    expect(loaded).toEqual(visits.map(visit => visit.path));
    expect(failures, "failed service worker script requests").toEqual([]);
  });
}
