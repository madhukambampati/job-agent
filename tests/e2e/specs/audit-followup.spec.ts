import { careerKitLive } from "../../../apps/web/src/lib/products";
import { X509Certificate, createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { PDFDocument, PDFName } from "@cantoo/pdf-lib";
import { expect, test } from "./fixtures";

test("PDF sizes attribute shared and auxiliary streams once, including the file overhead", async ({page}) => {
  const doc = await PDFDocument.create();
  const stream = (n:number, props:Record<string,string | number>={}) =>
    doc.context.register(doc.context.stream(new Uint8Array(n).fill(32),props));
  const contents = stream(242);
  const img = stream(1200,{Type:"XObject",Subtype:"Image",Width:20,Height:20,BitsPerComponent:8,ColorSpace:"DeviceRGB"});
  for (const p of [doc.addPage(), doc.addPage()]) {
    p.node.set(PDFName.of("Resources"),doc.context.obj({XObject:{Img:img}}));
    p.node.set(PDFName.of("Contents"),doc.context.obj([contents]));
  }
  stream(57,{N:3});
  stream(134,{Type:"Metadata",Subtype:"XML"});
  stream(101,{Type:"EmbeddedFile"});
  doc.context.register(doc.context.obj({Type:"FontDescriptor",FontFile2:stream(41)}));
  const bytes = Buffer.from(await doc.save({useObjectStreams:false}));
  await page.goto("/pdf-size-analyzer");
  await page.getByLabel("Choose a PDF",{exact:true}).setInputFiles({name:"streams.pdf",mimeType:"application/pdf",buffer:bytes});
  const panel = page.getByRole("region",{name:"Report"});
  await expect(panel.getByText("Images (1)",{exact:true})).toBeVisible();
  const actual = await panel.locator("span[title$=' bytes']").evaluateAll(rows=>rows.map(x=>parseInt(x.title)));
  expect(actual).toEqual([1200,41,242,101,134,bytes.length-1718]);
});

test("draws handle invalid ranges without freezing, clear stale values and recover",async ({page})=>{
  await page.goto("/random-number-generator");
  const out = page.getByRole("region",{name:"Result",exact:true});
  const lo = page.getByLabel("From",{exact:true});
  const hi = page.getByLabel("To",{exact:true});
  await lo.fill("0.1");
  await expect(page.getByText(/Enter whole numbers between/)).toBeVisible();
  await hi.fill("0.7");
  await expect(out.getByLabel("Numbers",{exact:true})).toHaveCount(0);
  await lo.fill("-3"); await hi.fill("-3");
  await expect(out.getByLabel("Numbers",{exact:true})).toHaveValue("-3");
  for (const route of ["random-token-generator","random-line-picker","dice-roller"]) {
    await page.goto("/"+route);
    if (route==="random-line-picker") await page.getByLabel("List, one item per line",{exact:true}).fill("first\nsecond");
    await page.getByLabel("How many",{exact:true}).fill("0");
    await expect(page.getByText(/Enter a whole number from/).first()).toBeVisible();
  }
});

test("readability, format and checksum, password estimate and hash candidates match independent samples", async ({page})=>{
  const output = page.getByRole("region",{name:"Result",exact:true});
  await page.goto("/readability-checker");
  await page.getByLabel("English text",{exact:true}).fill("The cat sat. The dog slept");
  await expect(output).toContainText("119.2");
  await expect(output).toContainText("-2.6");
  await page.goto("/gstin-validator");
  const id=page.getByLabel("GSTIN",{exact:true});
  await id.fill("27AAPFU0939F1ZV");
  await expect(output).toContainText("Valid format and check character");
  await expect(output).not.toContainText("AAPFU0939F");
  await expect(output).toContainText("AAPFU••••F");
  await id.fill("27AAPFU0939F1ZU");
  await expect(output).toContainText("Not valid");
  await page.goto("/password-strength-checker");
  await page.getByLabel("Password",{exact:true}).fill("12345678901234567890");
  await expect(output).toContainText(/weak/i);
  await page.getByLabel("Password",{exact:true}).fill("Password".repeat(4));
  await expect(output).toContainText("Very weak");
  await expect(output).toContainText("pattern repeats");
  await page.goto("/hash-identifier");
  const hash=page.getByLabel("Hash",{exact:true});
  for (const alg of ["sha1","sha256","sha384","sha512"]) {
    await hash.fill(createHash(alg).update("sample").digest("hex"));
    await expect(output).toContainText("SHA-"+alg.slice(3));
  }
  await hash.fill("z".repeat(43)+"====");
  await expect(output).toContainText("Not recognised");
});

test("certificate fingerprint and validity match OpenSSL, damaged DER clears the result",async ({page})=>{
  const pem=await readFile(new URL("../../../modules/dev-tools/test/fixtures/test-cert.pem",import.meta.url),"utf8");
  const cert=new X509Certificate(pem);
  await page.goto("/certificate-decoder");
  const input=page.getByLabel("Certificate (PEM)",{exact:true});
  await input.fill(pem);
  const result=page.getByRole("region",{name:"Result",exact:true});
  await expect(result).toContainText(cert.fingerprint256);
  await expect(result).toContainText(new Date(cert.validTo).toUTCString());
  await expect(result).toContainText("Matching names do not prove self-signing");
  await input.fill("-----BEGIN CERTIFICATE-----\nMAA=\n-----END CERTIFICATE-----");
  await expect(page.getByText(/isn't an X.509 certificate/)).toBeVisible();
  await expect(page.getByText(cert.fingerprint256)).toHaveCount(0);
});

test("a tracked sample keeps its status and date across tabs but not an unconsented reload",async ({page})=>{
  test.skip(!careerKitLive, "CareerKit is pending in this build.");
  await page.goto("/careers?view=find");
  await page.getByLabel("Show fictional sample listings (not real jobs)").check();
  const card = page.locator("article").filter({hasText:"Northgate (fictional sample)"}).first();
  await card.getByRole("button",{name:"Save to tracker"}).click();
  const tracker=page.getByRole("tab",{name:/Tracker/i});
  await tracker.click();
  const list = page.getByRole("group",{name:"Tracker view"}).getByRole("button",{name:/list/i});
  await list.click();
  const status=page.getByLabel(/^Status for /).first();
  const date=page.getByLabel(/^Follow-up date for /).first();
  await status.selectOption("Interviewing");
  await date.fill("2030-07-23");
  await page.getByRole("tab",{name:/find/i}).click();
  await tracker.click(); await list.click();
  await expect(status).toHaveValue("Interviewing");
  await expect(date).toHaveValue("2030-07-23");
  const q = page.getByLabel("Filter tracked roles");
  await q.fill("absent xyz"); await expect(status).toHaveCount(0);
  await q.fill("Northgate"); await expect(status).toHaveValue("Interviewing");
  await page.reload();
  await expect(page.getByText("Nothing tracked yet")).toBeVisible();
});
