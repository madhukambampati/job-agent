import { fileURLToPath } from "node:url";
import { samplePdf, pdfText } from "../../../modules/pdf-tools/test/samples";
import { PDFDocument } from "@cantoo/pdf-lib";
import { readFile } from "node:fs/promises";
import type { Page } from "@playwright/test";
import jsQR from "jsqr";
import { unexpectedTransfer, expect, expectAccessible, test } from "./fixtures";

async function capture(page: Page, name: string) {
  if (process.env.TOOLKIT_VISUAL_DOCS) await page.screenshot({path: test.info().outputPath(name + ".png"), fullPage:true, animations:"disabled"});
}

function trackPrivateRequests(page: Page) {
  const sent: string[] = [];
  page.on("request", r => {
    if (unexpectedTransfer(r) || /private-synthetic/.test(r.url())) sent.push(r.url());
  });
  return sent;
}

async function download(page: Page, name: string | RegExp) {
  const pending = page.waitForEvent("download");
  await page.getByRole("button", { name, exact: true }).click();
  return readFile((await (await pending).path())!);
}

test("QR PNG and SVG round-trip UTF-8 and never send contents", async ({ page }) => {
  const sent = trackPrivateRequests(page);
  await page.goto("/qr-code-generator");
  const text = page.getByRole("textbox", { name: "Text or web address" });
  await text.fill("é".repeat(513));
  await expect(page.getByText("Shorten the text to 1,024 bytes or less.")).toBeVisible();
  const create = page.getByRole("button", { name: "Create QR code" });
  await expect(create).toBeDisabled();
  const original = "private-synthetic • తెలుగు हिन्दी العربية ñ <b>&";
  await text.fill(original);
  await create.click();
  await expect(page.getByRole("button",{name:"Download qr-code.png"})).toBeVisible();
  await capture(page, "qr");
  for (const ext of ["png", "svg"]) {
    const bytes = await download(page, "Download qr-code." + ext);
    if (ext === "svg") expect(bytes.toString()).not.toMatch(/private-synthetic|script|<b>/);
    const raster = await page.evaluate(async ({ ext, file }) => {
      const img = new Image();
      img.src = "data:image/" + (ext === "png" ? "png" : "svg+xml") + ";base64," + file;
      await img.decode();
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 424;
      const ctx = canvas.getContext("2d")!;
      ctx.drawImage(img, 0, 0, 424, 424);
      return Array.from(ctx.getImageData(0, 0, 424, 424).data);
    }, { ext, file: bytes.toString("base64") });
    expect(jsQR(new Uint8ClampedArray(raster), 424, 424)?.data).toBe(original);
  }
  await expectAccessible(page);
  await text.fill("changed");
  await expect(page.getByRole("button", { name: /Download qr-code/ })).toHaveCount(0);
  expect(sent).toEqual([]);
});

test("position a signature on a rotated page, keep source text and remove stale downloads", async ({ page }) => {
  const sent = trackPrivateRequests(page);
  const source = await samplePdf(2, {rotate:[0,90]});
  await page.goto("/sign-pdf");
  const notice = page.locator('[data-safeguard="sign-pdf"]');
  await expect(notice).toBeVisible();
  await expect(notice).toContainText("certificate-based digital signature");
  await page.locator("summary").filter({ hasText: "Known limitations" }).click();
  await expect(page.getByText(/Any change invalidates a digital signature/)).toBeVisible();
  const assertSingleNotice = async () => {
    const text = await page.locator("main").innerText();
    expect(text.match(/sign only with permission/gi)).toHaveLength(1);
    expect(text.match(/does not verify identity/gi)).toHaveLength(1);
  };
  await assertSingleNotice();
  await page.getByLabel("Choose a PDF", { exact:true }).setInputFiles({ name:"private-synthetic.pdf", mimeType:"application/pdf", buffer:Buffer.from(source) });
  await page.getByLabel("Page", {exact:true}).selectOption("1");
  await page.getByLabel("Your name").fill("Synthetic Name");
  await assertSingleNotice();
  const slider = page.getByRole("slider",{name:/Horizontal position/});
  await slider.press("ArrowLeft");
  await expect(slider).toHaveValue("69");
  const place = page.getByRole("button", {name:"Place signature"});
  await place.scrollIntoViewIfNeeded();
  const rect = (await place.boundingBox())!;
  await place.click({position:{x:rect.width * 0.4,y:rect.height * 0.62}});
  await expect(slider).toHaveValue("40");
  await capture(page,"sign");
  await page.getByRole("button", {name:"Save signed PDF"}).click();
  const saved = await download(page,/Download private-synthetic-signed\.pdf/);
  expect(await pdfText(new Uint8Array(saved))).toEqual(["PAGE-1","PAGE-2"]);
  const pdf = await PDFDocument.load(saved);
  expect(pdf.getPage(1).getRotation().angle).toBe(90);
  await expectAccessible(page);
  await expect(page.getByLabel("Your name")).toBeDisabled();
  await page.getByRole("button", {name:"Edit signature", exact:true}).click();
  await page.getByLabel("Your name").fill("Updated");
  await expect(page.getByRole("button",{name:/Download .*\.pdf/})).toHaveCount(0);
  await page.goto("/pdf-viewer");
  await page.getByLabel("Choose a PDF", { exact:true }).setInputFiles({name:"signed.pdf", mimeType:"application/pdf",buffer:saved});
  const rendered = page.locator('[data-page="2"] canvas');
  await rendered.scrollIntoViewIfNeeded();
  await rendered.screenshot({path:test.info().outputPath("render.png")});
  await expect.poll(() => rendered.evaluate((c: HTMLCanvasElement) => {
    const d=c.getContext("2d")!.getImageData(0.24*c.width,0.54*c.height,0.32*c.width,0.16*c.height).data;
    let count=0;
    for(let i=0;i<d.length;i+=4) if(d[i+3]!>200 && d[i]!<100 && d[i+2]! > d[i]!+20) count++;
    return count;
  })).toBeGreaterThan(10);
  expect(sent).toEqual([]);
});

