import { readFile } from "node:fs/promises";
import { careerKitLive, techVisualLive } from "../../../apps/web/src/lib/products";
import { ar } from "../../../apps/web/src/i18n/ar";
import { es } from "../../../apps/web/src/i18n/es";
import { hi } from "../../../apps/web/src/i18n/hi";
import { te } from "../../../apps/web/src/i18n/te";
import { expect, test } from "./fixtures";

test.skip(careerKitLive || techVisualLive, "This suite checks the public release with CareerKit and embedded labs disabled.");

const panel = 'section[aria-labelledby="ecosystem-heading"]';
const techVisualSite = "https://techvisual.pages.dev/";
const localLinks = 'a[href^="/careers"], a[href^="/techvisual"]';
const blockedLinks = localLinks + ', a[href*="techvisual.pages.dev"]';
const productNames = /TechVisual Labs|Job Search and Application Tracker/i;
const queries = ["TechVisual", "job search", "CareerKit"];

test("the ecosystem links to TechVisual and AppDoctor while CareerKit stays unavailable", async ({ page }) => {
  await page.goto("/");
  const ecosystem = page.locator(panel);
  const rows = ecosystem.getByRole("listitem");
  await expect(rows).toHaveCount(4);
  const careers = rows.filter({ hasText: "CareerKit" });
  await expect(careers.getByText("Match your resume to roles and track applications.", { exact: true })).toBeVisible();
  await expect(careers.getByText(/^Coming soon$/i)).toBeVisible();
  await expect(careers.locator('a,button,[role="button"],[role="link"],[tabindex]')).toHaveCount(0);
  expect(await careers.evaluate(el => el.tabIndex)).toBeLessThan(0);
  for (const name of ["Toolkit", "AppDoctor", "TechVisual"]) {
    await expect(rows.filter({ hasText: name }).getByText("Live", { exact: true })).toBeVisible();
  }
  const appDoctor = ecosystem.getByRole("link", { name: /AppDoctor/ });
  await expect(appDoctor).toHaveAttribute("href", /^https:\/\/appdoctor\.pages\.dev\/?$/);
  await expect(appDoctor).toHaveAttribute("target", "_blank");
  await expect(appDoctor).toHaveAttribute("rel", /\bnoreferrer\b/);
  await expect(page.locator(localLinks)).toHaveCount(0);
  await expect(page.locator('a[href*="techvisual.pages.dev"]')).toHaveCount(1);
  const techVisual = ecosystem.getByRole("link", { name: /TechVisual/ });
  await expect(techVisual).toHaveAttribute("href", techVisualSite);
  await expect(techVisual).toHaveAttribute("target", "_blank");
  await expect(techVisual).toHaveAttribute("rel", /\bnoopener\b/);
  await expect(techVisual).toHaveAttribute("rel", /\bnoreferrer\b/);
  // Keep CI independent of the external site while verifying a real click and tab isolation.
  await page.context().route(techVisualSite, route => route.fulfill({ contentType: "text/html", body: "<title>TechVisual</title>" }));
  const opened = page.waitForEvent("popup");
  await techVisual.click();
  const destination = await opened;
  await expect(destination).toHaveURL(techVisualSite);
  expect(await destination.evaluate(() => window.opener === null && document.referrer === "")).toBe(true);
  await destination.close();
  await ecosystem.getByRole("link", { name: /Toolkit/ }).click();
  await expect(page).toHaveURL(/\/tools$/);
  await expect(page.locator('a[data-tool-result][href="/merge-pdf"]')).toBeVisible();
  await expect(page.locator(blockedLinks)).toHaveCount(0);
});

test("neither search, navigation nor the Academy offers a pending product", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Menu", exact: true }).click();
  const menu = page.getByRole("dialog", { name: "Menu" });
  await expect(menu.locator('a[href="/learn"]')).toBeVisible();
  await expect(menu.locator(blockedLinks)).toHaveCount(0);
  await menu.getByRole("button", { name: "Close menu" }).click();
  const search = page.getByRole("combobox", { name: "Search tools", exact: true });
  const suggestions = page.getByRole("region", { name: "Search suggestions" });
  for (const query of queries) {
    await search.fill(query);
    await expect(suggestions).toBeVisible();
    await expect(suggestions.locator(blockedLinks)).toHaveCount(0);
    await expect(suggestions.locator("[data-live-result]").filter({ hasText: productNames })).toHaveCount(0);
  }
  await search.press("Enter");
  for (const query of queries) {
    await page.locator("#tool-search").fill(query);
    await expect(page.locator(blockedLinks)).toHaveCount(0);
    await expect(page.locator("[data-tool-name]").filter({ hasText: productNames })).toHaveCount(0);
  }
  for (const [path, name] of [["/learn", "Learning Academy"], ["/code-playground", "JavaScript Playground"]] as const) {
    await page.goto(path);
    await expect(page.locator("#main h1")).toHaveText(name);
    await expect(page.locator(blockedLinks)).toHaveCount(0);
  }
  await page.goto("/learn/how-the-web-works/urls-and-dns");
  await expect(page.getByLabel("Notes for this lesson", { exact: false })).toBeVisible();
  await expect(page.locator(blockedLinks)).toHaveCount(0);
});

