import { expect, test } from "./fixtures";
import { expectOfflineCopy } from "./offline-ready";

type Visit = { path: string; heading: string } | { path: string; label: string; value: string };

test("offline during first PDF startup defers sw.js until reconnect", async ({ page, context }) => {
  const attempts: string[] = [], failures: string[] = [];
  context.on("request", request => {
    if (new URL(request.url()).pathname === "/sw.js") attempts.push(request.url());
  });
  context.on("requestfailed", request => {
    if (new URL(request.url()).pathname === "/sw.js") failures.push(request.failure()?.errorText ?? "unknown");
  });
  await page.goto("/powerpoint-to-pdf");
  const picker = page.locator('main input[type="file"]').first();
  await expect(picker).toBeAttached();
  await context.setOffline(true);
  try {
    // Stay disconnected beyond both startup paths, including the no-paint fallback.
    await page.waitForTimeout(3100);
    expect(attempts).toEqual([]);
  } finally {
    await context.setOffline(false);
  }
  await page.waitForFunction(() => navigator.serviceWorker.controller?.state === "activated", null, { polling: 25, timeout: 5000 });
  await context.setOffline(true);
  try {
    expect((await page.reload())?.fromServiceWorker()).toBe(true);
    await expect(picker).toBeAttached();
  } finally {
    await context.setOffline(false);
  }
  expect(failures).toEqual([]);
});

for (const step of ["lookup", "registration"] as const) {
  test(`offline startup recovers from an interrupted worker ${step}`, async ({ page }) => {
    await page.addInitScript(interrupt => {
      const sw = navigator.serviceWorker;
      const lookup = sw.getRegistration.bind(sw);
      const register = sw.register.bind(sw);
      let interrupted = false;
      sw.getRegistration = async scope => {
        performance.mark("worker-lookup");
        if (interrupt === "lookup" && !interrupted) {
          interrupted = true;
          throw new DOMException("Test interruption", "AbortError");
        }
        return lookup(scope);
      };
      sw.register = async (url, options) => {
        performance.mark("worker-register");
        if (interrupt === "registration" && !interrupted) {
          interrupted = true;
          throw new DOMException("Test interruption", "AbortError");
        }
        return register(url, options);
      };
    }, step);
    await page.goto("/fill-pdf-form");
    await expect(page.locator('main input[type="file"]').first()).toBeAttached();
    await page.waitForFunction(() => navigator.serviceWorker.controller?.state === "activated", null, { polling: 25, timeout: 5000 });
    const calls = await page.evaluate(() => performance.getEntriesByType("mark")
      .map(e => e.name).filter(n => n === "worker-lookup" || n === "worker-register"));
    expect(calls).toEqual(step === "lookup"
      ? ["worker-lookup", "worker-lookup", "worker-register"]
      : ["worker-lookup", "worker-register", "worker-lookup", "worker-register"]);
  });
}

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

test("rapid navigation from a Base64 shortcut reuses the loaded editor without a second breadcrumb request", async ({ page }) => {
  const scripts: string[] = [];
  page.on("request", request => {
    const path = new URL(request.url()).pathname;
    if (/^\/assets\/base64-[\w-]+\.js$/.test(path)) scripts.push(path);
  });
  await page.goto("/base64-decode");
  const input = page.getByLabel("Text or Base64", { exact: true });
  await expect(input).toBeEditable();
  await expect(page.getByLabel("Direction")).toHaveValue("decode");
  expect(scripts).toHaveLength(1);
  const crumb = page.getByRole("navigation", { name: "Breadcrumb" }).getByRole("link").last();
  await expect(crumb).toHaveAttribute("href", "/base64");
  await crumb.click();
  await expect(page).toHaveURL(/\/base64$/);
  await expect(page.getByLabel("Direction")).toHaveValue("encode");
  await input.fill("Hello");
  await expect(page.getByRole("region", { name: "Result" }).getByLabel("Result", { exact: true })).toHaveValue("SGVsbG8=");
  expect(scripts).toHaveLength(1);
});

