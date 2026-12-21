import { createHash } from "node:crypto";
import { mkdir, readFile, utimes, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { samplePdf } from "../../../modules/pdf-tools/test/samples";
import { expect, expectAccessible, test } from "./fixtures";

test("choosing the same physical PDF twice never claims an extra disk copy", async ({ page }, info) => {
  const pdf = info.outputPath("Field Report.pdf");
  const bytes = Buffer.from(await samplePdf(1));
  await writeFile(pdf, bytes);
  await page.goto("/file-inspector");
  const picker = page.getByLabel("Choose files", { exact: true });
  const matches = page.getByRole("status").filter({ hasText: "Duplicate files" });
  const details = page.getByRole("list", { name: "Inspected files" });
  await picker.setInputFiles(pdf);
  await picker.setInputFiles(pdf);
  await expect(matches).toContainText("Possible repeat selection");
  await expect(matches).not.toContainText(/extra copies|estimated duplicate size/i);
  await expect(matches).toContainText("Selection 1 · Field Report.pdf");
  await expect(matches).toContainText("Selection 2 · Field Report.pdf");
  await expectAccessible(page);

  await details.getByRole("button", { name: "Remove selection 2 from list" }).press("Enter");
  await expect(matches).toHaveCount(0);
  await expect(details.getByRole("heading")).toHaveCount(1);
  await expect(details.getByRole("heading")).toContainText("Selection 1");
  await expect(details).toContainText(createHash("sha256").update(bytes).digest("hex"));
  expect(await readFile(pdf)).toEqual(bytes);
});

test("same-name files with identical timestamps keep distinct IDs through grouping and removal", async ({ page }, info) => {
  const paths = [1, 2, 3].map(n => info.outputPath(String(n), "Budget.csv"));
  const matching = "Team,Budget\nProduct,124\n";
  for (const [i, path] of paths.entries()) {
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, i === 1 ? matching.replace("124", "125") : matching);
    await utimes(path, 1700000000, 1700000000);
  }
  await page.goto("/file-inspector");
  const picker = page.getByLabel("Choose files", { exact: true });
  const matches = page.getByRole("status").filter({ hasText: "Duplicate files" });
  const details = page.getByRole("list", { name: "Inspected files" });
  await picker.setInputFiles(paths);
  await expect(matches).toContainText("1 matching group");
  await expect(matches).toContainText("Possible repeat selection");
  await expect(matches).toContainText(createHash("sha256").update(matching).digest("hex").slice(0, 12));
  await expect(matches).toContainText("Selection 1 · Budget.csv");
  await expect(matches).not.toContainText("Selection 2");
  await expect(matches).toContainText("Selection 3 · Budget.csv");
  await expect(details.getByRole("heading")).toHaveText([1, 2, 3].map(n => "Selection " + n + " · Budget.csv"));

  const other = info.outputPath("Copy.csv");
  await writeFile(other, matching);
  await picker.setInputFiles(other);
  await expect(matches).toContainText("Selection 4 · Copy.csv");
  await expect(matches).toContainText("Estimated duplicate size 24 bytes");
  await details.getByRole("button", { name: "Remove selection 1 from list" }).click();
  await expect(matches).not.toContainText("Possible repeat selection");
  await expect(matches).toContainText("Selection 3 · Budget.csv");
  await expect(matches).toContainText("Selection 4 · Copy.csv");
  await expect(matches).toContainText("Estimated duplicate size 24 bytes");
  await details.getByRole("button", { name: "Remove selection 3 from list" }).click();
  await expect(matches).toContainText("No duplicates found");
  await page.getByRole("button", { name: "Clear all", exact: true }).click();
  await expect(details).toHaveCount(0);
  await expect(matches).toHaveCount(0);
  await picker.setInputFiles(other);
  await expect(details.getByRole("heading")).toHaveText("Selection 1 · Copy.csv");
});