test("draw and undo a signature, and hand off the signed file locally", async ({page})=>{
  const sent=trackPrivateRequests(page);
  await page.goto("/sign-pdf");
  await page.getByLabel("Choose a PDF",{exact:true}).setInputFiles({name:"form.pdf",mimeType:"application/pdf",buffer:Buffer.from(await samplePdf(1))});
  await page.getByRole("button",{name:"Draw signature"}).click();
  const ink=page.getByRole("img",{name:"Signature",exact:true});
  const save=page.getByRole("button",{name:"Save signed PDF"});
  const draw=async()=>{
    await ink.scrollIntoViewIfNeeded();
    const r=(await ink.boundingBox())!;
    await page.mouse.move(r.x+10,r.y+20);
    await page.mouse.down();
    await page.mouse.move(r.x+r.width/2,r.y+r.height/2,{steps:5});
    await page.mouse.move(r.x+r.width*.85,r.y+10,{steps:5});
    await page.mouse.up();
  };
  await draw();
  await expect(save).toBeEnabled();
  await page.getByRole("button",{name:"Undo",exact:true}).click();
  await expect(save).toBeDisabled();
  await draw(); await save.click();
  await page.getByLabel("Use this result in another tool").selectOption("/compress-pdf");
  await page.getByRole("button",{name:"Open",exact:true}).click();
  await expect(page.getByText("form-signed.pdf",{exact:true})).toBeVisible();
  expect(sent).toEqual([]);
});

const printed = fileURLToPath(new URL("../../../modules/private-ai/test/fixtures/ocr-sample.png", import.meta.url));
const photo = fileURLToPath(new URL("../../../modules/image-tools/test/fixtures/photo.jpg", import.meta.url));

test("scan two photos from home, crop, turn, reorder and reopen the PDF", async ({page}) => {
  const sent = trackPrivateRequests(page);
  await page.goto("/");
  await page.getByLabel("Choose files", {exact:true}).setInputFiles([printed, photo]);
  await page.getByRole("button", {name:"Scan Document",exact:true}).click();
  const button = (name:string) => page.getByRole("button",{name,exact:true});
  await expect(button("Page 1")).toHaveAttribute("aria-pressed","true");
  await page.getByRole("slider",{name:/Crop left/}).press("ArrowRight");
  await button("Rotate clockwise").click();
  await expect(page.getByRole("slider",{name:/Crop top/})).toHaveValue("1");
  await capture(page,"scan");
  const preview = page.getByRole("img", {name:"Page preview"});
  const bounds = (await preview.boundingBox())!;
  expect(bounds.height/bounds.width).toBeCloseTo(3,1);
  await button("Page 2").click();
  await button("Move earlier").click();
  await expect(button("Page 1")).toHaveAttribute("aria-pressed","true");
  await page.getByLabel("Page size",{exact:true}).selectOption("fit");
  await button("Create PDF").click();
  const saved = await download(page, "Download scan.pdf");
  const pdf = await PDFDocument.load(saved);
  expect(pdf.getPages().map(p => p.getSize())).toEqual([{width:60,height:45},{width:300,height:891}]);
  expect(saved.includes(Buffer.from("ExampleCam"))).toBe(false);
  await expectAccessible(page);
  await button("Remove page").click();
  await expect(button("Download scan.pdf")).toHaveCount(0);
  await button("Reset page").click();
  await expect(page.getByRole("slider",{name:/Crop top/})).toHaveValue("0");
  const input = page.getByLabel("Choose photos",{exact:true});
  await input.setInputFiles({name:"bad.jpg",mimeType:"image/jpeg",buffer:Buffer.from("invalid")});
  await expect(page.getByText(/Could not read bad.jpg/)).toBeVisible();
  await input.setInputFiles(Array(20).fill(photo));
  await expect(page.getByRole("alert").filter({hasText:"Up to 20 photos"})).toBeVisible();
  await expect(button("Page 2")).toHaveCount(0);
  await expect(button("Page 1")).toBeVisible();
  expect(sent).toEqual([]);
});

