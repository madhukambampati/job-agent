import { readFile } from "node:fs/promises";
import { portraitPng } from "../../../modules/gov-center/test/samples";
import { pdfText, samplePdf } from "../../../modules/pdf-tools/test/samples";
import { expect, test } from "./fixtures";
import { expectOfflineCopy } from "./offline-ready";

test("a duplicate grade disables calculation until the scale is unambiguous", async ({ page }) => {
  await page.goto("/gpa-calculator");
  const course = page.getByLabel("Grade for Course 1");
  const label = page.getByRole("list", { name: "Grade scale" }).getByLabel("Grade", { exact: true }).first();
  await course.selectOption("A");
  await expect(page.getByText(/^GPA: 4\.00/)).toBeVisible();
  for (const duplicate of ["B", " b "]) {
    await label.fill(duplicate);
    await expect(page.getByText(/Each grade must have a unique label/)).toBeVisible();
    await expect(course).toBeDisabled();
    await expect(page.getByText(/^GPA: —/)).toBeVisible();
  }
  await label.fill("A");
  await expect(course).toBeEnabled();
  await expect(page.getByText(/^GPA: 4\.00/)).toBeVisible();
});

test("deleting the revealed flashcard shows the next question before grading", async ({ page }) => {
  await page.goto("/flashcards");
  await page.getByLabel(/Or paste many/).fill("Q1,A1\nQ2,A2");
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  await button("Add pasted cards").click();
  await button("Study 2 due cards").click();
  await button("Show the answer").click();
  await expect(button("Show the question")).toContainText("A1");
  await button("Delete card Q1").click();
  await expect(button("Show the answer")).toContainText("Q2");
  await expect(button("I got it right")).toHaveCount(0);
  await button("Show the answer").click();
  await expect(button("Show the question")).toContainText("A2");
  await button("I got it right").click();
  await expect(page.getByText(/1 card · 0 due now/)).toBeVisible();
});

test("shift instructions match the fields and all employers share one 24-hour day", async ({ page }) => {
  await page.goto("/work-hours-tracker");
  await page.getByRole("button", { name: "Show how to use" }).click();
  await expect(page.getByText(/Enter the date and total hours worked/)).toBeVisible();
  const date = page.getByLabel("Date", { exact: true });
  const hours = page.getByLabel("Hours worked");
  const employer = page.getByRole("textbox", { name: /Employer/ });
  const add = page.getByRole("button", { name: "Add shift" });
  await date.fill("2026-12-07");
  await employer.fill("Shop");
  await hours.fill("12");
  await add.click();
  await employer.fill("Store");
  await hours.fill("13");
  await expect(add).toBeDisabled();
  await expect(page.getByText(/more than 24 hours/)).toBeVisible();
  await hours.press("Enter");
  await expect(page.getByRole("heading", { name: "Shifts (1)" })).toBeVisible();
  await hours.fill("12");
  await add.click();
  await expect(page.getByText(/Counted: 24 h of 24 h/)).toBeVisible();
  await date.fill("2026-12-08");
  await hours.fill("1");
  await add.click();
  await expect(page.getByText(/Counted: 25 h of 24 h/)).toBeVisible();
});

test("the photo preset distinguishes pending checks from checked dimensions", async ({ page }) => {
  await page.goto("/passport-photo?standard=india-passport-print");
  await page.getByLabel("Choose a photo", { exact: true }).setInputFiles({ name: "me.png", mimeType: "image/png", buffer: Buffer.from(portraitPng()) });
  const pending = page.getByText(/check the dimensions after you make/);
  await expect(pending).toBeVisible();
  await expect(page.getByText(/states nothing that can be checked/)).toHaveCount(0);
  await page.getByRole("button", { name: "Make photo" }).click();
  await expect(page.getByRole("heading", { name: /Checks: meets the stated file requirements/ })).toBeVisible();
  await expect(pending).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Download me-413x531.jpg" })).toBeVisible();
});

for (const limit of ["200kb", "1mb"]) {
  test("an unchanged PDF below " + limit + " reports success and retains its bytes", async ({ page }) => {
    const buffer = Buffer.from(await samplePdf(2));
    await page.goto("/compress-pdf-to-" + limit);
    await page.getByLabel("Choose a PDF", { exact: true }).setInputFiles({ name: "small.pdf", mimeType: "application/pdf", buffer });
    await page.getByRole("button", { name: /^Compress to under/ }).click();
    await expect(page.getByText(/Already under the requested limit/)).toBeVisible();
    await expect(page.getByText(/Target reached/)).toBeVisible();
    await expect(page.getByText(/did not meet the compression goal/)).toHaveCount(0);
    const download = page.waitForEvent("download");
    await page.getByRole("button", { name: /^Download processed copy/ }).click();
    expect(await readFile((await (await download).path())!)).toEqual(buffer);
  });
}

test("the first merge and a repeat after reload work offline without the full pack", async ({ page, context }) => {
  const inputs = await Promise.all(["ALPHA", "BETA"].map(async text => ({
    name: text + ".pdf", mimeType: "application/pdf", buffer: Buffer.from(await samplePdf(1, { text: () => text })),
  })));
  await page.goto("/merge-pdf");
  await expect(page.getByRole("button", { name: "Merge PDFs" })).toBeVisible();
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
  await expectOfflineCopy(page);
  await context.setOffline(true);
  try {
    for (const reload of [false, true]) {
      if (reload) await page.reload();
      await page.getByLabel("Choose PDFs", { exact: true }).setInputFiles(inputs);
      await page.getByRole("button", { name: "Merge 2 PDFs" }).click();
      const download = page.waitForEvent("download");
      await page.getByRole("button", { name: /^Download .*\.pdf$/ }).click();
      expect(await pdfText(new Uint8Array(await readFile((await (await download).path())!)))).toEqual(["ALPHA", "BETA"]);
    }
  } finally {
    await context.setOffline(false);
  }
});
