import { test as base, expect, type Page } from "@playwright/test";
import { createServer, get } from "node:http";
import { readFileSync } from "node:fs";
import { onRequest } from "../../../functions/api/tool-usage.js";
import { samplePdf, pdfText } from "../../../modules/pdf-tools/test/samples";

const secret = "Synthetic-Private-42";
const production = "https://toolkit-ondevice.pages.dev";
type Fixture = { origin: string; events: string[] };

// Playwright interception omits some Chromium fetch metadata. Read the actual
// headers on loopback instead. Only static GETs go to the local Vite preview.
// The production URL is used inside a Request object, never as a fetch target.
const test = base.extend<{ daily: Fixture }>({
  daily: async ({ context }, provide) => {
    const events: string[] = [], problems: string[] = [];
    const server = createServer(async (req, res) => {
      if (req.method === "GET" && !req.url?.startsWith("/api/")) {
        get({ host: "127.0.0.1", port: 4389, path: req.url }, reply => {
          res.writeHead(reply.statusCode ?? 500, reply.headers);
          reply.pipe(res);
        }).on("error", () => { res.writeHead(502); res.end(); });
        return;
      }
      try {
        if (req.url !== "/api/tool-usage" || req.method !== "POST") throw Error();
        const headers = new Headers(req.headers as Record<string, string>);
        const from = headers.get("origin");
        if (from === origin) headers.set("origin", production);
        else if (from !== "null") problems.push("unexpected origin");
        if (headers.get("sec-fetch-site") !== "same-origin") problems.push("missing same-origin metadata");
        if (headers.get("x-toolkit-usage") !== "1" || headers.get("content-type") !== "application/json") problems.push("unexpected protocol");
        if (headers.has("cookie") || headers.has("referer") || headers.has("authorization") ||
            [...headers.values()].some(value => value.includes(secret))) problems.push("sensitive header");
        let body = "";
        for await (const chunk of req) body += chunk;
        const request = new Request(production + req.url, { method: "POST", headers, body });
        const db = {
          prepare() {
            return {
              run: async () => ({ success: true }),
              bind: (day: string, tool: string, event: string) => ({
                run: async () => {
                  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) problems.push("unexpected day");
                  if (body !== JSON.stringify(tool ? { tool, event } : { event })) problems.push("unexpected payload");
                  events.push((tool + " " + event).trim());
                  return { success: true, meta: { changes: 1 } };
                },
              }),
            };
          },
        };
        const response = await onRequest({ request, env: { TOOL_USAGE: "1", VISITORS: db } });
        if (response.status !== 204 || response.headers.has("set-cookie")) problems.push("handler rejected request or set cookie");
        res.writeHead(response.status); res.end();
      } catch {
        problems.push("unexpected request or invalid envelope");
        res.writeHead(400); res.end();
      }
    });
    await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
    const address = server.address();
    if (!address || typeof address === "string") throw Error("Missing loopback port");
    const origin = "http://127.0.0.1:" + address.port;
    await context.route(url => /^https?:$/.test(url.protocol) && url.origin !== origin, route => {
      problems.push("off-site request");
      return route.abort();
    });
    context.on("page", p => p.on("pageerror", () => problems.push("page error")));
    try { await provide({ origin, events }); }
    finally {
      server.closeAllConnections();
      server.close();
      expect(problems).toEqual([]);
    }
  },
});

async function optIn(page: Page, { origin }: Fixture) {
  await page.goto(origin + "/settings");
  const box = page.locator("#usage-opt-in");
  await expect(box).not.toBeChecked();
  await box.check();
  await page.reload();
  await expect(box).toBeChecked();
}

async function edit(page: Page, value: string) {
  await page.locator("#main textarea").first().fill(value);
}

