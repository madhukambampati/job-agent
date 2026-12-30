import { readFile } from "node:fs/promises";
import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { expectOfflineCopy } from "./offline-ready";

const shift = async (p: Page, day: number, hours: number) => {
  await p.getByLabel("Date", { exact: true }).fill("2026-12-" + day);
  await p.getByLabel("Hours worked").fill(String(hours));
  await p.getByLabel("Employer (optional)").fill("Test " + day);
  await p.getByRole("button", { name: "Add shift" }).click();
};
const fillCard = async (p: Page, text: string) => {
  await p.getByLabel("Front (question)").fill(text);
  await p.getByLabel("Back (answer)").fill("Answer " + text);
};
const submitCard = (p: Page) => p.getByRole("button", { name: "Add card", exact: true }).click();
const card = async (p: Page, text: string) => { await fillCard(p, text); await submitCard(p); };
const notes = (p: Page) => p.getByLabel(/Notes for this lesson/);
const completed = "I've completed this lesson";
const bank = "Open a bank account", help = "Save 211 for local help", scams = "Learn the common scams aimed at newcomers";
type Scenario = {
  route: string; prefix: string; consent: RegExp; prepare?: (p: Page) => Promise<void>;
  first: (p: Page) => Promise<void>; later: (p: Page) => Promise<void>;
  other?: (p: Page) => Promise<void>; verify?: (p: Page) => Promise<void>;
};

const cases: Scenario[] = [
  {
    route: "/work-hours-tracker", prefix: "newcomer.hours.", consent: /Remember my hours/,
    first: p => shift(p, 14, 5), other: p => shift(p, 15, 6), later: p => shift(p, 16, 4),
    verify: async p => { await expect(p.getByRole("list", { name: "Weeks" })).toContainText("Counted: 15 h"); },
  },
  {
    route: "/settlement-planner", prefix: "newcomer.plan.", consent: /Remember my progress/,
    first: p => p.getByLabel(bank).check(), other: p => p.getByLabel(help).check(), later: p => p.getByLabel(scams).check(),
    verify: async p => { for (const name of [bank, help, scams]) await expect(p.getByLabel(name)).toBeChecked(); },
  },
  {
    route: "/flashcards", prefix: "student.cards", consent: /Remember my cards/,
    first: p => card(p, "Initial question"), other: p => card(p, "B question"), later: p => card(p, "A question"),
    verify: async p => { for (const name of ["Initial question", "A question", "B question"]) await expect(p.getByText(name, { exact: true })).toBeVisible(); },
  },
  {
    route: "/learn/software-testing-fundamentals", prefix: "learn.", consent: /Remember my progress/,
    prepare: p => p.getByRole("link", { name: "Start the course", exact: true }).click(),
    first: p => notes(p).fill("Original note"), other: p => notes(p).fill("Edited note"), later: p => p.getByLabel(completed).check(),
    verify: async p => { await expect(notes(p)).toHaveValue("Edited note"); await expect(p.getByLabel(completed)).toBeChecked(); },
  },
  {
    route: "/bill-splitter", prefix: "finance.expenses.", consent: /Remember this group/,
    prepare: p => p.getByLabel(/Shared expenses/).check(),
    first: p => p.getByLabel("Name of person 1").fill("Test one"), later: p => p.getByLabel("Name of person 2").fill("Test two"),
  },
  {
    route: "/invoice-generator", prefix: "invoice.", consent: /Remember my business details/,
    first: p => p.getByLabel("Business or your name").fill("Test studio"), later: p => p.getByLabel("Business or your name").fill("Later studio"),
  },
  {
    route: "/markdown-editor", prefix: "md.draft", consent: /Keep draft in this browser/,
    first: p => p.getByLabel("Markdown source").fill("Private example"), later: p => p.getByLabel("Markdown source").fill("Second example"),
  },
];

async function backup(p: Page, prefix: string) {
  await p.getByLabel(/Protect the backup/).uncheck();
  const download = p.waitForEvent("download");
  await p.getByRole("button", { name: "Download backup" }).click();
  const raw = await readFile((await (await download).path())!, "utf8");
  return Object.keys(JSON.parse(raw).data.localStorage).filter(key => key.startsWith(prefix));
}

