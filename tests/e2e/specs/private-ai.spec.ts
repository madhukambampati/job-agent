import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { PDFDocument } from "@cantoo/pdf-lib";
import { expect, expectAccessible, test } from "./fixtures";

const fx = (name: string) => fileURLToPath(new URL(`../../../modules/private-ai/test/fixtures/${name}`, import.meta.url));

// Recognition is slow on CI machines; each test downloads the models once into a fresh browser profile.
test.describe.configure({ timeout: 180_000 });

test.describe("Private AI: text recognition", () => {
  test("nothing downloads until the user agrees, and the sizes are shown", async ({ page }) => {
    const models: string[] = [];
    page.on("request", (r) => { if (r.url().includes("/models/")) models.push(r.url()); });
    await page.goto("/image-to-text");
    const gate = page.getByRole("region", { name: "Download the model" });
    await expect(gate).toBeVisible();
    await expect(gate.getByText(/Text recognition engine \(Tesseract\): \d+(\.\d)? MB/)).toBeVisible();
    await expect(gate.getByText(/English text model: \d+(\.\d)? MB/)).toBeVisible();
    await expect(gate.getByText(/Licence: Apache-2\.0/).first()).toBeVisible();
    await expectAccessible(page);
    expect(models).toEqual([]);
    // Ticking Hindi adds its model to the list, still without downloading.
    await page.getByLabel("Hindi").check();
    await expect(gate.getByText(/Hindi text model: \d+(\.\d)? MB/)).toBeVisible();
    expect(models).toEqual([]);
  });

  test("downloads once, reads English text from a picture, and the manager can remove it", async ({ page }) => {
    await page.goto("/image-to-text");
    await page.getByRole("button", { name: /^Download .* and continue$/ }).click();
    await expect(page.getByLabel("Choose images", { exact: true })).toBeAttached({ timeout: 60_000 });
    await page.getByLabel("Choose images", { exact: true }).setInputFiles(fx("ocr-sample.png"));
    await page.getByRole("button", { name: "Recognise text" }).click();
    const box = page.getByLabel("Text from ocr-sample.png");
    await expect(box).toBeVisible({ timeout: 120_000 });
    const text = await box.inputValue();
    expect(text).toContain("Private toolkit sample 2026");
    expect(text).toContain("quick brown fox");
    await expect(page.getByText(/Average confidence \d+%/)).toBeVisible();
    const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download ocr-sample.txt" }).click()]);
    expect((await readFile((await dl.path())!, "utf8"))).toBe(text);
    await expectAccessible(page);

    // Cancelling a language change must keep the scanned file and corrections.
    await box.fill("My corrected scan");
    const english = page.getByRole("checkbox", { name: "English", exact: true });
    page.once("dialog", dialog => dialog.dismiss());
    await english.click();
    await expect(english).toBeChecked();
    await expect(box).toHaveValue("My corrected scan");
    page.once("dialog", dialog => dialog.accept());
    await english.click();
    await expect(english).not.toBeChecked();
    await expect(box).toHaveCount(0);
    await expect(page.getByRole("alert")).toContainText("Select at least one language");

    // Reload: the model is stored, so the tool is ready without asking again.
    await page.reload();
    await expect(page.getByLabel("Choose images", { exact: true })).toBeAttached();
    await expect(page.getByRole("region", { name: "Download the model" })).toHaveCount(0);

    await page.goto("/ai-models");
    const list = page.getByRole("region", { name: "Stored models" });
    await expect(list.getByText(/Stored, \d/).first()).toBeVisible();
    await expectAccessible(page);
    await list.getByRole("button", { name: "Remove all models" }).click();
    await expect(page.getByText("Removed every model.")).toBeVisible();
    await expect(list.getByText(/^Stored, /)).toHaveCount(0);
    await expect(list.getByRole("heading")).toHaveText("Models (0 B stored)");
    await page.goto("/image-to-text");
    await expect(page.getByRole("region", { name: "Download the model" })).toBeVisible();
  });

  test("reads a scanned PDF page by page", async ({ page }) => {
    await page.goto("/pdf-ocr");
    await page.getByRole("button", { name: /^Download .* and continue$/ }).click();
    await page.getByLabel("Choose a PDF", { exact: true }).setInputFiles(fx("scanned.pdf"));
    await page.getByRole("button", { name: "Recognise text" }).click();
    const box = page.getByLabel("Text from scanned.pdf");
    await expect(box).toBeVisible({ timeout: 150_000 });
    const text = await box.inputValue();
    expect(text).toMatch(/--- Page 1 ---[\s\S]*Invoice number 4821[\s\S]*--- Page 2 ---[\s\S]*Total due 315 rupees/);
    await expect(page.getByText(/2 pages recognised, average confidence \d+%/)).toBeVisible();
    await expect(page.getByText(/for recognised text only/)).toBeVisible();
    await expectAccessible(page);

    // Image-only page with a title that single-block recognition omits.
    const image = await page.evaluate(() => {
      const canvas = document.createElement("canvas");
      canvas.width = 1700; canvas.height = 2200;
      const ctx = canvas.getContext("2d")!;
      ctx.fillStyle = "white"; ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = "black"; ctx.font = "bold 128px Arial, sans-serif";
      ctx.fillText("ALPHA PAGE", 140, 260);
      ctx.font = "34px Arial, sans-serif";
      for (let i = 0; i < 6; i++) ctx.fillText("Please check the complete record before signing the form.", 140, 440 + 56 * i);
      return canvas.toDataURL("image/jpeg", 0.96);
    });
    const doc = await PDFDocument.create();
    doc.addPage([612, 792]).drawImage(await doc.embedJpg(image), { width: 612, height: 792 });
    await page.getByLabel("Choose a PDF", { exact: true }).setInputFiles({
      name: "headline.pdf", mimeType: "application/pdf", buffer: Buffer.from(await doc.save()),
    });
    await page.getByRole("button", { name: "Recognise text" }).click();
    await expect(page.getByLabel("Text from headline.pdf")).toHaveValue(/ALPHA PAGE[\s\S]*Please check the complete record/, { timeout: 60_000 });
  });
});