test("first visit lets the tool run before consent and counts only subsequent results", async ({ page, daily }) => {
  await page.goto(daily.origin + "/json-formatter");
  const prompt = page.getByTestId("usage-prompt");
  await expect(prompt).toBeVisible();
  await expect(prompt.getByRole("link")).toHaveAttribute("href", /\/privacy#analytics$/);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.emulateMedia({ media: "print" });
  await expect(prompt).toBeHidden();
  await page.emulateMedia({ media: "screen" });
  await expect(prompt).toBeVisible();
  const input = page.locator("#main textarea").first();
  await input.click();
  await input.fill(JSON.stringify({ before: secret }));
  await expect(page.locator("#main textarea[readonly]").first()).toHaveValue(/"before"/);
  await expect(prompt).toBeVisible();
  expect(daily.events).toEqual([]);
  await prompt.getByRole("button", { name: "Allow counts", exact: true }).click();
  await expect(prompt).toBeHidden();
  // A pending result produced before consent cannot become eligible during its debounce.
  await page.waitForTimeout(1650);
  expect(daily.events).toEqual([]);
  await edit(page, JSON.stringify({ after: secret }));
  await expect.poll(() => daily.events).toEqual(["json-formatter success"]);
  await page.reload();
  await expect(input).toBeVisible();
  await expect(prompt).toBeHidden();
  await page.goto(daily.origin + "/settings");
  await expect(page.locator("#usage-opt-in")).toBeChecked();
  expect(daily.events).toEqual(["json-formatter success"]);
});

test("No thanks persists across tabs and visits until changed in Settings", async ({ page, context, daily }) => {
  await page.goto(daily.origin + "/");
  const prompt = page.getByTestId("usage-prompt");
  await expect(prompt).toBeVisible();
  const tool = await context.newPage();
  await tool.goto(daily.origin + "/json-formatter");
  await expect(tool.getByTestId("usage-prompt")).toBeVisible();
  await page.bringToFront();
  await prompt.getByRole("button", { name: "No thanks", exact: true }).click();
  await expect(prompt).toBeHidden();
  await tool.bringToFront();
  await expect(tool.getByTestId("usage-prompt")).toBeHidden();
  await tool.reload();
  await edit(tool, JSON.stringify({ private: secret }));
  await expect(tool.locator("#main textarea[readonly]").first()).toHaveValue(/"private"/);
  await tool.waitForTimeout(1650);
  await expect(tool.getByTestId("usage-prompt")).toBeHidden();
  expect(daily.events).toEqual([]);
  await optIn(tool, daily);
  await tool.goto(daily.origin + "/json-formatter");
  await edit(tool, '{"next":1}');
  await expect.poll(() => daily.events).toEqual(["json-formatter success"]);
  await expect(tool.getByTestId("usage-prompt")).toBeHidden();
});

for (const signal of ["globalPrivacyControl", "doNotTrack"]) {
  test("first visit respects " + signal + " without asking to share", async ({ page, daily }) => {
    await page.addInitScript(key => {
      Object.defineProperty(navigator, key, { get: () => key === "doNotTrack" ? "1" : true });
    }, signal);
    await page.goto(daily.origin + "/json-formatter");
    await edit(page, '{"count":0}');
    await expect(page.locator("#main textarea[readonly]").first()).toHaveValue(/"count"/);
    await page.waitForTimeout(1650);
    await expect(page.getByTestId("usage-prompt")).toBeHidden();
    await page.goto(daily.origin + "/settings");
    await expect(page.locator("#usage-opt-in")).toBeDisabled();
    expect(daily.events).toEqual([]);
  });
}

test("D1 is off initially, counts settled outcomes once and stops after a same-tab withdrawal", async ({ page, daily }) => {
  const { origin, events } = daily;
  await page.goto(origin + "/json-formatter");
  await edit(page, '{"default":true}');
  await page.waitForTimeout(1650);
  expect(events).toEqual([]);
  await optIn(page, daily);
  await page.goto(origin + "/json-formatter?token=" + secret + "#" + secret, { referer: origin + "/" + secret });
  await page.evaluate(value => { document.title = value; }, secret);
  await edit(page, '{"temporary":');
  await edit(page, JSON.stringify({ email: secret + "@example.org", password: secret }));
  await expect.poll(() => events).toEqual(["json-formatter success"]);
  await edit(page, "{" + secret);
  await expect.poll(() => events).toEqual(["json-formatter success", "json-formatter failure"]);
  await edit(page, '{"pending":true}');
  await page.goto(origin + "/settings");
  const out = page.locator("#analytics-opt-out"), box = page.locator("#usage-opt-in");
  await out.check();
  await expect(box).toBeDisabled();
  await out.uncheck();
  await page.reload();
  await expect(box).not.toBeChecked();
  await page.goto(origin + "/json-formatter");
  await edit(page, '{"after":true}');
  await page.waitForTimeout(1650);
  expect(events).toEqual(["json-formatter success", "json-formatter failure"]);
});

test("D1 cancels pending work across tabs even on prompt re-consent", async ({ page, context, daily }) => {
  await optIn(page, daily);
  const tool = await context.newPage();
  await tool.goto(daily.origin + "/json-formatter");
  await edit(tool, '{"first":1}');
  await expect.poll(() => daily.events).toEqual(["json-formatter success"]);
  await edit(tool, '{"pending":1}');
  const box = page.locator("#usage-opt-in");
  await box.uncheck();
  await box.check();
  await tool.bringToFront();
  await tool.waitForTimeout(1650);
  expect(daily.events).toEqual(["json-formatter success"]);
  await edit(tool, '{"second":1}');
  await expect.poll(() => daily.events).toEqual(["json-formatter success", "json-formatter success"]);
});

test("D1 records a finished PDF and its download without disclosing files", async ({ page, daily }) => {
  await optIn(page, daily);
  await page.goto(daily.origin + "/merge-pdf");
  await page.getByLabel("Choose PDFs", { exact: true }).setInputFiles(await Promise.all(["A", "B"].map(async suffix => ({
    name: secret + suffix + ".pdf", mimeType: "application/pdf",
    buffer: Buffer.from(await samplePdf(1, { text: () => secret + suffix })),
  }))));
  const merge = page.getByRole("button", { name: "Merge 2 PDFs", exact: true });
  await expect(merge).toBeEnabled();
  expect(daily.events).toEqual([]);
  await merge.click();
  await expect.poll(() => daily.events).toEqual(["merge-pdf success"]);
  const [file] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: /^Download .*merged.pdf$/ }).click()]);
  expect(await pdfText(Uint8Array.from(readFileSync(await file.path())))).toEqual([secret + "A", secret + "B"]);
  await expect.poll(() => daily.events).toEqual(["merge-pdf success", "merge-pdf download"]);
});
