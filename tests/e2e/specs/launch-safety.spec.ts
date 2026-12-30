import { careerKitLive } from "../../../apps/web/src/lib/products";
import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { PDFDocument } from "@cantoo/pdf-lib";
import { registry } from "../../../apps/web/src/lib/registry";
import { releaseFlags } from "../../../packages/core/src/release";
import { indexingOrigins, sitemapPaths } from "../site-target";
import { expect, expectAccessible, test } from "./fixtures";

const removed = ["image-watermark-remover", "video-watermark-remover", "pdf-watermark-remover", "card-number-checker", "aadhaar-validator", "pan-validator", "sin-validator", "totp-generator"];
const blocked = [...removed, ...Object.entries(releaseFlags).filter(([,on]) => !on).map(([id]) => id)];

test("closed tools are absent from metadata, search, directory, deep links and handoffs", async ({ page, baseURL, guard }) => {
  test.setTimeout(120_000);
  const sitemap = await (await page.request.get("/sitemap.xml")).text();
  for (const id of blocked) {
    expect(registry.some(tool => tool.id === id || tool.variantOf === id || tool.route === "/" + id)).toBe(false);
    expect(sitemap).not.toContain("/" + id);
    for (const suffix of ["", "?enabled=true"]) {
      const path = "/" + id + suffix;
      guard.expectedNotFound.add(new URL("/unavailable"+suffix,baseURL).href);
      guard.expectedNotFound.add(new URL(path, baseURL).href);
      const response = await page.goto(path);
      const paused = id === "redact-pdf";
      if (baseURL!.startsWith("https:")) expect(response?.status(),path).toBe(paused ? 200 : 404);
      await expect(page.getByRole("heading", { level:1, name: paused ? "PDF redaction is temporarily unavailable" : "Page not found" })).toBeVisible();
      if (paused) {
        await expect(page).toHaveURL(/\/redaction-status(\?|$)/);
        await expect(page.locator("main")).toContainText("Keep the original private");
        await expect(page.locator("main button, main form")).toHaveCount(0);
      }
      await expect(page.locator("main input,main textarea,main canvas")).toHaveCount(0);
    }
  }
  await page.goto("/tools?group=watermark");
  await expect(page.locator("a[data-tool-result]").first()).toBeVisible();
  const links = await page.locator("a").evaluateAll(links => links.map(a => a.pathname));
  for (const id of blocked) expect(links).not.toContain("/"+id);
  for (const route of ["/watermark-pdf","/add-text-to-image"]) expect(links).toContain(route);
  for (const query of ["watermark remover","Card Number Checker","Aadhaar","TOTP","redact pdf"]) {
    await page.locator("#tool-search").fill(query);
    for (const id of blocked) await expect(page.locator('a[href="/'+id+'"]')).toHaveCount(0);
  }
  await page.goto("/");
  await page.getByLabel("Choose files",{exact:true}).setInputFiles({name:"synthetic.pdf",mimeType:"application/pdf",buffer:Buffer.from(await (await PDFDocument.create()).save())});
  await expect(page.getByText("synthetic.pdf").first()).toBeVisible();
  await expect(page.locator("main")).not.toContainText(/watermark (repair|remover)/i);
  if (!releaseFlags["redact-pdf"]) await expect(page.locator("main")).not.toContainText(/redact pdf/i);
});