for (const c of cases) {
  async function start(p: Page) {
    await p.goto(c.route);
    await c.prepare?.(p);
    await p.getByLabel(c.consent).check();
    await c.first(p);
  }
  test("clear revokes saving in an open tab " + c.route, async ({ page, context }) => {
    await start(page);
    const settings = await context.newPage();
    await settings.goto("/settings");
    expect((await backup(settings, c.prefix)).length).toBeGreaterThan(0);
    settings.once("dialog", d => void d.accept());
    const reload = settings.waitForEvent("load");
    await settings.getByRole("main").getByRole("button", { name: "Clear all site data" }).click();
    await reload;
    await expect(page.getByLabel(c.consent)).not.toBeChecked();
    await c.later(page);
    await settings.reload();
    expect(await backup(settings, c.prefix)).toEqual([]);
  });
  if (c.other && c.verify) test("independent edits survive reloading both tabs " + c.route, async ({ page, context }) => {
    await start(page);
    const b = await context.newPage();
    await b.goto(page.url());
    await expect(b.getByLabel(c.consent)).toBeChecked();
    await c.other!(b);
    await page.bringToFront();
    await c.later(page);
    await c.verify!(b);
    await Promise.all([page.reload(), b.reload()]);
    await c.verify!(page);
    await c.verify!(b);
  });
}

test("settlement checklist starts offline setup before opt-in and keeps both tabs after reload", async ({ page, context }) => {
  const failures: string[] = [];
  context.on("requestfailed", request => {
    if (new URL(request.url()).pathname === "/sw.js") failures.push(request.failure()?.errorText ?? "unknown");
  });
  await page.addInitScript(() => {
    window.addEventListener("toolkit:offline-use", () => performance.mark("checklist-start"));
  });
  await page.goto("/settlement-planner");
  const marks = () => page.evaluate(() => performance.getEntriesByName("checklist-start").length);
  await page.getByLabel(bank).check();
  expect(await marks()).toBe(1);
  expect(await page.evaluate(() => ["remember", "done", "student"].map(key =>
    localStorage.getItem("newcomer.plan." + key)))).toEqual([null, null, null]);
  await page.getByLabel(/Remember my progress/).check();
  await expect.poll(marks).toBe(1);
  const other = await context.newPage();
  await other.goto(page.url());
  await expect(other.getByLabel(bank)).toBeChecked();
  await other.getByLabel(help).check();
  await page.bringToFront();
  await page.getByLabel(scams).check();
  await expect(other.getByLabel(scams)).toBeChecked();
  expect(await marks()).toBe(1);
  await Promise.all([page.reload(), other.reload()]);
  await Promise.all([expectOfflineCopy(page), expectOfflineCopy(other)]);
  await context.setOffline(true);
  try {
    for (const tab of [page, other]) {
      expect((await tab.reload())?.fromServiceWorker()).toBe(true);
      for (const item of [bank, help, scams]) await expect(tab.getByLabel(item)).toBeChecked();
    }
  } finally {
    await context.setOffline(false);
  }
  expect(failures).toEqual([]);
});

test("an immediate reload keeps even a queued checklist edit", async ({ page, context }) => {
  await page.goto("/settlement-planner");
  await page.getByLabel(/Remember my progress/).check();
  // Delay the lock in a second tab to deterministically exercise navigation before save.
  const other = await context.newPage();
  await other.goto("/settlement-planner");
  await other.evaluate(() => new Promise<void>(ready => {
    void navigator.locks.request("toolkit:remembered", () => new Promise<void>(release => {
      window.addEventListener("pagehide", () => release(), { once: true });
      ready();
    }));
  }));
  await page.getByLabel(bank).check();
  await page.reload();
  await expect(page.getByLabel(bank)).toBeChecked();
  await other.close();
});

