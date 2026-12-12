import { expect, it } from "vitest";
import { addMark, fitMark } from "../src/engine/sign";
import { openPdf, savePdf, toPageSpace } from "../src/engine";
import { noisePng, pdfText, samplePdf } from "./samples";

it("keeps a mark inside page boundaries without distorting its aspect ratio", () => {
  for (const ratio of [0.2,0.75,1,1.5,10]) for (const x of [0,0.5,1]) for (const y of [0,0.5,1]) {
    const b=fitMark(ratio,3.2,x,y,0.8);
    expect(b.x).toBeGreaterThanOrEqual(0);
    expect(b.y).toBeGreaterThanOrEqual(0);
    expect(b.x+b.width).toBeLessThanOrEqual(1);
    expect(b.y+b.height).toBeLessThanOrEqual(1);
    expect(ratio*b.width/b.height).toBeCloseTo(3.2);
  }
  expect(() => fitMark(1,0,1,1,1)).toThrow();
});
it("keeps all text and rotations on a new copy and rejects bad positions", async () => {
  const bytes=await samplePdf(4,{rotate:[0,90,180,270]});
  const original=bytes.slice(), doc=await openPdf(bytes), png=noisePng(16);
  const box=fitMark(1,1,0.4,0.7,0.15);
  for(let i=0;i<4;i++) await addMark(doc,i,png,box);
  await expect(addMark(doc,4,png,box)).rejects.toThrow();
  await expect(addMark(doc,3,png,{...box,x:2})).rejects.toThrow();
  const saved=await savePdf(doc);
  expect(await pdfText(saved)).toEqual(["PAGE-1","PAGE-2","PAGE-3","PAGE-4"]);
  expect((await openPdf(saved)).getPages().map(p=>p.getRotation().angle)).toEqual([0,90,180,270]);
  expect(bytes).toEqual(original);
});

it("maps displayed coordinates back through every rotation with a non-zero crop origin", async () => {
  const doc = await openPdf(await samplePdf(4, {rotate:[0,90,180,270]}));
  const points = doc.getPages().map(page => {
    page.setCropBox(10,20,200,300);
    return toPageSpace(page,30,50);
  });
  expect(points).toEqual([[40,70],[160,50],[180,270],[60,290]]);
});
