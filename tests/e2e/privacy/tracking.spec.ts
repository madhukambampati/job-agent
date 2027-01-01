import { test, expect, type Page, type Request } from "@playwright/test";
import { readFileSync, writeFileSync } from "node:fs";
import { encodeWav, tone } from "../../../modules/media/src/audio/engine";
import { samplePdf, pdfText } from "../../../modules/pdf-tools/test/samples";

type Tool = { id: string; route: string; groups: string[]; parent?: string };
const tools: Tool[] = JSON.parse(readFileSync("../../test-results/privacy-catalogue.json", "utf8"));
const secret = "Synthetic-DO-NOT-SEND";
const events = ["tool_open", "tool_success", "tool_failure", "tool_download", "tool_share", "coffee_click"];
async function monitor(page: Page, mode: "intercept" | "block" | "observe" = "intercept") {
  const seen: string[] = [], unexpected: string[] = [];
  const records: { body: string; referrer?: string; cookie?: string }[] = [];
  page.on("pageerror", err => unexpected.push(err.name));
  const offSite = /^https?:\/\/(?!127\.0\.0\.1:438[78]\/)/;
  const collector = "http://127.0.0.1:4387/__test_usage";
  async function capture(req: Request) {
    if (req.method() !== "POST" || req.url() !== collector) {
      unexpected.push("unexpected destination");
      return;
    }
    const headers = await req.allHeaders();
    const body = req.postData() ?? "";
    records.push({ body, referrer: headers.referer, cookie: headers.cookie });
    const { payload } = JSON.parse(body);
    seen.push((payload.name ?? "pageview") + " " + payload.url);
  }
  page.on("request", req => {
    if (offSite.test(req.url())) unexpected.push("off-site request");
    if (req.postData() && req.url() !== collector) unexpected.push("unexpected body");
    if (mode === "observe" && new URL(req.url()).pathname === "/__test_usage") {
      void capture(req).catch(() => unexpected.push("unreadable event"));
    }
  });
  if (mode !== "observe") {
    await page.context().route(offSite, r => r.abort());
    await page.context().route(url => url.pathname === "/__test_usage", async r => {
      await capture(r.request());
      if (mode === "block") await r.abort("blockedbyclient");
      else await r.fulfill({ status: 204 });
    });
  }
  function check() {
    expect(unexpected).toEqual([]);
    for (const { body, referrer, cookie } of records) {
      expect(referrer).toBeUndefined();
      expect(cookie).toBeUndefined();
      expect(body).not.toContain(secret);
      const { payload: { name, url } } = JSON.parse(body);
      const tool = tools.find(t => t.route === url);
      expect(Boolean(tool) || url === "/" || url === "/tools").toBe(true);
      if (name) expect(events).toContain(name);
      expect(JSON.parse(body)).toEqual({ type: "event", payload: {
        website: "11111111-2222-4333-8444-555555555555", hostname: "example.invalid", url,
        ...(name ? { name } : {}), ...(name?.startsWith("tool_") ? { data: { tool: tool!.id } } : {}),
      } });
    }
  }
  const count = (name: string) => seen.filter(e => e.startsWith(name + " ")).length;
  return { seen, count, check };
}

test("each available registry entry emits one static open, without an inferred completion", async ({ page }, info) => {
  test.setTimeout(900_000);
  const log = await monitor(page);
  const checked: string[] = [];
  expect(new Set(tools.flatMap(t => t.groups)).size).toBe(19);
  for (const t of tools) {
    const start = log.seen.length;
    await page.goto(t.route + "?secret=" + secret + "#" + secret, { waitUntil: "domcontentloaded" });
    await expect(page.locator("#main h1").first(), t.route).toBeVisible();
    await expect.poll(() => log.seen.slice(start).sort(), { message: t.route }).toEqual(["pageview " + t.route, "tool_open " + t.route]);
    checked.push(t.id);
  }
  expect(log.seen).toHaveLength(2 * tools.length);
  log.check();
  writeFileSync("../../test-results/privacy-opens-" + info.project.name + ".json", JSON.stringify(checked));
});

