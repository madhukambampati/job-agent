import { readFile } from "node:fs/promises";
import { PDFDict, PDFDocument, PDFName } from "@cantoo/pdf-lib";
import { pdfText, samplePdf } from "../../../modules/pdf-tools/test/samples";
import { expect, test } from "./fixtures";
import { expectOfflineCopy } from "./offline-ready";

test("offline OCR models survive leaving right after the first download", async ({ page }) => {
  let requests = 0;
  page.on("request", request => { if (new URL(request.url()).pathname.startsWith("/models/")) requests++; });
  await page.goto("/image-to-text");
  const approval = page.getByRole("button", { name: /^Download .* and continue$/ });
  await expect(approval).toBeVisible();
  expect(requests).toBe(0);
  await approval.click();
  const picker = page.getByLabel("Choose images", { exact: true });
  await expect(picker).toBeAttached({ timeout: 60_000 });
  const downloaded = requests;
  expect(downloaded).toBeGreaterThan(0);
  // No artificial wait for worker activation. Leave as soon as the tool is ready.
  await page.goto("/ai-models");
  const models = page.getByRole("region", { name: "Stored models" });
  await expect(models.getByText(/^Stored, /)).toHaveCount(2);
  await page.goto("/image-to-text");
  await expect(picker).toBeAttached();
  await expect(approval).toHaveCount(0);
  expect(requests).toBe(downloaded);
});

test("the first offline reload can search immediately on worker activation", async ({ page, context }) => {
  await page.goto("/tools");
  const search = async () => {
    await page.locator("#tool-search").fill("invigilator");
    await expect(page.locator("a[data-tool-result]")).toHaveAttribute("href", "/exam-seating-plan");
  };
  await search();
  // Do not poll caches or wait for network idle. The first active controller
  // must already have the directory, its image and the lazy keyword index.
  await page.waitForFunction(() => navigator.serviceWorker.controller?.state === "activated", null, { polling: 20, timeout: 5000 });
  await context.setOffline(true);
  try {
    expect((await page.reload())?.fromServiceWorker()).toBe(true);
    await search();
    await page.locator("main header").evaluate(async header => {
      const src = getComputedStyle(header).backgroundImage.match(/url\("([^"]+)"\)/)?.[1];
      if (!src) throw new Error("Missing directory image");
      const image = new Image();
      image.src = src;
      await image.decode();
    });
  } finally {
    await context.setOffline(false);
  }
});

test("offline startup on a new PDF page does not depend on animation frames", async ({ page, context }) => {
  // Reproduce a throttled WebKit tab. Leave timers, storage, network and
  // the service worker untouched. The reload uses real animation frames.
  await page.addInitScript(() => {
    if (performance.getEntriesByType("navigation").some(entry => (entry as PerformanceNavigationTiming).type === "reload")) return;
    const original = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = fn => document.querySelector("body > main.prerender")
      ? original(fn) : window.setTimeout(() => fn(performance.now()), 6500);
  });
  await page.goto("/merge-pdf");
  const button = page.getByRole("button", { name: "Merge PDFs", exact: true });
  await expect(button).toBeVisible();
  await page.waitForFunction(() => navigator.serviceWorker.controller?.state === "activated", null, { polling: 20, timeout: 5000 });
  await context.setOffline(true);
  try {
    expect((await page.reload())?.fromServiceWorker()).toBe(true);
    await expect(button).toBeVisible();
  } finally {
    await context.setOffline(false);
  }
});

test("Sign PDF can open and sign a document after the first offline reload", async ({ page, context }) => {
  const buffer = Buffer.from(await samplePdf(2, { size: [300, 640] }));
  await page.goto("/sign-pdf");
  await page.waitForFunction(() => navigator.serviceWorker.controller?.state === "activated", null, { polling: 20, timeout: 5000 });
  await context.setOffline(true);
  try {
    expect((await page.reload())?.fromServiceWorker()).toBe(true);
    await page.getByLabel("Choose a PDF", { exact: true }).setInputFiles({ name: "sample.pdf", mimeType: "application/pdf", buffer });
    await page.getByLabel("Your name").fill("Jamie Example");
    await expect(page.locator("[data-sign-mark]")).toBeVisible();
    await page.getByRole("button", { name: "Save signed PDF" }).click();
    const download = page.waitForEvent("download");
    await page.getByRole("button", { name: "Download sample-signed.pdf" }).click();
    const bytes = new Uint8Array(await readFile((await (await download).path())!));
    expect(await pdfText(bytes)).toEqual(["PAGE-1", "PAGE-2"]);
    const doc = await PDFDocument.load(bytes);
    expect(doc.getPages().map(p => p.node.Resources()?.lookupMaybe(PDFName.of("XObject"), PDFDict)?.keys().length ?? 0)).toEqual([1, 0]);
  } finally {
    await context.setOffline(false);
  }
});

test("SQLite can run its first query after the first offline reload", async ({ page, context }) => {
  await page.goto("/sql-playground");
  await expect(page.getByRole("status").filter({ hasText: "Ready." })).toBeVisible();
  await page.waitForFunction(() => navigator.serviceWorker.controller?.state === "activated", null, { polling: 20, timeout: 5000 });
  await context.setOffline(true);
  try {
    expect((await page.reload())?.fromServiceWorker()).toBe(true);
    await expect(page.getByRole("status").filter({ hasText: "Ready." })).toBeVisible();
    await page.getByLabel("SQL", { exact: true }).fill("SELECT 3 * 7 AS sample");
    await page.getByRole("button", { name: "Run", exact: true }).click();
    await expect(page.getByRole("region", { name: "Result", exact: true }).getByText("21", { exact: true })).toBeVisible();
  } finally {
    await context.setOffline(false);
  }
});