test("CSV preserves ragged rows and duplicate headers in downloaded JSON and rejects corrupted or oversized input", async ({page})=>{
  test.setTimeout(150_000);
  await page.goto("/csv-to-json");
  const input=page.getByLabel("CSV",{exact:true});
  const download=page.getByRole("button",{name:"Download data.json"});
  await expect(input).toBeVisible();
  await expect(download).toHaveCount(0);
  await input.fill('a,a,a_2\r\n001,02,3,4\r\n"hello,\nworld",,end\r\n""');
  const [file]=await Promise.all([page.waitForEvent("download"),download.click()]);
  expect(JSON.parse(await readFile((await file.path())!,"utf8"))).toEqual([
    {a:"001",a_3:"02",a_2:"3",column4:"4"},
    {a:"hello,\nworld",a_3:"",a_2:"end",column4:""},
    {a:"",a_3:"",a_2:"",column4:""}
  ]);
  await input.fill("one,row");
  await expect(page.getByRole("alert")).toContainText(/No data rows/);
  await input.fill('x\n"truncated');
  await expect(page.getByRole("alert")).toContainText(/never closed/);
  await expect(download).toHaveCount(0);
  const choose=page.locator('main input[type=file]').first();
  for (const [buffer,error] of [[Buffer.from([0xff,0,0xfe]),/UTF-8/],[Buffer.alloc(5000001),/larger than 5 MB/]] as const) {
    await input.fill("x,y\n1,"+buffer.length);
    await expect(download).toBeVisible();
    await choose.setInputFiles({name:"damaged.csv",mimeType:"text/csv",buffer});
    await expect(page.getByText(error).first()).toBeVisible();
    await expect(download).toHaveCount(0);
  }
  await input.fill("a,b\n"+"001,ok\n".repeat(3000));
  await expect(download).toBeVisible();
  const [big]=await Promise.all([page.waitForEvent("download"),download.click()]);
  const rows=JSON.parse(await readFile((await big.path())!,"utf8"));
  expect(rows.length).toBe(3000);
  expect(rows.at(-1)).toEqual({a:"001",b:"ok"});
});

test("email extraction is bounded and checksums run in a local worker", async ({page})=>{
  await page.goto("/extract-emails");
  const text=page.locator("main textarea").first();
  await text.fill("hello person@example.invalid and person@example.invalid https://example.invalid/no-fetch");
  await expect(page.getByLabel("Found",{exact:true})).toHaveValue("person@example.invalid");
  await text.fill(Array.from({length:101},(_,i)=>"p"+i+"@example.invalid").join(" "));
  await expect(page.getByRole("alert")).toContainText("Bulk extraction");
  await expect(page.getByLabel("Found",{exact:true})).toHaveCount(0);
  await page.goto("/file-checksum");
  const bytes=Buffer.from("fixture content","utf8");
  await page.locator("main input[type=file]").first().setInputFiles({name:"check.txt",mimeType:"text/plain",buffer:bytes});
  await expect(page.locator('dd[data-label="SHA-256"]')).toHaveText(createHash("sha256").update(bytes).digest("hex"));
  await page.getByRole("button",{name:"Clear file"}).click();
  await expect(page.locator('dd[data-label="SHA-256"]')).toHaveCount(0);
});

test("a PDF without an opening password cannot be stripped of owner restrictions",async ({page})=>{
  const pdf=await PDFDocument.create();
  pdf.addPage();
  pdf.encrypt({userPassword:"",ownerPassword:"fixture-owner",permissions:{}});
  await page.goto("/unlock-pdf");
  await page.locator("main input[type=file]").first().setInputFiles({name:"permissions.pdf",mimeType:"application/pdf",buffer:Buffer.from(await pdf.save())});
  await expect(page.getByText(/restrictions-only PDF/)).toBeVisible();
  await expect(page.getByRole("button",{name:"Remove password"})).toHaveCount(0);
});

test("synthetic secrets do not reach storage, network, browser URLs, console or third parties",async ({page,guard})=>{
  const marker="LocalFixture789XYZ";
  const token="eyJhbGciOiJIUzI1NiJ9."+Buffer.from(JSON.stringify({sub:marker})).toString("base64url")+".c2ln";
  const observed:string[]=[];
  page.on("request",r=>observed.push(r.url(),r.postData()??"",JSON.stringify(r.headers())));
  page.on("console",msg=>observed.push(msg.text()));
  page.on("pageerror",e=>observed.push(e.message));
  await page.addInitScript(()=>{
    const state={writes:[] as string[]};
    Object.assign(window,{__audit:state});
    for(const [proto,methods] of [[Storage.prototype,["setItem"]],[IDBObjectStore.prototype,["put","add"]]] as const){
      for(const method of methods){
        const obj=proto as unknown as Record<string,(...args:unknown[])=>unknown>;
        const original=obj[method]!;
        obj[method]=function(...args:unknown[]){ state.writes.push(JSON.stringify(args)); return original.apply(this,args); };
      }
    }
  });
  for (const [path,field,value] of [["/hash-generator","Text",marker],["/jwt-decoder","JSON Web Token",token],["/password-strength-checker","Password",marker],["/tools","Search tools",marker]] as const){
    await page.goto(path);
    const input=path==="/tools"?page.locator("#tool-search"):page.getByLabel(field,{exact:true}).first();
    await input.fill(value);
    if(path==="/hash-generator")await expect(page.locator("main")).toContainText(createHash("sha256").update(value).digest("hex"));
    if(path==="/jwt-decoder")await expect(page.locator("main textarea[readonly]").first()).toHaveValue(/LocalFixture/);
    if(path==="/password-strength-checker")await expect(page.getByTestId("meter")).toBeVisible();
    if(path==="/tools")await expect(input).toHaveValue(marker);
    observed.push(await page.evaluate(async()=>JSON.stringify({
      url:location.href,local:localStorage,session:sessionStorage,cookie:document.cookie,history:history.state,
      writes:(window as unknown as {__audit:unknown}).__audit,
      caches:await Promise.all((await caches.keys()).map(async key=>(await (await caches.open(key)).keys()).map(r=>r.url)))
    })));
  }
  await page.goto("/");
  await page.getByRole("combobox",{name:"Search tools",exact:true}).fill(marker);
  await page.keyboard.press("Enter");
  await expect(page.locator("#tool-search")).toHaveValue(marker);
  observed.push(page.url(),...guard.requests);
  for(const value of [marker,token])expect(observed.some(item=>item.includes(value))).toBe(false);
});

