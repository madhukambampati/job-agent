import { expect, expectAccessible, test } from "./fixtures";

// Phase 17: installable app, per-page metadata built for each tool, robots.txt.

test.describe("install and search metadata", () => {
  test.skip(({ isMobile }) => isMobile, "Build output doesn't depend on the viewport; the mobile run covers the pages themselves.");

  test("the web app manifest and its icons are served", async ({ page, request }) => {
    await page.goto("/");
    await expect(page.locator('link[rel="manifest"]')).toHaveAttribute("href", "/manifest.webmanifest");
    const res = await request.get("/manifest.webmanifest");
    expect(res.ok()).toBe(true);
    const m = await res.json();
    expect(m).toMatchObject({ display: "standalone", start_url: "/", scope: "/" });
    expect(m.icons.length).toBeGreaterThanOrEqual(3);
    for (const icon of m.icons) {
      const r = await request.get(icon.src);
      expect(r.ok(), icon.src).toBe(true);
      expect(r.headers()["content-type"]).toContain("image/png");
    }
    const touch = await request.get(await page.locator('link[rel="apple-touch-icon"]').getAttribute("href") ?? "");
    expect(touch.ok()).toBe(true);
  });

  test("the Cloudflare headers file sends the page's own CSP, frame-ancestors and HSTS (QA audit)", async ({ page, request, baseURL }) => {
    // On Cloudflare, _headers is configuration rather than a public file. Check the actual
    // response there; the local Vite server instead exposes the built configuration.
    const hosted = new URL(baseURL!).protocol === "https:";
    const response = await request.get(hosted ? "/" : "/_headers");
    const text = hosted ? `Content-Security-Policy: ${response.headers()["content-security-policy"]}\nStrict-Transport-Security: ${response.headers()["strict-transport-security"]}` : await response.text();
    await page.goto("/");
    const meta = await page.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute("content");
    expect(meta).toContain("connect-src 'self'");
    expect(text).toContain(`Content-Security-Policy: ${meta}; frame-ancestors 'self'`);
    expect(text).toContain("Strict-Transport-Security: max-age=31536000");
    expect(text).not.toContain("%CSP%");
  });

  test("tool pages are served with their own title and description before any script runs", async ({ request }) => {
    for (const [route, title, words] of [
      ["/merge-pdf", "Merge PDF", "Join several PDFs"],
      ["/image-resizer", "Image Resizer", "Resize"],
      ["/settings", "Settings and your data", "no account"],
    ] as const) {
      const html = await (await request.get(route)).text();
      expect(html, route).toContain(`<title>${title} · `);
      expect(html, route).toMatch(new RegExp(`<meta name="description" content="[^"]*${words}`));
      expect(html, route).toContain(`<h1>${title}</h1>`);
    }
    const home = await (await request.get("/")).text();
    expect(home).not.toContain('class="prerender"');
  });

  test("the footer links to the licence notices, and every served package's licence is listed", async ({ page, request }) => {
    await page.goto("/");
    const link = page.getByRole("contentinfo").getByRole("link", { name: "Open-source licences" });
    await expect(link).toHaveAttribute("href", "/licenses/THIRD_PARTY_NOTICES.txt");
    const response = await request.get("/licenses/THIRD_PARTY_NOTICES.txt");
    expect(response.status()).toBe(200);
    expect(response.headers()["content-type"]).toContain("text/plain");
    const notices = await response.text();
    expect(notices).toContain("third-party-licenses.txt");
    const full = await (await request.get("/licenses/third-party-licenses.txt")).text();
    for (const pkg of ["react ", "pdfjs-dist ", "libheif-js ", "mediabunny ", "tesseract.js ", "@fontsource-variable/noto-sans-arabic "]) expect(full).toContain(`\n${pkg}`);
    expect(full).toMatch(/Permission is hereby granted/);
  });

  test("plain text pages have a real root favicon instead of an HTML fallback", async ({ request }) => {
    const icon = await request.get("/favicon.ico", { maxRedirects: 0 });
    expect(icon.status()).toBe(200);
    expect(icon.headers()["content-type"]).toMatch(/^image\/(x-icon|vnd\.microsoft\.icon)\b/i);
    const bytes = await icon.body();
    expect([...bytes.subarray(0, 6)]).toEqual([0, 0, 1, 0, 1, 0]);
    const offset = bytes.readUInt32LE(18);
    const png = await request.get("/favicon.png");
    expect(png.status()).toBe(200);
    expect(bytes.subarray(offset, offset + bytes.readUInt32LE(14))).toEqual(await png.body());
  });

  test("robots.txt allows crawling", async ({ request }) => {
    const res = await request.get("/robots.txt");
    expect(res.ok()).toBe(true);
    expect(await res.text()).toContain("User-agent: *\nAllow: /");
  });
});

test("a prerendered page becomes the working app, and the description follows navigation", async ({ page }) => {
  await page.goto("/merge-pdf");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Merge PDF");
  // The plain summary from the build is gone once the app starts: exactly one h1, and the tool works.
  await expect(page.locator("main.prerender")).toHaveCount(0);
  await expect(page.getByLabel("Choose PDFs", { exact: true })).toBeAttached();
  const description = page.locator('meta[name="description"]');
  await expect(description).toHaveAttribute("content", /^Join several PDFs/);
  await expect(page).toHaveTitle(/^Merge PDF · /);

  // In-app navigation: leaving the tool restores the site's description, coming back sets it again.
  await page.getByRole("navigation", { name: "Breadcrumb" }).getByRole("link", { name: "Home" }).click();
  await expect(description).toHaveAttribute("content", /^Free PDF, image, video/);
  await page.goBack();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Merge PDF");
  await expect(description).toHaveAttribute("content", /^Join several PDFs/);
  await expectAccessible(page);
});

test("Settings offers to install the site when the browser allows it", async ({ page }) => {
  await page.goto("/settings");
  // Without the browser's install event, Settings explains where to find install in the menu.
  await expect(page.getByText(/use your browser's menu/)).toBeVisible();

  // Chromium fires beforeinstallprompt when a site is installable; stand in for it here.
  await page.evaluate(() => {
    const e = new Event("beforeinstallprompt", { cancelable: true }) as Event & Record<string, unknown>;
    e.prompt = async () => { (window as unknown as { prompted: boolean }).prompted = true; };
    e.userChoice = Promise.resolve({ outcome: "accepted" });
    window.dispatchEvent(e);
  });
  const install = page.getByRole("button", { name: "Install as an app" });
  await expect(install).toBeVisible();
  await expectAccessible(page);
  await install.click();
  expect(await page.evaluate(() => (window as unknown as { prompted?: boolean }).prompted)).toBe(true);
  await expect(page.getByText("Installed as an app on this device.")).toBeVisible();
});