test("saved work stays available for backup, restore and deletion without reopening Careers", async ({ page }) => {
  await page.goto("/settings");
  await page.getByLabel(/Protect the backup/).waitFor();
  const sample = JSON.stringify({ notes: "Synthetic pending product test" });
  await page.evaluate(async example => {
    localStorage.setItem("careers.remember", "on");
    await new Promise<void>((resolve, reject) => {
      const open = indexedDB.open("platform");
      open.onsuccess = () => {
        const db = open.result;
        const tx = db.transaction("kv", "readwrite");
        tx.objectStore("kv").put(example, "careers.workspace");
        tx.oncomplete = () => { db.close(); resolve(); };
        tx.onabort = () => reject(tx.error);
      };
      open.onerror = () => reject(open.error);
    });
  }, sample);
  await page.reload();
  await page.getByLabel(/Protect the backup/).uncheck();
  await expect(page.locator(blockedLinks)).toHaveCount(0);
  const exported = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download backup" }).click();
  const backup = JSON.parse(await readFile(await (await exported).path(), "utf8"));
  expect(backup.data.kv["careers.workspace"]).toBe(sample);

  // A backup made from an in-memory workspace predates any choice to keep it on this device.
  delete backup.data.localStorage["careers.remember"];
  await page.evaluate(() => localStorage.removeItem("careers.remember"));
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Choose backup file" }).click();
  await (await chooser).setFiles({ name: "workspace.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(backup)) });
  await page.getByRole("button", { name: "Restore this backup" }).click();
  await page.getByRole("checkbox", { name: /I understand this replaces/ }).check();
  await page.getByRole("button", { name: "Restore backup now", exact: true }).click();
  const reloaded = page.waitForEvent("load");
  await page.getByRole("button", { name: "Reload to finish" }).click();
  await reloaded;
  await page.getByLabel(/Protect the backup/).waitFor();
  expect(await page.evaluate(() => localStorage.getItem("careers.remember"))).toBe("on");
  await expect(page.locator(blockedLinks)).toHaveCount(0);

  await page.goto("/my-data");
  const remove = page.getByRole("button", { name: "Delete Careers workspace" });
  await expect(remove).toBeVisible();
  await expect(page.locator(blockedLinks)).toHaveCount(0);
  page.once("dialog", d => void d.accept());
  await remove.click();
  await expect(page.getByText(/Deleted Careers workspace/)).toBeVisible();
  await page.reload();
  await expect(page.getByRole("heading", { name: "Saved on this device" })).toBeVisible();
  await expect(remove).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem("careers.remember"))).toBeNull();
});

test("older favourites and recents cannot reopen hidden tools", async ({ page }) => {
  await page.addInitScript(() => {
    if (location.pathname !== "/") return;
    const ids = JSON.stringify(["job-search", "techvisual", "word-counter"]);
    localStorage.setItem("site.favourites", ids);
    sessionStorage.setItem("site.recent", ids);
  });
  await page.goto("/");
  for (const id of ["fav-heading", "recent-heading"]) {
    const section = page.locator(`section[aria-labelledby="${id}"]`);
    await expect(section.locator('a[href="/word-counter"]')).toBeVisible();
    await expect(section.locator(blockedLinks)).toHaveCount(0);
  }
  for (const route of ["/recent", "/my-data"]) {
    await page.goto(route);
    await expect(page.locator('main a[href="/word-counter"]')).toBeVisible();
    await expect(page.locator(blockedLinks)).toHaveCount(0);
    await expect(page.locator("main")).not.toContainText(productNames);
  }
});

test("the sitemap and direct links exclude both products and local labs", async ({ page, baseURL, guard }) => {
  const sitemap = await page.request.get("/sitemap.xml");
  expect(sitemap.status()).toBe(200);
  const xml = await sitemap.text();
  expect(xml).toContain("<urlset");
  expect(xml).not.toMatch(/\/(careers|techvisual)(?:\/|<)/i);
  if (baseURL!.startsWith("https:")) expect(xml).toContain("/learn</loc>");
  for (const path of ["/careers?view=find", "/careers?view=tracker", "/techvisual", "/techvisual/web-request", "/techvisual/load-balancing", "/techvisual/tokenization/"]) {
    const url = new URL(path, baseURL);
    for (const target of [url.href, "/unavailable", "/unavailable" + url.search]) guard.expectedNotFound.add(new URL(target, baseURL).href);
    const response = await page.goto(path);
    if (url.protocol === "https:") expect(response?.status(), path).toBe(404);
    // Workers can return a bare 404. A local Vite fallback must render the app's not-found page.
    if (url.hostname.endsWith(".workers.dev")) {
      await expect(page.locator("body")).toContainText(/page not found|^\s*not found\s*$/i);
    } else {
      await expect(page.locator("#main h1")).toHaveText("Page not found");
    }
    await expect(page.locator('main input, main canvas, main form, main [role="tablist"]')).toHaveCount(0);
    await expect(page.locator(blockedLinks)).toHaveCount(0);
  }
});

test("localized release badges fit a narrow phone including right-to-left text", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 844 });
  await page.goto("/");
  const ecosystem = page.locator(panel);
  for (const [locale, messages] of Object.entries({ te, hi, es, ar })) {
    await page.getByRole("banner").getByRole("combobox").selectOption(locale);
    await expect(page.locator("html")).toHaveAttribute("lang", locale);
    await expect(ecosystem.getByText(messages.soon!, { exact: true })).toHaveCount(1);
    await expect(ecosystem.getByText(messages["home.live"]!, { exact: true })).toHaveCount(3);
    await expect(ecosystem.locator(localLinks)).toHaveCount(0);
    await expect(ecosystem.getByRole("link", { name: /TechVisual/ })).toHaveAttribute("href", techVisualSite);
    await page.evaluate(() => document.fonts.ready.then(() => true));
    expect(await page.evaluate(() => document.documentElement.scrollWidth), locale).toBeLessThanOrEqual(320);
  }
});
