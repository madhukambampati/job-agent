import { careerKitLive } from "../../../apps/web/src/lib/products";
import { readFile } from "node:fs/promises";
import type { Page } from "@playwright/test";
import { expect, expectAccessible, test } from "./fixtures";

const REMEMBER = "Remember my resume and tracker on this device";
const SAMPLES = "Show fictional sample listings (not real jobs)";

/** The careers workspace as stored in IndexedDB, or null. Call only after the app has opened the database. */
function storedWorkspace(page: Page) {
  return page.evaluate(async () => {
    // Don't create the database by looking for it.
    if (!(await indexedDB.databases()).some((d) => d.name === "platform")) return null;
    return new Promise<string | null>((resolve) => {
    const req = indexedDB.open("platform");
    req.onerror = () => resolve(null);
    req.onsuccess = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains("kv")) { db.close(); resolve(null); return; }
      const get = db.transaction("kv").objectStore("kv").get("careers.workspace");
      get.onsuccess = () => { db.close(); resolve((get.result as string | undefined) ?? null); };
      get.onerror = () => { db.close(); resolve(null); };
    };
    });
  });
}

async function openCareers(page: Page) {
  await page.goto("/careers?view=find");
  await expect(page.getByLabel(REMEMBER)).toBeVisible();
}

async function saveFirstSample(page: Page) {
  await page.getByLabel(SAMPLES).check();
  await page.getByRole("button", { name: "Save to tracker" }).first().click();
  await expect(page.getByRole("button", { name: "Saved to tracker. Remove role" }).first()).toBeVisible();
}

test.describe("careers workspace storage", () => {
  test.skip(!careerKitLive, "CareerKit is pending in this build.");
  test("is not saved unless the user asks", async ({ page }) => {
    await openCareers(page);
    await expect(page.getByLabel(REMEMBER)).not.toBeChecked();
    await expect(page.getByText("Not saved: your resume, drafts and tracker are cleared")).toBeVisible();
    await saveFirstSample(page);
    expect(await storedWorkspace(page)).toBeNull();
    await page.reload();
    await expect(page.getByLabel(REMEMBER)).toBeVisible();
    await expect(page.getByLabel(SAMPLES)).not.toBeChecked();
    expect(await page.evaluate(() => Object.keys(localStorage).filter((k) => k.includes("workspace")))).toEqual([]);
  });

  test("remembers when asked, and deletes the copy when turned off", async ({ page }) => {
    await openCareers(page);
    await saveFirstSample(page);
    await page.getByLabel(REMEMBER).check();
    await expect.poll(() => storedWorkspace(page)).toContain("sample-maplewave-sdet");
    await page.reload();
    await expect(page.getByLabel(REMEMBER)).toBeChecked();
    await expect(page.getByLabel(SAMPLES)).toBeChecked();
    await expect(page.getByRole("button", { name: "Saved to tracker. Remove role" }).first()).toBeVisible();

    await page.getByLabel(REMEMBER).uncheck();
    await expect.poll(() => storedWorkspace(page)).toBeNull();
    await page.reload();
    await expect(page.getByLabel(SAMPLES)).not.toBeChecked();
  });

  test("moves a workspace an earlier version saved, and says so", async ({ page }) => {
    await page.goto("/");
    await page.evaluate(() => localStorage.setItem("job-agent.workspace.v1", JSON.stringify({
      includeSamples: true,
      applications: [{ id: "a1", jobId: "sample-maplewave-sdet", status: "Saved" }],
    })));
    // The first page after the update may be any page: migrate there, show the notice on Careers later.
    await page.reload();
    await expect.poll(() => page.evaluate(() => localStorage.getItem("job-agent.workspace.v1"))).toBeNull();
    await openCareers(page);
    await expect(page.getByText("An earlier version of this site saved your workspace")).toBeVisible();
    await expect(page.getByLabel(REMEMBER)).toBeChecked();
    expect(await storedWorkspace(page)).toContain("sample-maplewave-sdet");

    await page.getByRole("button", { name: "Stop saving and delete it" }).click();
    await expect(page.getByText("An earlier version of this site saved your workspace")).toBeHidden();
    await expect(page.getByLabel(REMEMBER)).not.toBeChecked();
    await expect.poll(() => storedWorkspace(page)).toBeNull();
  });
});

test.describe("settings and backups", () => {
  test("backs up with a passphrase, clears everything, and restores", async ({ page }) => {
    test.skip(!careerKitLive, "CareerKit is pending in this build.");
    page.on("dialog", (d) => void d.accept());
    await openCareers(page);
    await saveFirstSample(page);
    await page.getByRole("link", { name: "Backups and data", exact: true }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Settings and your data" })).toBeVisible();

    await page.getByLabel("Passphrase", { exact: true }).fill("river-lotus-42");
    await page.getByLabel("Repeat passphrase").fill("river-lotus-42");
    const download = page.waitForEvent("download");
    await page.getByRole("button", { name: "Download backup" }).click();
    const file = await download;
    expect(file.suggestedFilename()).toMatch(/^backup-\d{4}-\d{2}-\d{2}\.json$/);
    const text = await readFile((await file.path())!, "utf8");
    expect(text).toContain('"encrypted": true');
    expect(text).not.toContain("sample-maplewave-sdet");

    const reloaded = page.waitForEvent("load");
    await page.getByRole("button", { name: "Clear all site data" }).first().click();
    await reloaded;
    await expect(page.getByRole("heading", { level: 1, name: "Settings and your data" })).toBeVisible();
    expect(await storedWorkspace(page)).toBeNull();

    const chooser = page.waitForEvent("filechooser");
    await page.getByRole("button", { name: "Choose backup file" }).click();
    await (await chooser).setFiles((await file.path())!);
    await expect(page.getByText("(protected)")).toBeVisible();
    await page.getByLabel("Backup passphrase").fill("wrong-passphrase");
    await page.getByRole("button", { name: "Restore this backup" }).click();
    await expect(page.getByText("The passphrase is wrong, or the file has been changed.")).toBeVisible();

    await page.getByLabel("Backup passphrase").fill("river-lotus-42");
    await page.getByRole("button", { name: "Restore this backup" }).click();
    await page.getByRole("checkbox", { name: "I understand this replaces the data currently saved by Toolkit on this device.", exact: true }).check();
  await page.getByRole("button", { name: "Restore backup now", exact: true }).click();
  await expect(page.getByText(/Restored\. Your resume and tracker are remembered/)).toBeVisible();
    const restored = page.waitForEvent("load");
    await page.getByRole("button", { name: "Reload to finish" }).click();
    await restored;
    await expect.poll(() => storedWorkspace(page)).toContain("sample-maplewave-sdet");

    await openCareers(page);
    await expect(page.getByLabel(REMEMBER)).toBeChecked();
    await expect(page.getByRole("button", { name: "Saved to tracker. Remove role" }).first()).toBeVisible();
  });

  test("rejects a file that is not a backup", async ({ page }) => {
    await page.goto("/settings");
    const chooser = page.waitForEvent("filechooser");
    await page.getByRole("button", { name: "Choose backup file" }).click();
    await (await chooser).setFiles({ name: "notes.json", mimeType: "application/json", buffer: Buffer.from('{"hello":1}') });
    await expect(page.getByText("This is not a backup file from this site.")).toBeVisible();
  });

  test("is accessible", async ({ page }) => {
    await page.goto("/settings");
    await expectAccessible(page);
  });
});