test("policy navigation, owner reporting link and point-of-use safeguards",async ({page})=>{
  test.setTimeout(120_000);
  for (const path of ["privacy","terms","cookies","copyright","acceptable-use","disclaimer","contact"]) {
    await page.goto("/"+path);
    await expect(page.getByRole("navigation",{name:"Policies and contact"})).toBeVisible();
    await expect(page.getByText(/Madhu Babu K independently operates .* from Canada/)).toBeVisible();
    if (["contact","copyright","privacy"].includes(path)) {
      const card=page.getByRole("heading",{name:"Contact the operator"}).locator("..");
      const link=card.getByRole("link");
      if ((await link.getAttribute("href"))?.startsWith("mailto:")) {
        await expect(link).toHaveAttribute("href","mailto:"+(await link.innerText()).trim());
        await expect(card).not.toContainText("no dedicated reporting inbox");
      } else {
        await expect(link).toHaveAttribute("href","https://x.com/madhubabukm");
        await expect(card).toContainText("no dedicated reporting inbox");
      }
    }
    if (path === "terms") await expect(page.getByRole("link",{name:"Notices and source code"})).toHaveAttribute("href","/licenses/THIRD_PARTY_NOTICES.txt");
    await expectAccessible(page);
  }
  for (const id of ["sign-pdf","signature-resizer","invoice-generator","passport-photo","voice-recorder","screen-recorder","unlock-pdf","extract-emails","hash-generator","password-generator","jwt-decoder","bmi-calculator","calorie-calculator","emi-calculator","gst-calculator","interest-calculator"]) {
    await page.goto("/"+id);
    await expect(page.locator("[data-safeguard]"),id).toBeVisible();
  }
});

test("blocked storage still allows in-memory generation and clearing secrets",async({page})=>{
  await page.addInitScript(()=>{
    for(const key of ["localStorage","sessionStorage"]) Object.defineProperty(window,key,{get(){throw new DOMException("Storage blocked","SecurityError")}});
  });
  await page.goto("/password-generator");
  const generated=page.getByRole("list",{name:"Generated passwords"});
  await expect(generated.locator("code")).toHaveCount(1);
  await page.getByRole("button",{name:"Clear passwords"}).click();
  await expect(generated).toHaveCount(0);
  await page.getByRole("button",{name:"Generate",exact:true}).click();
  await expect(generated.locator("code")).toHaveCount(1);
});