// Exercise cancellation with a breadcrumb that still loads its parent separately.
test("rapid navigation away from a loading breadcrumb keeps the new document", async ({ page }) => {
  await page.goto("/json-minifier");
  const crumb = page.getByRole("navigation", { name: "Breadcrumb" }).getByRole("link").last();
  await expect(crumb).toHaveAttribute("href", "/json-formatter");
  // Keep the destination chunk in flight, even on a fast local server. The
  // old import is cancelled by the browser when the next document starts.
  const chunk = /\/assets\/json-formatter-[\w-]+\.js$/;
  let release!: () => void;
  const barrier = new Promise<void>(resolve => { release = resolve; });
  await page.route(chunk, async route => {
    await barrier;
    await route.continue();
  });
  try {
    const request = page.waitForRequest(chunk);
    await crumb.click();
    await request;
    await expect(page).toHaveURL(/\/json-formatter$/);
    await page.evaluate(() => location.assign("/audio-studio"));
    await expect(page).toHaveURL(/\/audio-studio$/);
    await expect(page.getByRole("slider", { name: / volume$/i }).first()).toBeVisible();
  } finally {
    release();
  }
});

test("offline startup begins at design opt-in before the next navigation", async ({ page, context }) => {
  await page.addInitScript(() => {
    const lookup = navigator.serviceWorker.getRegistration.bind(navigator.serviceWorker);
    navigator.serviceWorker.getRegistration = scope => {
      performance.mark("design-worker-lookup");
      return lookup(scope);
    };
  });
  await page.goto("/design-studio");
  await page.getByRole("button", { name: "Start with a blank page" }).click();
  const name = page.getByLabel("Design name");
  await name.fill("Offline draft");
  const keep = page.getByRole("checkbox", { name: /Keep this design/ });
  await keep.check();
  // The worker may already be installing on a slower first render.
  const started = await page.evaluate(async () =>
    performance.getEntriesByName("design-worker-lookup").length > 0 ||
    (await navigator.serviceWorker.getRegistrations()).length > 0);
  expect(started).toBe(true);
  // Let the 600 ms local draft autosave finish before an offline reload.
  await Promise.all([expectOfflineCopy(page), page.waitForTimeout(900)]);
  await context.setOffline(true);
  try {
    expect((await page.reload())?.fromServiceWorker()).toBe(true);
    await expect(name).toHaveValue("Offline draft");
  } finally { await context.setOffline(false); }
});

// Hold the cold lookup on the first page only. Observe the actual registration
// even if a browser cancels a fetch before reporting a network event.
for (const action of ["a file selection", "a viewport resize"]) {
  test(`${action} followed immediately by navigation leaves registration to the destination`, async ({ page, context }) => {
    const failures: string[] = [];
    context.on("requestfailed", request => {
      if (new URL(request.url()).pathname === "/sw.js") failures.push(request.failure()?.errorText ?? "unknown");
    });
    await page.addInitScript(() => {
      if (location.pathname === "/file-inspector") {
        const lookup = ServiceWorkerContainer.prototype.getRegistration;
        const release = new Promise<void>(resolve => {
          window.addEventListener("release-lookup", () => resolve(), { once: true });
        });
        ServiceWorkerContainer.prototype.getRegistration = async function (...args) {
          performance.mark("holding-lookup");
          await release;
          return lookup.apply(this, args);
        };
      }
      const register = ServiceWorkerContainer.prototype.register;
      ServiceWorkerContainer.prototype.register = function (...args) {
        performance.mark("registration-start");
        return register.apply(this, args);
      };
    });
    await page.goto("/file-inspector");
    await page.waitForFunction(() => performance.getEntriesByName("holding-lookup").length > 0);
    if (action === "a file selection") {
      const picker = page.locator('main input[type="file"]').first();
      await picker.setInputFiles({ name: "example.txt", mimeType: "text/plain", buffer: Buffer.from("test content") });
      await expect(page.getByText("example.txt", { exact: true }).first()).toBeVisible();
    } else {
      await page.evaluate(() => window.addEventListener("resize", () => performance.mark("resized"), { once: true }));
      const { width, height } = page.viewportSize()!;
      await page.setViewportSize({ width: width + 40, height });
      await page.waitForFunction(() => performance.getEntriesByName("resized").length > 0);
    }
    await page.evaluate(() => window.dispatchEvent(new Event("release-lookup")));
    // Allow the actual storage lookup to finish before going to the next page.
    await page.evaluate(() => navigator.serviceWorker.getRegistrations().then(() => undefined));
    const attempts = () => page.evaluate(() => performance.getEntriesByName("registration-start").length);
    expect(await attempts()).toBe(0);
    await page.goto("/tools");
    await expect(page.locator("#tool-search")).toBeVisible();
    await expectOfflineCopy(page);
    expect(await attempts()).toBe(1);
    await context.setOffline(true);
    try {
      expect((await page.reload())?.fromServiceWorker()).toBe(true);
      await expect(page.locator("#tool-search")).toBeVisible();
    } finally { await context.setOffline(false); }
    expect(failures).toEqual([]);
  });
}

