import { readFile } from "node:fs/promises";
import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { decodePlan } from "../../../modules/studios/src/creator/model";

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const keep = (page: Page) => page.getByLabel("Keep calendar and favorites on this device");
const title = (page: Page) => page.getByLabel("Post title");
const post = (page: Page, name: string) => page.getByText(name, { exact: true });

async function calendar(page: Page) {
  await page.goto("/creator-hub");
  const target = button(page, "Content calendar");
  await target.click();
  // A saved post can exist inside an inactive panel. Check the actual switch first.
  await expect(target).toHaveAttribute("aria-current", "page");
  await expect(title(page)).toBeVisible();
}
async function draft(page: Page, name: string) {
  await title(page).fill(name);
  await page.getByLabel("Planned date").fill("2027-01-04");
}
async function add(page: Page, name: string) {
  await draft(page, name);
  await button(page, "Add post").click();
  await expect(post(page, name)).toBeVisible();
}
async function download(page: Page, name: string) {
  const file = page.waitForEvent("download");
  await button(page, name).click();
  return readFile((await (await file).path())!, "utf8");
}
async function backup(page: Page): Promise<string | undefined> {
  await page.getByLabel(/Protect the backup/).uncheck();
  const data = JSON.parse(await download(page, "Download backup")).data;
  return data.localStorage["studio.creator.planner"];
}

test("calendar workspace fits a narrow screen and opens by keyboard in each language", async ({ page }) => {
  const { default: messages } = await import("../../../scripts/i18n/tool-phrases.json", { with: { type: "json" } });
  await page.setViewportSize({ width: 320, height: 740 });
  await page.goto("/creator-hub");
  for (const [i, locale] of ["en", "te", "hi", "es", "ar"].entries()) {
    const tx = (key: string) => messages.find(row => row[0] === key)?.[i] ?? key;
    await page.locator(".ch-filters > select").selectOption(locale);
    const nav = page.getByRole("navigation", { name: tx("Creator workspace") });
    const target = nav.getByRole("button", { name: tx("Content calendar"), exact: true });
    await expect(target).toBeVisible();
    // Check before Playwright can auto-scroll a hidden last button into place.
    expect(await nav.evaluate(el => el.scrollWidth <= el.clientWidth), locale).toBe(true);
    expect(await nav.getByRole("button").evaluateAll(items => items.every(b =>
      b.clientHeight >= 44 && b.scrollWidth <= b.clientWidth && b.scrollHeight <= b.clientHeight)), locale).toBe(true);
    await target.press("Enter");
    await expect(target).toHaveAttribute("aria-current", "page");
    await expect(page.getByRole("heading", { name: tx("Content calendar"), exact: true })).toBeFocused();
    await expect(page.getByLabel(tx("Post title"))).toBeVisible();
    await button(page, tx("Hook library")).click();
  }
});

test("clearing from Settings removes the calendar, favorites and old download in another tab", async ({ page, context }) => {
  await page.goto("/creator-hub");
  await page.getByRole("button", { name: /^Favorite:/ }).first().click();
  await button(page, "Content calendar").click();
  await add(page, "First calendar QA");
  await keep(page).check();
  await button(page, "Export calendar and favorites").click();
  await expect(button(page, "Download creator-plan.json")).toBeVisible();
  await button(page, "Edit: First calendar QA").click();

  const settings = await context.newPage();
  await settings.goto("/settings");
  expect(decodePlan((await backup(settings))!).stars).toHaveLength(1);
  settings.once("dialog", dialog => void dialog.accept());
  const loaded = settings.waitForEvent("load");
  await settings.getByRole("main").getByRole("button", { name: "Clear all site data" }).click();
  await loaded;
  await expect(keep(page)).not.toBeChecked();
  await expect(post(page, "First calendar QA")).toHaveCount(0);
  await expect(title(page)).toHaveValue("");
  await expect(button(page, "Download creator-plan.json")).toHaveCount(0);
  await expect(button(page, "Export calendar and favorites")).toBeDisabled();
  expect(await backup(settings)).toBeUndefined();

  await add(page, "Fresh post QA");
  expect(await backup(settings)).toBeUndefined();
  await keep(page).check();
  const saved = decodePlan((await backup(settings))!);
  expect(saved.posts.map(p => p.title)).toEqual(["Fresh post QA"]);
  expect(saved.stars).toEqual([]);
});

