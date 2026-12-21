import { PDFDocument } from "@cantoo/pdf-lib";
import { expect, test } from "./fixtures";

async function checklist(name: string, flags?: number | "absent") {
  const doc = await PDFDocument.create();
  const sheet = doc.addPage([300, 400]);
  sheet.drawText("Site handover", { x: 20, y: 340, size: 18 });
  if (flags !== undefined) {
    const square = doc.context.obj({
      Type: "Annot", Subtype: "Square", Rect: [60, 120, 240, 280],
      IC: [1, 0.5, 0], ...(flags === "absent" ? {} : { F: flags }),
    });
    sheet.node.addAnnot(doc.context.register(square));
  }
  return { name, mimeType: "application/pdf", buffer: Buffer.from(await doc.save()) };
}

test("PDF comparison includes visible non-printing annotations and ignores hidden ones", async ({ page }) => {
  await page.goto("/compare-pdf");
  const result = page.getByRole("region", { name: "Comparison results" });
  const original = await checklist("original.pdf");
  // Omitting the flags and explicitly clearing Print are both used by real PDFs.
  for (const flags of ["absent", 0, 4, 2] as const) {
    await page.getByLabel("Choose PDFs", { exact: true }).setInputFiles([original, await checklist("review.pdf", flags)]);
    await page.getByRole("button", { name: "Compare PDFs", exact: true }).click();
    const hidden = flags === 2;
    await expect(result).toContainText(hidden ? "No visible differences" : "The page differs");
    await result.getByLabel("Highlight changes").uncheck();
    const revised = result.getByRole("region", { name: "Revised preview" }).locator("canvas");
    await expect.poll(() => revised.evaluate(c => {
      const canvas = c as HTMLCanvasElement;
      const pixel = canvas.getContext("2d")!.getImageData(canvas.width / 2, canvas.height / 2, 1, 1).data;
      return pixel[2];
    })).toBe(hidden ? 255 : 0);
    await page.getByRole("button", { name: "Clear files" }).click();
    await expect(result).toHaveCount(0);
  }
});