test("submitting cards concurrently keeps both after a reload", async ({ page, context }) => {
  await page.goto("/flashcards");
  await page.getByLabel(/Remember my cards/).check();
  const b = await context.newPage();
  await b.goto(page.url());
  await expect(b.getByLabel(/Remember my cards/)).toBeChecked();
  const tabs = [page, b];
  const verify = async (expected: string[]) => {
    for (const p of tabs) {
      await expect(p.getByText(`${expected.length} cards · ${expected.length} due now`)).toBeVisible();
      for (const text of expected) await expect(p.getByText(text, { exact: true })).toBeVisible();
    }
  };
  // Finish typing first so the two saves can race even if one form renders more slowly.
  await Promise.all([fillCard(page, "Alpha"), fillCard(b, "Beta")]);
  await Promise.all(tabs.map(submitCard));
  await verify(["Alpha", "Beta"]);
  await Promise.all(tabs.map(p => p.reload()));
  await verify(["Alpha", "Beta"]);

  await Promise.all([card(page, "Gamma"), card(b, "Delta")]);
  await verify(["Alpha", "Beta", "Gamma", "Delta"]);
  await Promise.all(tabs.map(p => p.reload()));
  await verify(["Alpha", "Beta", "Gamma", "Delta"]);
});

test("Flashcards starts offline setup on a direct visit and on field use after another document", async ({ page }) => {
  await page.addInitScript(() => {
    window.addEventListener("toolkit:offline-use", () => performance.mark("cards-start"));
  });
  const marks = () => page.evaluate(() => performance.getEntriesByName("cards-start").length);
  await page.goto("/flashcards");
  await expect.poll(marks).toBe(1);
  await page.goto("/settings");
  await expect(page.locator("#main h1").first()).toBeVisible();
  await page.goto("/flashcards");
  const front = page.getByLabel("Front (question)");
  await expect(front).toBeVisible();
  expect(await marks()).toBe(0);
  await front.fill("First question");
  await page.getByLabel("Back (answer)").fill("First answer");
  expect(await marks()).toBe(1);
  await expect(page.getByLabel(/Remember my cards/)).not.toBeChecked();
  expect(await page.evaluate(() => localStorage.getItem("student.cards"))).toBeNull();
});

test("a stale checklist read cannot erase a different tab's saved step", async ({ page, context }) => {
  await page.goto("/settlement-planner");
  await page.getByLabel(bank).check();
  const saved = () => page.evaluate(() => Object.fromEntries(
    Object.entries(localStorage).filter(([key]) => key.startsWith("newcomer.plan.")),
  ));
  expect(await saved()).toEqual({});
  await page.getByLabel(/Remember my progress/).check();
  const before = await saved();
  const other = await context.newPage();
  await other.goto(page.url());
  await expect(other.getByLabel(bank)).toBeChecked();
  await other.getByLabel(help).check();
  await expect(page.getByLabel(help)).toBeChecked();

  // Simulate delayed propagation on just the first read of the changed value.
  // Both tabs still use real Web Locks, writes, storage events and reloads.
  const after = await saved();
  const changed = Object.keys(after).filter(key => after[key] !== before[key]);
  expect(changed).toHaveLength(1);
  const key = changed[0]!;
  await page.evaluate(({ key, previous }) => {
    document.addEventListener("click", () => {
      const read = Storage.prototype.getItem;
      Storage.prototype.getItem = function (k) {
        if (this !== localStorage || k !== key) return read.call(this, k);
        Storage.prototype.getItem = read;
        document.documentElement.dataset.staleRead = "yes";
        return previous;
      };
    }, { once: true, capture: true });
  }, { key, previous: before[key] ?? null });
  await page.getByLabel(scams).check();
  await expect(page.locator("html")).toHaveAttribute("data-stale-read", "yes");
  await expect(other.getByLabel(scams)).toBeChecked();
  await Promise.all([page.reload(), other.reload()]);
  for (const tab of [page, other]) {
    for (const name of [bank, help, scams]) await expect(tab.getByLabel(name)).toBeChecked();
  }
  await other.getByLabel(/Remember my progress/).uncheck();
  await expect(page.getByLabel(/Remember my progress/)).not.toBeChecked();
  await expect.poll(saved).toEqual({});
});
