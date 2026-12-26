import { readFile } from "node:fs/promises";
import { expect, test } from "./fixtures";

test("MIME lookup keeps rows between valid searches and downloads only the current match", async ({ page }) => {
  await page.goto("/mime-type-lookup");
  const input = page.getByLabel(/File extension or type/);
  const result = page.getByRole("region", { name: "Result", exact: true });
  const rows = result.locator("tbody tr");
  const download = result.getByRole("button", { name: "Download result" });
  await expect(rows.nth(1)).toBeVisible();

  // Polling the final result alone misses a table that disappears for a single update.
  const monitor = await result.evaluateHandle(region => {
    let gaps = 0;
    const observer = new MutationObserver(() => {
      if (!region.querySelector("tbody tr")) gaps++;
    });
    observer.observe(region, { childList: true, subtree: true });
    return () => { observer.disconnect(); return gaps; };
  });
  await page.getByRole("button", { name: "Try an example" }).click();
  await expect(rows).toHaveCount(1);
  await expect(rows).toContainText(".docx");
  await input.clear();
  await expect(rows.nth(1)).toBeVisible();
  await input.pressSequentially("png");
  await expect(rows).toHaveCount(1);
  await expect(rows).toContainText("image/png");
  expect(await monitor.evaluate(stop => stop())).toBe(0);

  await input.fill("no-such-extension");
  await expect(result.getByRole("alert")).toContainText("Not in this list");
  await expect(rows).toHaveCount(0);
  await expect(download).toHaveCount(0);
  await input.fill(".pdf");
  await expect(rows).toContainText("application/pdf");
  const [file] = await Promise.all([page.waitForEvent("download"), download.click()]);
  expect(await readFile(await file.path(), "utf8")).toBe("Extension\tMIME type\n.pdf\tapplication/pdf");
});
