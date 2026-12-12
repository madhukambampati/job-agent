import { readFile } from "node:fs/promises";
import { crc32, deflateSync, inflateSync } from "node:zlib";
import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";

// Generate and inspect fixtures outside the browser. Canvas inspection alone
// cannot distinguish loss of unassociated RGB values in an exported PNG.
function u32(n: number) { const b = Buffer.alloc(4); b.writeUInt32BE(n); return b; }
function chunk(name: string, data: Buffer) {
  const body = Buffer.concat([Buffer.from(name),data]);
  return Buffer.concat([u32(data.length),body,u32(crc32(body))]);
}
const pixel = [23, 51, 208, 42];
function file(w = 6, h = 6) {
  const row = Buffer.from([0,...Array(w).fill(pixel).flat()]);
  const buffer = Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),
    chunk("IHDR", Buffer.concat([u32(w),u32(h),Buffer.from([8,6,0,0,0])])),
    chunk("IDAT",deflateSync(Buffer.concat(Array(h).fill(row)))), chunk("IEND",Buffer.alloc(0))]);
  return { name:"sample.png", mimeType:"image/png",buffer };
}
async function download(page: Page) {
  const [dl]=await Promise.all([page.waitForEvent("download"),page.getByRole("button",{name:/^Download sample/}).first().click()]);
  return readFile((await dl.path())!);
}
test("invalid GCD terms, tiny decimals, zero coins and a rejected CSS file",async({page})=>{
  await page.goto("/gcd-lcm-calculator");
  for (const invalid of ["84, తెలుగు, 30","84,-3,30"]) {
    await page.getByLabel("Whole numbers").fill(invalid);
    await expect(page.getByRole("alert").filter({hasText:"positive whole numbers"})).toBeVisible();
  }
  await page.goto("/number-formatter");
  await page.getByLabel("Number",{exact:true}).fill("0.000000123456");
  await expect.poll(()=>page.getByText("0.000000123456",{exact:true}).count()).toBeGreaterThanOrEqual(3);
  await page.goto("/dice-roller");
  await page.getByLabel("Roll",{exact:true}).selectOption("coin");
  await page.getByLabel("How many").fill("0");
  await expect(page.getByRole("alert").filter({hasText:"1 to 100"})).toBeVisible();
  await page.goto("/css-minifier");
  const css=page.locator("main textarea").first();
  await css.fill("a { color: red; }");
  await page.locator('main input[type="file"]').first().setInputFiles({name:"large.css",mimeType:"text/css",buffer:Buffer.alloc(5_000_001)});
  await expect(page.getByRole("alert").filter({hasText:"larger than 5 MB"})).toBeVisible();
  await expect(css).toHaveValue("a { color: red; }");
});
test("exact upscaling yields the requested dimensions and grid rejects subpixel tiles",async({page})=>{
  await page.goto("/image-resizer");
  await page.getByLabel("Choose images",{exact:true}).setInputFiles(file(64,48));
  await page.getByLabel("Resize method").selectOption("exact");
  await page.getByLabel("Width (px)",{exact:true}).fill("128");
  await page.getByLabel("Height (px)",{exact:true}).fill("128");
  await page.getByRole("button",{name:"Resize",exact:true}).click();
  const result=await download(page);
  const shape=await page.evaluate(async bytes=>{
    const b=await createImageBitmap(new Blob([new Uint8Array(bytes)]));
    const dimensions=[b.width,b.height]; b.close(); return dimensions;
  },[...result]);
  expect(shape).toEqual([128,128]);
  await page.goto("/split-image-grid");
  await page.getByLabel("Choose images",{exact:true}).setInputFiles(file());
  for(const label of ["Columns","Rows"]) await page.getByRole("slider",{name:new RegExp(label)}).press("End");
  await page.getByRole("button",{name:"Apply",exact:true}).click();
  await expect(page.getByText(/Each tile needs at least one pixel/)).toBeVisible();
});
for(const route of ["invert-image","square-image","split-image-grid"]) test("saved alpha precision for "+route,async({page})=>{
  await page.goto("/"+route);
  await page.getByLabel("Choose images",{exact:true}).setInputFiles(file());
  await page.getByRole("button",{name:"Apply",exact:true}).click();
  let bytes=await download(page);
  if(route==="split-image-grid") {
    expect(bytes.readUInt32LE(0)).toBe(0x04034b50);
    const offset=30+bytes.readUInt16LE(26)+bytes.readUInt16LE(28);
    bytes=bytes.subarray(offset,offset+bytes.readUInt32LE(18));
  }
  expect(bytes.toString("ascii",1,4)).toBe("PNG");
  const pos=bytes.indexOf("IDAT");
  const scan=inflateSync(bytes.subarray(pos+4,pos+4+bytes.readUInt32BE(pos-4)));
  expect([...scan.subarray(0,5)]).toEqual([0,...(route==="invert-image"?[232,204,47,42]:pixel)]);
});