test("user edits settle once, a second operation counts, examples and route parameters stay out", async ({ page }) => {
  const log = await monitor(page);
  await page.goto("/json-formatter?email=" + secret + "#" + secret, { referer: "http://127.0.0.1:4387/" + secret });
  const text = page.locator("#main textarea").first();
  await page.getByRole("button", { name: "Try an example" }).click();
  await page.waitForTimeout(1550);
  expect(log.count("tool_success")).toBe(0);
  await page.evaluate(value => { document.title = value; history.replaceState(history.state, "", "?q=" + value); }, secret);
  await text.fill('{"x":');
  await text.fill(JSON.stringify({ email: secret + "@example.org", telephone: "123456789", token: secret }));
  await expect.poll(() => log.count("tool_success")).toBe(1);
  await text.fill("{" + secret);
  await expect.poll(() => log.count("tool_failure")).toBe(1);
  await text.fill('{"again":1}');
  await expect.poll(() => log.count("tool_success")).toBe(2);
  expect(log.count("tool_open")).toBe(1);
  expect(log.count("tool_failure")).toBe(1);
  log.check();
});

test("two PDF inputs, one real result, one separate saved file", async ({ page }) => {
  const log = await monitor(page);
  await page.goto("/merge-pdf");
  await page.getByLabel("Choose PDFs", { exact: true }).setInputFiles(await Promise.all(["A","B"].map(async n => ({
    name: secret + n + ".pdf", mimeType: "application/pdf", buffer: Buffer.from(await samplePdf(1, { text: () => secret + n })),
  }))));
  const merge = page.getByRole("button", { name: "Merge 2 PDFs", exact: true });
  await expect(merge).toBeEnabled();
  expect(log.count("tool_success")).toBe(0);
  await merge.click();
  await expect.poll(() => log.count("tool_success")).toBe(1);
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: /^Download .*merged.pdf$/ }).click()]);
  await expect.poll(() => log.count("tool_download")).toBe(1);
  expect(await pdfText(Uint8Array.from(readFileSync(await download.path())))).toEqual([secret + "A", secret + "B"]);
  expect(log.count("tool_success")).toBe(1);
  log.check();
});

test("offline results are not replayed and a blocked endpoint cannot break the tool", async ({ page, context }) => {
  const log = await monitor(page, "block");
  await page.goto("/case-converter");
  const input = page.getByLabel("Text", { exact: true });
  await page.getByLabel("Convert to").selectOption("upper");
  await input.fill(secret);
  const output = page.getByRole("region", { name: "Result", exact: true }).getByLabel("Result", { exact: true });
  await expect(output).toHaveValue(secret.toUpperCase());
  await expect.poll(() => log.count("tool_success")).toBe(1);
  await context.setOffline(true);
  await input.fill("offline");
  await expect(output).toHaveValue("OFFLINE");
  await page.waitForTimeout(1600);
  await context.setOffline(false);
  await page.waitForTimeout(300);
  expect(log.count("tool_success")).toBe(1);
  log.check();
});

test("settings opt-out survives reload and suppresses every event", async ({ page }) => {
  const log = await monitor(page);
  await page.goto("/settings");
  const box = page.locator("#analytics-opt-out");
  await box.check();
  await page.reload();
  await expect(box).toBeChecked();
  await page.goto("/json-formatter");
  await page.locator("#main textarea").first().fill('{"x":1}');
  await page.waitForTimeout(1550);
  log.check(); expect(log.seen).toEqual([]);
});

for (const signal of ["doNotTrack","globalPrivacyControl"]) {
  test(signal + " prevents product tracking", async ({ page }) => {
    await page.addInitScript(key => Object.defineProperty(navigator, key, { value: key === "doNotTrack" ? "1" : true }), signal);
    const log = await monitor(page);
    await page.goto("/image-compressor");
    await expect(page.locator("#main h1").first()).toBeVisible();
    log.check(); expect(log.seen).toEqual([]);
  });
}

test("regular production build has no collector or external requests", async ({ page }) => {
  const log = await monitor(page);
  await page.goto("http://127.0.0.1:4388/json-formatter");
  await page.locator("#main textarea").first().fill(JSON.stringify({ email: secret }));
  await page.waitForTimeout(1550);
  log.check(); expect(log.seen).toEqual([]);
  expect(await page.context().cookies()).toEqual([]);
});