test("a new post and favorite from another tab merge with an in-progress draft and fresh downloads", async ({ page, context }) => {
  await calendar(page);
  await keep(page).check();
  await add(page, "First post");
  await draft(page, "Third post from A");
  const other = await context.newPage();
  await other.goto("/creator-hub");
  await other.getByRole("button", { name: /^Favorite:/ }).first().click();
  await button(other, "Content calendar").click();
  await add(other, "Second post from B");
  await expect(post(page, "Second post from B")).toBeVisible();
  await expect(title(page)).toHaveValue("Third post from A");
  await button(page, "Add post").click();
  await expect(post(other, "Third post from A")).toBeVisible();
  await calendar(other);
  await button(other, "Export calendar and favorites").click();
  const exported = decodePlan(await download(other, "Download creator-plan.json"));
  expect(exported.posts.map(p => p.title)).toEqual(["First post", "Second post from B", "Third post from A"]);
  expect(exported.stars).toHaveLength(1);
  await other.goto("/settings");
  expect(decodePlan((await backup(other))!)).toEqual(exported);
});

test("updating a changed post keeps both the newer post and the unsaved draft", async ({ page, context }) => {
  await calendar(page);
  await keep(page).check();
  await add(page, "Original post");
  await button(page, "Edit: Original post").click();
  await draft(page, "My draft");
  const other = await context.newPage();
  await calendar(other);
  await button(other, "Edit: Original post").click();
  await draft(other, "Newer post");
  await button(other, "Update post").click();
  await expect(post(page, "Newer post")).toBeVisible();
  await button(page, "Update post").click();
  await expect(page.getByRole("alert")).toContainText("Your draft is still here");
  await expect(title(page)).toHaveValue("My draft");
  await expect(post(page, "Newer post")).toBeVisible();
  await button(page, "Add post").click();
  await expect(post(other, "My draft")).toBeVisible();
  await expect(post(other, "Newer post")).toBeVisible();
});

test("concurrent submissions preserve both posts", async ({ page, context }) => {
  await calendar(page);
  await keep(page).check();
  const other = await context.newPage();
  await calendar(other);
  await expect(keep(other)).toBeChecked();
  await Promise.all([draft(page, "Post A"), draft(other, "Post B")]);
  await Promise.all([button(page, "Add post").click(), button(other, "Add post").click()]);
  for (const tab of [page, other]) {
    await expect(post(tab, "Post A")).toBeVisible();
    await expect(post(tab, "Post B")).toBeVisible();
  }
  await calendar(page);
  await expect(post(page, "Post A")).toBeVisible();
  await expect(post(page, "Post B")).toBeVisible();
});

test("a stale cross-tab calendar read preserves both additions exactly once after reload", async ({ page, context }) => {
  await calendar(page);
  await keep(page).check();
  const other = await context.newPage();
  await calendar(other);
  await expect(keep(other)).toBeChecked();
  await draft(other, "Post B");

  // Model delayed cross-process storage propagation. The second tab sees the
  // pre-add snapshot on its first save read. All writes and locks stay real.
  const key = "studio.creator.planner";
  const before = await other.evaluate(k => localStorage.getItem(k), key);
  await add(page, "Post A");
  await expect(post(other, "Post A")).toBeVisible();
  await other.evaluate(({ key, before }) => {
    document.addEventListener("submit", () => {
      const read = Storage.prototype.getItem;
      Storage.prototype.getItem = function (k) {
        if (this !== localStorage || k !== key) return read.call(this, k);
        Storage.prototype.getItem = read;
        document.documentElement.dataset.staleRead = "yes";
        return before;
      };
    }, { capture: true, once: true });
  }, { key, before });
  await button(other, "Add post").click();
  await expect(other.locator("html")).toHaveAttribute("data-stale-read", "yes");

  for (const tab of [page, other]) {
    await expect(post(tab, "Post A")).toBeVisible();
    await expect(post(tab, "Post B")).toBeVisible();
  }
  await page.reload();
  await button(page, "Content calendar").click();
  await expect(page.getByRole("button", { name: /^Edit: Post / })).toHaveCount(2);
  for (const name of ["Post A", "Post B"]) await expect(post(page, name)).toBeVisible();
});