test("reporting links, visible notices and site indexing", async ({page,baseURL}) => {
  test.setTimeout(90000);
  for (const [alias, destination, heading] of [["dmca","copyright","Copyright and DMCA requests"],["abuse","contact","Report abuse"]] as const) {
    const response = await page.goto("/"+alias);
    if (baseURL?.startsWith("https:")) expect(response?.status()).toBe(200);
    await expect(page).toHaveURL(new RegExp("/"+destination+"$"));
    await expect(page.getByRole("heading",{name:heading,exact:true})).toBeVisible();
    await expect(page.locator("main a[href^='mailto:'],main a[href^='https://x.com/madhubabukm']")).toHaveCount(1);
  }
  for (const [route, message] of [
    ["learn", /not accredited/], ["certificate-decoder", /Never paste a private key/],
    ["sign-pdf", /certificate-based digital signature/], ["invoice-generator", /accounting or tax advice/],
    ["careers", /No interview or job is guaranteed/], ["ai-models", /Mobile data charges/],
    ["image-to-text", /Mobile data charges/], ["pdf-ocr", /Mobile data charges/],
  ] as const) {
    if (route === "careers" && !careerKitLive) continue;
    await page.goto("/"+route);
    const note = page.locator("[data-safeguard]");
    await expect(note).toBeVisible();
    await expect(note).toContainText(message);
    if (route==="image-to-text" || route==="pdf-ocr") {
      await expect(page.getByRole("region",{name:"Download the model"})).toContainText(/Download size: .+Wi-Fi/);
    }
  }
  const { preview, siteUrl } = await indexingOrigins(baseURL);
  const sitemap = await page.request.get("/sitemap.xml");
  expect(sitemap.status()).toBe(200);
  const paths = sitemapPaths(await sitemap.text(), preview ?? siteUrl);
  if (preview || siteUrl) {
    const tools = registry.filter(t => t.status === "available").map(t => t.route);
    expect(paths).toEqual(expect.arrayContaining(["/", "/merge-pdf", "/copyright", "/contact", ...tools]));
    expect(paths.filter(path => ["/settings", "/recent", "/my-data", "/404", "/redaction-status", "/dmca", "/abuse"].includes(path))).toHaveLength(0);
    expect(paths.includes("/redact-pdf")).toBe(releaseFlags["redact-pdf"]);
  } else {
    expect(paths).toEqual([]);
  }
  const canonical = page.locator('link[rel="canonical"]');
  if (siteUrl) {
    await expect(page.locator('meta[name=robots][content*="noindex" i], meta[name=robots][content="none" i]')).toHaveCount(0);
    await expect(canonical).toHaveAttribute("href", siteUrl + new URL(page.url()).pathname);
  } else {
    await expect(page.locator("meta[name=robots]")).toHaveAttribute("content","noindex");
    await expect(canonical).toHaveCount(0);
  }
});

test("the navy navigation surface stays legible in the light theme",async ({page,isMobile}) => {
  await page.addInitScript(() => {
    if (location.pathname === "/") localStorage.setItem("vite-ui-theme","light");
  });
  await page.goto("/");
  await expect(page.locator("html")).not.toHaveClass(/dark/);
  await expect(page.getByRole("heading",{level:1})).toHaveText("Your files. Your tools. Your device.");
  await page.getByRole("button",{name:"Menu",exact:true}).click();
  const panel = page.locator("dialog.mobile-menu");
  await expect(panel).toBeVisible();
  await expect(panel).toHaveCSS("background-color","rgb(15, 32, 64)");
  await expect(panel.locator("nav a.active").first()).toHaveCSS("color","rgb(94, 234, 212)");
  await expectAccessible(page);
  await page.keyboard.press("Escape");
  await expect(panel).toBeHidden();
  if (!isMobile) {
    await page.goto("/tools");
    const sidebar = page.locator("#desktop-sidebar");
    await expect(sidebar).toBeVisible();
    await expect(sidebar).toHaveCSS("background-color","rgb(15, 32, 64)");
    await expect(sidebar.locator("nav a.active").first()).toHaveCSS("color","rgb(94, 234, 212)");
  }
  await expectAccessible(page);
});

test("Careers controls are legible from the first frame with reduced motion", async ({ page }) => {
  test.skip(!careerKitLive, "CareerKit is pending in this build.");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript(() => {
    // Capture the first paint of each panel. A retrying assertion can miss a fade.
    const seen = new WeakSet<Element>();
    new MutationObserver(() => {
      const panel = document.querySelector("#workspace-panel");
      if (!panel || seen.has(panel)) return;
      seen.add(panel);
      requestAnimationFrame(() => {
        panel.setAttribute("data-first-opacity", getComputedStyle(panel).opacity);
      });
    }).observe(document, { childList: true, subtree: true });
  });
  await page.goto("/careers");
  for (const id of ["find", "tracker", "review"]) {
    if (id !== "find") await page.locator("#workspace-tab-" + id).click();
    const panel = page.locator("#workspace-panel");
    await expect(panel).toHaveAttribute("aria-labelledby", "workspace-tab-" + id);
    await expect(panel).toHaveAttribute("data-first-opacity", "1");
    if (id === "find") await expectAccessible(page);
  }
});