test("calculations only count actual edits and validated results", async ({ page }) => {
  const log = await monitor(page);
  for (const [id, field, value] of [
    ["attendance-calculator", "Classes held so far", "210"],
    ["emi-calculator", "Loan amount", "9999123"],
    ["password-strength-checker", "Password", secret],
  ]) {
    await page.goto("/" + id);
    const input = page.getByLabel(field, { exact: true });
    await input.fill(value); await input.blur();
    await expect.poll(() => log.seen.filter(e => e === "tool_success /" + id).length, { message: id }).toBe(1);
  }
  log.check();
});

test("files and local OCR have static event bodies", async ({ page }) => {
  const log = await monitor(page);
  const file = { name: secret + ".pdf", mimeType: "application/pdf", buffer: Buffer.from(
    await samplePdf(1, { text: () => "This is private invoice text " + secret })) };
  await page.goto("/document-checker");
  await page.getByLabel("Most pages").fill("3");
  await page.getByLabel("Choose files to check", { exact: true }).setInputFiles(file);
  await expect.poll(() => log.seen).toContain("tool_success /document-checker");
  await page.goto("/pdf-ocr");
  await page.getByRole("button", { name: /^Download .* and continue$/ }).click();
  await page.getByLabel("Choose a PDF", { exact: true }).setInputFiles(file);
  await page.getByRole("button", { name: "Recognise text" }).click();
  await expect.poll(() => log.seen).toContain("tool_success /pdf-ocr");
  log.check();
});

test("media and image batch each finish once", async ({ page }) => {
  const log = await monitor(page);
  await page.goto("/audio-converter");
  await page.getByLabel("Choose audio files", { exact: true }).setInputFiles({
    name: secret + ".wav", mimeType: "audio/wav", buffer: Buffer.from(encodeWav(tone(440, 0.5, 44100, 0.25, 1))),
  });
  await page.getByRole("button", { name: /^Convert/ }).click();
  await expect(page.getByRole("heading", { name: "Ready: 1 file" })).toBeVisible();
  await expect.poll(() => log.seen).toContain("tool_success /audio-converter");
  await page.goto("/image-converter");
  await page.getByLabel("Choose images", { exact: true }).setInputFiles(["photo.jpg","photo.png"].map(n =>
    "../../modules/image-tools/test/fixtures/" + n));
  await page.getByRole("button", { name: /^Convert to .*2 images/ }).click();
  await expect.poll(() => log.seen).toContain("tool_success /image-converter");
  expect(log.count("tool_success")).toBe(2);
  log.check();
});

test("SQL reports actual worker outcomes and retains no query", async ({ page }) => {
  const log = await monitor(page);
  await page.goto("/sql-playground");
  const sql = page.getByLabel("SQL", { exact: true });
  const run = page.getByRole("button", { name: "Run", exact: true });
  await sql.fill("select '" + secret + "'");
  await run.click();
  await expect.poll(() => log.count("tool_success")).toBe(1);
  await sql.fill("not sql " + secret); await run.click();
  await expect.poll(() => log.count("tool_failure")).toBe(1);
  log.check();
});

test("support click is an independent event without opening a remote site", async ({ page }) => {
  const log = await monitor(page);
  await page.goto("/");
  const link = page.locator('a[href^="https://buymeacoffee.com/"]').last();
  await link.evaluate(node => node.addEventListener("click", e => e.preventDefault()));
  await link.click();
  await expect.poll(() => log.count("coffee_click")).toBe(1);
  expect(log.count("tool_success")).toBe(0);
  log.check();
});

test("new video export has no file metadata in its event", async ({ page }) => {
  const log = await monitor(page);
  await page.goto("/trim-video");
  await page.getByLabel("Choose a video", { exact: true }).first().setInputFiles("fixtures/clip.mp4");
  await expect(page.getByLabel(/^Preview of /)).toBeVisible();
  await page.getByRole("button", { name: "Trim video", exact: true }).click();
  await expect.poll(() => log.seen, { timeout: 30000 }).toContain("tool_success /trim-video");
  log.check();
});

