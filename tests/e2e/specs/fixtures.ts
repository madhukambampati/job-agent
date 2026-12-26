import { test as base, expect, type ConsoleMessage, type Page, type Request } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

export const productionOrigin = "https://toolkit-ondevice.pages.dev";
const visitorURL = productionOrigin + "/api/visitors";

// macOS WebKit at 3x can report missing system images even on a blank
// page with a native media element. Verify the exact diagnostics in that
// browser session, including the count. Never accept errors from app scripts.
function nativeIcon(message: ConsoleMessage, origin: string) {
  if (message.type() !== "error" || message.location().url) return;
  const match = /^Button failed to load, iconName = (invalid|pip|airplay)-placard, layoutTraits = \[MacOSLayoutTraits Inline\], src = blob:(.+)\/[a-f0-9-]{36}$/.exec(message.text());
  if (match?.[2] === origin) return match[1];
}

/**
 * Every test records network requests and console errors. After the test it fails if any
 * request went to a different origin (privacy) or the page logged a CSP violation or an
 * uncaught error.
 */
export const test = base.extend<{ guard: { requests: string[]; expectedNotFound: Set<string>; expectedOcrParameters: string[]; checkMediaControls: (tags: ("audio" | "video")[]) => Promise<void> } }>({
  guard: [async ({ page, baseURL, context, browserName }, use, testInfo) => {
    const requests: string[] = [];
    const problems: string[] = [];
    const expectedNotFound = new Set<string>();
    const expectedOcrParameters: string[] = [];
    const visitorChecks: Promise<void>[] = [];
    const pdfSuite = /^(?:pdf-.*|qa-pdf-fixes|document-workflows|file-to-pdf|sign-drag|qa-new-tools|private-ai)\.spec\.ts$/.test(testInfo.file.split(/[\\/]/).pop()!);
    const origin = new URL(baseURL!).origin;
    const routes = new Set<string>();
    const mediaIcons: string[] = [], referenceIcons: string[] = [];
    const checkMediaControls = async (tags: ("audio" | "video")[]) => {
      if (browserName !== "webkit" || process.platform !== "darwin" || testInfo.project.use.deviceScaleFactor !== 3) return;
      const blank = await context.newPage();
      try {
        blank.on("console", m => {
          const name = nativeIcon(m, "null");
          if (name) referenceIcons.push(name);
        });
        await blank.setContent(tags.map(tag => '<' + tag + ' controls></' + tag + '>').join(""));
        // Allow the native controls to paint before reading their errors.
        await blank.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
      } finally { await blank.close(); }
      if (referenceIcons.length) testInfo.annotations.push({ type: "WebKit native control reference", description: referenceIcons.join(", ") });
    };
    if (pdfSuite) {
      // Include subresources and worker activity. Never record document bytes, cookies
      // or query strings in the report. The production counter's empty read is allowed.
      context.on("request", r => {
        const url = new URL(r.url());
        if (!/^https?:$/.test(url.protocol)) return;
        if (url.origin !== origin) problems.push("off-origin PDF request");
        if (unexpectedTransfer(r)) problems.push("unexpected PDF transfer");
        if (r.isNavigationRequest() && /^\/[a-z0-9-]+$/.test(url.pathname)) routes.add(url.pathname);
      });
      context.on("response", r => {
        if (r.headers()["set-cookie"]) problems.push("PDF response set a cookie");
      });
    }
    page.on("request", (r) => {
      requests.push(r.url());
      if (r.url() === visitorURL && (r.method() !== "POST" || unexpectedTransfer(r))) {
        problems.push("unexpected visitor request");
      }
    });
    // Rapid navigation can cancel a read before the browser has raw headers.
    // Check every outgoing request above, then inspect cookies and credentials
    // on completed reads. Keep the actual values out of any failure reports.
    page.on("requestfinished", r => {
      if (r.url() !== visitorURL) return;
      visitorChecks.push(r.allHeaders().then(h => {
        if (h.cookie || h.authorization || h.referer
          || Object.keys(h).some(name => name.startsWith("x-") && name !== "x-toolkit-visitors")) {
          problems.push("unexpected visitor headers");
        }
      }).catch(() => { problems.push("could not inspect visitor headers"); }));
    });
    page.on("console", (m) => {
      const icon = referenceIcons.length && nativeIcon(m, origin);
      if (icon) { mediaIcons.push(icon); return; }
      if (m.type() === "error" && !(expectedNotFound.has(m.location().url) && /Failed to load resource: the server responded with a status of 404/.test(m.text()))) problems.push(`console: ${m.text()}`);
    });
    page.on("pageerror", (e) => problems.push(`pageerror: ${e.message}`));
    await use({ requests, expectedNotFound, expectedOcrParameters, checkMediaControls });
    expect(mediaIcons.sort(), "media diagnostics must match bare WebKit controls").toEqual(referenceIcons.sort());
    await Promise.all(visitorChecks);
    if (pdfSuite) {
      expect((await context.cookies()).length, "browser cookies after PDF flow").toBe(0);
      testInfo.annotations.push({ type: "routes", description: [...routes].join(" ") });
    }
    // Sandboxed lessons create opaque-origin blob workers locally. Network origins must match exactly.
    const foreign = requests.filter((u) => !u.startsWith("data:") && !u.startsWith("blob:null/") && new URL(u).origin !== origin);
    expect(foreign, "requests to other origins").toEqual([]);
    // Tesseract writes legacy model configuration warnings to stderr. Match the entire
    // diagnostic list in those tests. Every other case still expects an empty list.
    expect(problems, "console errors / CSP violations").toEqual(
      expectedOcrParameters.map(name => "console: Warning: Parameter not found: " + name),
    );
  }, { auto: true }],
});

export { expect };

/** The production footer reads totals with a bodyless POST. It is only a read
 * if WebDriver sends the correct header to that exact URL, with no payload.
 * The origin check above still inspects every request, including this one. */
export function unexpectedTransfer(r: Request): boolean {
  if (r.postDataBuffer()) return true;
  if (r.method() === "GET" || r.method() === "HEAD") return false;
  const h = r.headers();
  return r.method() !== "POST" || r.url() !== visitorURL
    || h["x-toolkit-visitors"] !== "read" || !!h.referer || !!h.authorization
    || !!h.cookie || !!h["content-type"] || Number(h["content-length"] ?? "0") !== 0;
}

/** Serious and critical axe (WCAG 2.1 A and AA) violations, after entrance animations settle. */
export async function seriousViolations(page: Page): Promise<string[]> {
  // Let entrance animations settle first: mid-fade text reads as low contrast. CSS/WAAPI animations
  // show in getAnimations(); JS-driven ones (framer-motion) only as changing inline styles, so wait
  // until those are unchanged between two polls.
  await page.waitForFunction(
    () => {
      const w = window as unknown as { __styleSnapshot?: string };
      const snap = [...document.querySelectorAll<HTMLElement>("[style]")].map((e) => e.style.cssText).join("|");
      // A continuously moving discovery marquee has no settled end; finite entrances still must settle.
      const stable = w.__styleSnapshot === snap && document.getAnimations().every((a) => a.playState !== "running" || a.effect?.getTiming().iterations === Infinity);
      w.__styleSnapshot = snap;
      return stable;
    },
    undefined,
    { polling: 150 },
  );
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  const serious = results.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  return serious.map((v) => `${v.id}: ${v.help} (${v.nodes.length}) ${v.nodes.slice(0, 3).map((n) => n.target.join(" ")).join(" | ")}`);
}

export async function expectAccessible(page: Page) {
  expect(await seriousViolations(page)).toEqual([]);
}