// Synthetic three-line cards rendered from these strings (62px Kohinoor, 1240×420).
// Keep correction and download checks separate from the OCR accuracy measurement.
for (const [language, original] of [
  ["Hindi", "भारत एक बड़ा देश है\nआज मौसम अच्छा है\nहम घर जा रहे हैं"],
  ["Telugu", "తెలుగు భాష\nమన ఊరు మన ఇల్లు\nఈ రోజు మంచి రోజు"],
] as const) {
  test(language+" model recognises sample lines and exports local corrections",async({page,guard})=>{
    // Verified inside the pinned 4.0.0 training files. These keys are unknown in Tesseract 7.
    guard.expectedOcrParameters.push(...(language === "Hindi"
      ? ["classify_misfit_junk_penalty","merge_fragments_in_matrix"]
      : ["segsearch_max_futile_classifications"]));
    await page.goto("/image-to-text");
    await page.getByLabel(language,{exact:true}).check();
    await page.getByLabel("English",{exact:true}).uncheck();
    await page.getByRole("button",{name:/^Download .* and continue$/}).click();
    const name="ocr-"+language.toLowerCase();
    const picker=page.getByLabel("Choose images",{exact:true});
    await expect(picker).toBeAttached({timeout:60000});
    await picker.setInputFiles(fx(name+".png"));
    await page.getByRole("button",{name:"Recognise text"}).click();
    const text=page.getByLabel("Text from "+name+".png");
    await expect(text).toBeEditable({timeout:90000});
    const raw=await text.inputValue();
    if (language === "Telugu" && raw.trim() !== original) {
      const review = page.getByRole("group", { name: "Review uncertain words" });
      for (const candidate of await review.getByRole("checkbox", { name: /with రోజు/ }).all()) await candidate.check();
      await expect(text).toHaveValue(raw);
      await page.getByRole("button", { name: "Apply selected readings" }).click();
    }
    await expect(text).toHaveValue(original);
    await text.fill("local review");
    await page.getByRole("button",{name:"Restore recognised text"}).click();
    await expect(text).toHaveValue(raw);
    const reviewed=original+"\n✓";
    await text.fill(reviewed);
    const [dl]=await Promise.all([page.waitForEvent("download"),page.getByRole("button",{name:"Download "+name+".txt"}).click()]);
    expect(await readFile((await dl.path())!,"utf8")).toBe(reviewed);
    await page.goto("/ai-models");
    const list=page.getByRole("region",{name:"Stored models"});
    await expect(list.getByText(/^Stored, /)).toHaveCount(2);
    await list.getByRole("button",{name:"Remove all models"}).click();
    await expect(list.getByText(/^Stored, /)).toHaveCount(0);
    await expect(list.getByRole("heading")).toHaveText("Models (0 B stored)");
  });
}

test("Stop during recognition releases the worker and a fresh scan returns real text", async ({page}) => {
  await page.goto("/image-to-text");
  await page.getByRole("button", {name:/^Download .* and continue$/}).click();
  const picker = page.getByLabel("Choose images", {exact:true});
  await expect(picker).toBeAttached({timeout:60000});
  await picker.setInputFiles(Array.from({length:8}, () => fx("ocr-sample.png")));
  const start = page.getByRole("button", {name:"Recognise text"});
  await start.click();
  await expect(page.getByText(/Recognising text/).first()).toBeVisible({timeout:30000});
  await page.getByRole("button", {name:"Stop", exact:true}).click();
  await expect(start).toBeEnabled({timeout:10000});
  await expect(page.getByRole("alert").filter({hasText:"Stopped"})).toBeVisible();
  await picker.setInputFiles(fx("ocr-sample.png"));
  await start.click();
  await expect(page.getByLabel("Text from ocr-sample.png")).toHaveValue(/Private toolkit sample 2026/, {timeout:30000});
});

test("late PNG encoding after Stop never posts to a terminated OCR worker", async ({page}) => {
  await page.goto("/image-to-text");
  await page.getByRole("button", {name:/^Download .* and continue$/}).click();
  const picker = page.getByLabel("Choose images", {exact:true});
  await expect(picker).toBeAttached({timeout:60000});
  await picker.setInputFiles(fx("ocr-sample.png"));
  await page.evaluate(() => {
    const encode = HTMLCanvasElement.prototype.toBlob;
    HTMLCanvasElement.prototype.toBlob = function (callback, type, quality) {
      HTMLCanvasElement.prototype.toBlob = encode;
      encode.call(this, blob => {
        window.addEventListener("finish-scan-encoding", () => callback(blob), { once: true });
        document.body.dataset.encoding = "pending";
      }, type, quality);
    };
  });
  const start = page.getByRole("button", {name:"Recognise text"});
  await start.click();
  await expect(page.locator("body")).toHaveAttribute("data-encoding", "pending", {timeout:30000});
  await page.getByRole("button", {name:"Stop", exact:true}).click();
  await expect(start).toBeEnabled();
  await page.evaluate(() => window.dispatchEvent(new Event("finish-scan-encoding")));
  await start.click();
  await expect(page.getByLabel("Text from ocr-sample.png")).toHaveValue(/Private toolkit sample 2026/, {timeout:30000});
});