test("documents, data and a finished checklist require real input", async ({ page }) => {
  const log = await monitor(page);
  for (const [id,value] of [["word-counter", secret],["csv-to-json", "name,amount\n" + secret + ",16"]]) {
    await page.goto("/" + id);
    await page.locator("#main textarea").first().fill(value);
    await expect.poll(() => log.seen).toContain("tool_success /" + id);
  }
  await page.goto("/settlement-planner");
  const tasks = page.locator("#main input[id^=t-]");
  await expect(tasks.first()).toBeVisible();
  const n = await tasks.count();
  for (let i = 0; i < n - 1; i++) await tasks.nth(i).check();
  expect(log.count("tool_success")).toBe(2);
  await tasks.last().check();
  await expect.poll(() => log.seen).toContain("tool_success /settlement-planner");
  log.check();
});

test("collage requires a generated output", async ({ page }) => {
  const log = await monitor(page);
  await page.goto("/collage-maker");
  await page.getByLabel("Add photos", { exact: true }).setInputFiles("../../modules/image-tools/test/fixtures/photo.jpg");
  const save = page.getByRole("button", { name: "Download collage" });
  await expect(save).toBeEnabled();
  expect(log.count("tool_success")).toBe(0);
  const [file] = await Promise.all([page.waitForEvent("download"), save.click()]);
  expect(readFileSync(await file.path()).length).toBeGreaterThan(200);
  await expect.poll(() => log.count("tool_download")).toBe(1);
  await expect.poll(() => log.count("tool_success")).toBe(1);
  log.check();
});

test("a synthetic recording emits success only at stop", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "mediaDevices", { value: { enumerateDevices: async () => [], getUserMedia: async () => {
      const ctx = new AudioContext();
      const output = ctx.createMediaStreamDestination();
      const osc = ctx.createOscillator();
      osc.connect(output); osc.start();
      await ctx.resume();
      return output.stream;
    } } });
  });
  const log = await monitor(page);
  await page.goto("/voice-recorder");
  await page.getByRole("button", { name: "Start recording" }).click();
  await expect(page.getByRole("meter", { name: "Input level" })).toBeVisible();
  await page.waitForTimeout(1250);
  expect(log.count("tool_success")).toBe(0);
  await page.getByRole("button", { name: "Stop", exact: true }).click();
  await expect(page.getByText("Recording 1", { exact: true })).toBeVisible();
  await expect.poll(() => log.count("tool_success")).toBe(1);
  log.check();
});

test("automatic password and model status are not user completions", async ({ page }) => {
  const log = await monitor(page);
  await page.goto("/ai-models");
  await expect.poll(() => log.seen).toContain("tool_open /ai-models");
  await page.goto("/password-generator");
  await expect(page.getByLabel("Generated passwords")).toBeVisible();
  expect(log.count("tool_success")).toBe(0);
  await page.getByRole("button", { name: "Generate", exact: true }).click();
  await expect.poll(() => log.seen).toContain("tool_success /password-generator");
  log.check();
});

test("calendar validation then a calendar file and a separate retry", async ({ page }) => {
  const log = await monitor(page);
  await page.goto("/calendar-event-generator");
  const create = page.getByRole("button", { name: "Create calendar file" });
  await create.click();
  await expect.poll(() => log.count("tool_failure")).toBe(1);
  await page.getByLabel("Event title").fill(secret);
  await page.getByLabel("Start date", { exact: true }).fill("2027-02-01");
  for (const n of [1,2]) {
    await create.click();
    await expect.poll(() => log.count("tool_success")).toBe(n);
  }
  log.check();
});

test("sandbox output and exception stay in the playground", async ({ page }) => {
  // WebKit interception breaks blob workers inside an opaque iframe. Observe
  // requests passively here and exercise the local preview server's HTTP 404.
  const log = await monitor(page, "observe");
  await page.goto("/code-playground");
  const code = page.getByLabel("JavaScript code", { exact: true });
  const run = page.getByRole("button", { name: "Run", exact: true });
  await code.fill('console.log("' + secret + '")');
  await run.click();
  await expect.poll(() => log.count("tool_success")).toBe(1);
  await expect(page.getByRole("log", { name: "Output" })).toHaveText(secret);
  await code.fill('throw new Error("' + secret + '")');
  await run.click();
  await expect.poll(() => log.count("tool_failure")).toBe(1);
  log.check();
});