test("settlement checklist starts offline before the first edit and survives two quick reloads", async ({ page, context }) => {
  const failures: string[] = [];
  const responses: number[] = [];
  context.on("requestfailed", request => {
    if (new URL(request.url()).pathname === "/sw.js") failures.push(request.failure()?.errorText ?? "unknown");
  });
  context.on("response", response => {
    if (new URL(response.url()).pathname === "/sw.js") responses.push(response.status());
  });
  await page.addInitScript(() => {
    const register = ServiceWorkerContainer.prototype.register;
    ServiceWorkerContainer.prototype.register = function (...args) {
      performance.mark("checklist-start");
      return register.apply(this, args);
    };
    document.addEventListener("change", () => performance.mark("first-edit"), { once: true, capture: true });
  });
  await page.goto("/settlement-planner");
  const remember = page.getByLabel(/Remember my progress/);
  const bank = page.getByLabel("Open a bank account");
  await page.getByLabel(/I'm an international student/).check();
  await page.getByLabel("Apply for your Social Insurance Number (SIN)").check();
  await expect(page.getByText(/^1 of \d+ done$/)).toBeVisible();
  // Inspect ordering without waiting for a worker or changing navigation timing.
  expect(await page.evaluate(() => performance.getEntriesByType("mark")
    .map(m => m.name).filter(name => name === "first-edit" || name === "checklist-start")))
    .toEqual(["checklist-start", "first-edit"]);
  await page.reload();
  await expect(page.getByText(/^0 of \d+ done$/)).toBeVisible();
  await expect(remember).not.toBeChecked();
  await remember.check();
  await bank.check();
  await page.reload();
  await expect(bank).toBeChecked();
  // WebKit may finish activation while replacing the document. The new
  // navigation can use the active worker even if the outgoing page got the
  // controllerchange event. Verify the registration and cache first, then
  // require an actual worker response and controlled page without network.
  await expect.poll(() => page.evaluate(async () => {
    const registration = await navigator.serviceWorker.getRegistration();
    return registration?.active?.state === "activated" && (await caches.match("/", { ignoreVary: true }))?.ok;
  }), { timeout: 15_000 }).toBe(true);
  expect(responses).toContain(200);
  await context.setOffline(true);
  try {
    expect((await page.reload())?.fromServiceWorker()).toBe(true);
    await expectOfflineCopy(page);
    await expect(bank).toBeChecked();
    await remember.uncheck();
    expect(await page.evaluate(() => localStorage.getItem("newcomer.plan.done"))).toBeNull();
  } finally {
    await context.setOffline(false);
  }
  expect(failures).toEqual([]);
});

test("320 px pass-through avoids starting a worker while leaving the settlement checklist or Flashcards", async ({ page, context }) => {
  await page.setViewportSize({ width: 320, height: 844 });
  const failures: string[] = [];
  context.on("requestfailed", request => {
    if (new URL(request.url()).pathname === "/sw.js") failures.push(request.failure()?.errorText ?? "unknown");
  });
  await page.addInitScript(() => {
    window.addEventListener("toolkit:offline-use", () => performance.mark("editor-start"));
  });
  for (const path of ["/settings", "/settlement-planner", "/flashcards", "/subnet-calculator"]) {
    await page.goto(path);
    await expect(page.locator("#main h1").first()).toBeVisible();
    await expect(page.locator("main.prerender")).toHaveCount(0);
    await page.evaluate(() => document.fonts.ready.then(() => true));
    if (path === "/settlement-planner" || path === "/flashcards") {
      expect(await page.evaluate(() => performance.getEntriesByName("editor-start").length), path).toBe(0);
    }
  }
  await page.waitForFunction(() => navigator.serviceWorker.controller?.state === "activated", null, { timeout: 15_000 });
  await context.setOffline(true);
  try {
    expect((await page.reload())?.fromServiceWorker()).toBe(true);
    await expectOfflineCopy(page);
  } finally {
    await context.setOffline(false);
  }
  expect(failures).toEqual([]);
});