test("an offline copy is refreshed when a new worker takes over a controlled page", async ({ page }) => {
  await page.goto("/tools");
  await expect(page.locator("#tool-search")).toBeVisible();
  await expectOfflineCopy(page);
  await page.reload();
  await expect(page.locator("#tool-search")).toBeVisible();
  await expectOfflineCopy(page);
  // Model retirement of the old worker's copy in this isolated browser context.
  const background = await page.locator("main header").evaluate(header =>
    getComputedStyle(header).backgroundImage.match(/url\("([^"]+)"\)/)?.[1],
  );
  expect(background).toBeTruthy();
  const removed = await page.evaluate(async src => {
    for (const key of await caches.keys()) {
      if (key.startsWith("precache-")) await (await caches.open(key)).delete(src, { ignoreVary: true });
    }
    const missing = !(await caches.match(src, { ignoreVary: true }));
    navigator.serviceWorker.dispatchEvent(new Event("controllerchange"));
    return missing;
  }, background!);
  expect(removed).toBe(true);
  await expect.poll(() => page.evaluate(async src => !!(await caches.match(src, { ignoreVary: true }))?.ok, background!)).toBe(true);
});

// Exercise the browser's offline switch, with no route mocks or synthetic responses.
// A page already in memory can work even when a new document cannot reach the worker.
for (const [path, title] of [["/tools", "All tools"], ["/id-card-maker", "Page not found"]] as const) {
  test(`a controlled navigation to ${path} loads from the worker while offline`, async ({ context, page }) => {
    await page.goto("/tools");
    // A visible input can precede the lazy keyword index. Exercise a keyword
    // absent from tool titles and descriptions on both sides of the reload.
    const search = async () => {
      await page.locator("#tool-search").fill("invigilator");
      const results = page.locator("a[data-tool-result]");
      await expect(results).toHaveCount(1);
      await expect(results).toHaveAttribute("href", "/exam-seating-plan");
    };
    await search();
    await expectOfflineCopy(page);
    const background = await page.locator("main header").evaluate(header =>
      getComputedStyle(header).backgroundImage.match(/url\("([^"]+)"\)/)?.[1],
    );
    expect(background).toBeTruthy();
    await expect.poll(() => page.evaluate(async src => !!(await caches.match(src, { ignoreVary: true }))?.ok, background!)).toBe(true);

    await context.setOffline(true);
    try {
      await expect.poll(() => page.evaluate(() => navigator.onLine)).toBe(false);
      const response = await page.goto(path);
      expect(response?.fromServiceWorker()).toBe(true);
      expect(response?.status()).toBe(200); // The worker returns the cached shell even for an unknown route.
      await expect(page).toHaveURL(path);
      await expect(page.locator("#main h1")).toHaveText(title);
      expect(await page.evaluate(() => navigator.onLine)).toBe(false);
      if (path === "/id-card-maker") await page.getByRole("link", { name: "Go to all tools" }).click();
      await expect(page.getByRole("searchbox").first()).toBeEnabled();
      await search();
      await page.evaluate(async src => {
        const image = new Image();
        image.src = src;
        await image.decode();
      }, background!);
    } finally {
      await context.setOffline(false);
    }
    await expect.poll(() => page.evaluate(() => navigator.onLine)).toBe(true);
    const online = await page.goto("/tools");
    expect(online?.ok()).toBe(true);
    await expect(page.getByRole("searchbox").first()).toBeVisible();
  });
}

for (const path of ["/code-playground", "/learn/how-the-web-works/rest-and-json"]) {
  test(`offline code execution stays isolated on ${path} after a first visit`, async ({ page, context }) => {
    await page.goto(path);
    const editor = page.getByLabel("JavaScript code", { exact: true });
    await expect(editor).toBeVisible();
    await expectOfflineCopy(page);
    await context.setOffline(true);
    try {
      expect((await page.reload())?.fromServiceWorker()).toBe(true);
      const sandbox = page.locator('iframe[title="Code sandbox"]');
      await expect(sandbox).toHaveAttribute("sandbox", "allow-scripts");
      await editor.fill("console.log(6 * 7, typeof fetch, typeof indexedDB, typeof localStorage)");
      await page.getByRole("button", { name: "Run", exact: true }).click();
      await expect(page.getByRole("log", { name: "Output" })).toHaveText("42 undefined undefined undefined");
      await page.getByRole("button", { name: "Reset code" }).click();
      await expect(page.getByRole("log", { name: "Output" })).toHaveText("Output appears here.");
    } finally {
      await context.setOffline(false);
    }
  });
}

test("a tool keeps header aliases available offline without requesting the search index on entry", async ({ page, context }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const indexes: string[] = [];
  page.on("request", request => {
    if (new URL(request.url()).pathname.includes("tool-keywords")) indexes.push(request.url());
  });
  await page.goto("/settlement-planner");
  const input = page.locator("#global-search");
  await expect(input).toBeVisible();
  await expectOfflineCopy(page);
  expect(indexes).toEqual([]);
  await context.setOffline(true);
  try {
    expect((await page.reload())?.fromServiceWorker()).toBe(true);
    await input.fill("invigilator");
    await expect(page.locator('header [role="option"][href="/exam-seating-plan"]')).toBeVisible();
    expect(indexes).toHaveLength(1);
  } finally { await context.setOffline(false); }
});
