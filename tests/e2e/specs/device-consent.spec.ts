import { careerKitLive } from "../../../apps/web/src/lib/products";
import { readFile } from "node:fs/promises";
import type { Page } from "@playwright/test";
import { encodePng } from "../../../modules/gov-center/test/samples";
import { expect, test } from "./fixtures";

for (const careers of [true, false]) {
  const route = careers ? "/careers?view=find" : "/asset-library";
  const flag = careers ? "careers.remember" : "studio.assets.remember";
  const record = careers ? "careers.workspace" : "studio.assets";
  const consent = (p: Page) => p.getByLabel(careers ? "Remember my resume and tracker on this device" : "Keep my asset library on this device");
  const saved = (p: Page) => p.getByText(careers ? /Saved in this browser only/ : "Saved on this device.");
  const file = (label: string) => careers
    ? { name: label + ".txt", mimeType: "text/plain", buffer: Buffer.from("Example candidate\nQA engineer\nSKILLS\nTesting, Automation\nA fictional résumé for offline tests.") }
    : { name: label + ".png", mimeType: "image/png", buffer: Buffer.from(encodePng(new Uint8Array(16 * 16 * 3), 16, 16)) };
  const upload = (p: Page, label: string) => p.getByLabel(careers ? "Upload resume" : "Add images to the library", { exact: true }).setInputFiles(file(label));
  const visible = (p: Page, label: string) => p.getByText(file(label).name, { exact: true });

  test("clearing in another tab pauses saving until a fresh opt-in on " + route, async ({ page, context }) => {
    test.skip(careers && !careerKitLive, "CareerKit is pending in this build.");
    await page.goto(route);
    await upload(page, "before");
    await expect(visible(page, "before")).toBeVisible();
    await consent(page).check();
    await expect(saved(page)).toBeVisible();
    const other = await context.newPage();
    await other.goto(route);
    await expect(visible(other, "before")).toBeVisible();

    await other.goto("/settings");
    other.once("dialog", d => void d.accept());
    const reload = other.waitForEvent("load");
    await other.getByRole("main").getByRole("button", { name: "Clear all site data" }).click();
    await reload;
    await expect(consent(page)).not.toBeChecked();
    await expect(saved(page)).toBeHidden();
    await expect(visible(page, "before")).toBeVisible();

    await upload(page, "after");
    await expect(visible(page, "after")).toBeVisible();
    await expect(page.getByRole("alert")).toHaveCount(0);
    await expect(saved(page)).toBeHidden();
    await other.getByLabel(/Protect the backup/).uncheck();
    const download = other.waitForEvent("download");
    await other.getByRole("button", { name: "Download backup" }).click();
    const { data } = JSON.parse(await readFile(await (await download).path(), "utf8"));
    expect(Object.keys(data.localStorage)).not.toContain(flag);
    expect(Object.keys(data.kv)).not.toContain(record);

    // The original tab should be able to save again without reloading and losing its work.
    await consent(page).check();
    await expect(saved(page)).toBeVisible();
    await other.goto(route);
    await expect(visible(other, "after")).toBeVisible();
    await expect(consent(other)).toBeChecked();
    await consent(other).uncheck();
    await expect(consent(page)).not.toBeChecked();
    await expect(saved(page)).toBeHidden();
    await expect(visible(page, "after")).toBeVisible();
  });
}