test("scan to OCR hands off the actual PDF and requires model consent",async ({page}) => {
  test.setTimeout(180_000);
  const sent = trackPrivateRequests(page);
  const models:string[] = [];
  page.on("request", r=>{if(r.url().includes("/models/"))models.push(r.url());});
  await page.goto("/scan-document");
  await page.getByLabel("Choose photos",{exact:true}).setInputFiles(printed);
  await page.getByLabel("Page size",{exact:true}).selectOption("fit");
  await page.getByRole("button",{name:"Create PDF",exact:true}).click();
  await page.getByLabel("Use this result in another tool").selectOption("/pdf-ocr");
  await page.getByRole("button",{name:"Open",exact:true}).click();
  await expect(page.getByRole("region",{name:"Download the model"})).toBeVisible();
  expect(models).toEqual([]);
  await page.getByRole("button",{name:/^Download .* and continue$/}).click();
  await page.getByRole("button",{name:"Recognise text"}).click();
  const box = page.getByLabel("Text from scan.pdf");
  await expect(box).toBeVisible({timeout:150_000});
  expect(await box.inputValue()).toMatch(/Private toolkit sample 2026[\s\S]*quick brown fox/);
  expect(sent).toEqual([]);
});

test("scanner only requests video on demand, handles denial and releases tracks",async ({page})=>{
  const sent = trackPrivateRequests(page);
  await page.addInitScript(()=>{
    const probe = { calls:[] as MediaStreamConstraints[], streams:[] as MediaStream[] };
    Object.assign(window,{probe});
    // WebKit can recreate the MediaDevices wrapper between the mock and the
    // button press. Pin this context's object so the real camera is never used.
    Object.defineProperty(navigator, "mediaDevices", { value: navigator.mediaDevices });
    Object.defineProperty(navigator.mediaDevices,"getUserMedia",{value:async (options:MediaStreamConstraints)=>{
      probe.calls.push(options);
      if (probe.calls.length === 1) throw new DOMException("Denied","NotAllowedError");
      const c = document.createElement("canvas");
      c.width=480; c.height=360;
      const ctx=c.getContext("2d")!;
      ctx.fillStyle="white";ctx.fillRect(0,0,480,360);
      const s=c.captureStream(10);
      probe.streams.push(s);
      requestAnimationFrame(()=>{ctx.fillStyle="black";ctx.fillRect(50,40,200,80);});
      return s;
    }});
  });
  await page.goto("/scan-document");
  const check = () => page.evaluate(()=>{
    const {calls,streams} = (window as unknown as {probe:{calls:MediaStreamConstraints[],streams:MediaStream[]}}).probe;
    return [calls.map(c=>c.audio),streams.map(s=>s.getVideoTracks()[0]!.readyState)];
  });
  const open = page.getByRole("button",{name:"Open camera"});
  const snap = page.getByRole("button",{name:"Capture page"});
  await expect(open).toBeVisible();
  expect(await check()).toEqual([[],[]]);
  await open.click();
  await expect(page.getByText(/Camera unavailable/)).toBeVisible();
  await open.click();
  await expect(snap).toBeEnabled();
  expect(await check()).toEqual([[false,false],["live"]]);
  await page.getByRole("button",{name:"Close camera"}).click();
  await open.click();
  await snap.click();
  await expect(page.getByText("scan.png",{exact:true})).toBeVisible();
  expect(await check()).toEqual([[false,false,false],["ended","ended"]]);
  await page.getByLabel("Page size",{exact:true}).selectOption("fit");
  await page.getByRole("button",{name:"Create PDF",exact:true}).click();
  const pdf=await PDFDocument.load(await download(page,"Download scan.pdf"));
  expect(pdf.getPage(0).getSize()).toEqual({width:360,height:270});
  expect(sent).toEqual([]);
});

test("scan handoff, recent tools and removal keep the Spanish tool name", async ({page}) => {
  await page.addInitScript(() => {
    if (location.pathname === "/") localStorage.setItem("ui.locale", "es");
  });
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("lang", "es");
  await page.getByLabel("Elegir archivos",{exact:true}).setInputFiles(printed);
  await page.getByRole("button",{name:"Escanear documento",exact:true}).click();
  await expect(page.getByText(/Se recibió ocr-sample.png desde Archivos de la página de inicio/)).toBeVisible();
  await page.getByRole("button",{name:"Crear PDF",exact:true}).click();
  const send = page.locator('#main select:has(option[value="/sign-pdf"])');
  await expect(send.locator('option[value="/sign-pdf"]')).toHaveText("Firmar PDF");
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await capture(page,"es-scan");
  await page.goto("/recent");
  const link = page.locator('#main a[href="/scan-document"]');
  await expect(link).toContainText("Escanear documento");
  await page.getByRole("button",{name:"Quitar Escanear documento de las herramientas recientes"}).click();
  await expect(link).toHaveCount(0);
});
