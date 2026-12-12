import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { samplePdf } from "../../../modules/pdf-tools/test/samples";
import { expect, test } from "./fixtures";

test("record the release views and check viewport boundaries", async ({ page, isMobile }, info) => {
  test.skip(isMobile || !process.env.TOOLKIT_VISUAL, "Opt-in evidence run with explicit viewport sizes.");
  test.setTimeout(300_000);
  const root = process.env.TOOLKIT_VISUAL ?? info.outputPath("after");
  await mkdir(root, { recursive: true });
  await page.emulateMedia({ reducedMotion: "reduce" });
  const screens: object[] = [], overflow: string[] = [];
  async function capture(name: string, fullPage = true) {
    await page.evaluate(async () => { await document.fonts.ready; await new Promise(requestAnimationFrame); });
    const actual = await page.evaluate(() => ({
      path: location.pathname, lang: document.documentElement.lang, dir: document.documentElement.dir,
      title: document.title, viewport: innerWidth, width: document.documentElement.scrollWidth, height: innerHeight,
    }));
    if (actual.width > actual.viewport) overflow.push(name);
    screens.push({name, ...actual});
    await page.screenshot({path: join(root,name+".png"),animations:"disabled",fullPage});
  }
  const items: [string, string, number, number, string?, boolean?][] = [
    ["home-desktop", "/", 1440, 1000], ["home-mobile", "/", 390, 844], ["home-tablet", "/", 768, 1024],
    ["tools", "/tools", 1440, 1000], ["search", "/tools?q=invoice", 1440, 1000],
    ["merge", "/merge-pdf", 1440, 1000], ["compress", "/compress-pdf", 1440, 1000], ["converter", "/image-converter", 1440, 1000],
    ["repair", "/image-watermark-remover", 1440, 1000], ["invoice", "/invoice-generator", 1440, 1000], ["passport", "/passport-photo", 1440, 1000],
    ["photo", "/photo-studio", 1440, 1000], ["design", "/design-studio", 1440, 1000], ["video", "/video-studio", 1440, 1000], ["audio", "/audio-studio", 1440, 1000],
    ["settings", "/settings", 1440, 1000], ["home-dark", "/", 1440, 1000, "en", true],
    ["tool-te", "/merge-pdf", 1440, 1000, "te"], ["tool-hi", "/invoice-generator", 1440, 1000, "hi"], ["tool-es", "/emi-calculator", 1440, 1000, "es"], ["tool-ar", "/image-watermark-remover", 390, 844, "ar"],
  ];
  await page.goto("/");
  for (const [name, url, width, height, locale = "en", dark = false] of items) {
    await page.setViewportSize({ width, height });
    await page.evaluate(({ locale,dark }) => {
      localStorage.setItem("ui.locale", locale);
      localStorage.setItem("vite-ui-theme", dark ? "dark" : "light");
    }, {locale,dark});
    await page.goto(url);
    await expect(page.locator("html")).toHaveAttribute("lang",locale);
    await expect(page.locator("#main h1").first()).toBeVisible();
    await expect(page.locator("main.prerender")).toHaveCount(0);
    await expect(page.locator("main [aria-busy=true]")).toHaveCount(0);
    if (name==="search") await expect(page.locator("a[data-tool-result]").first()).toBeVisible();
    if (name==="home-dark") await expect(page.locator("html")).toHaveClass(/dark/);
    await capture(name);
  }
  await page.setViewportSize({width:1280,height:900});
  await page.evaluate(()=>localStorage.setItem("ui.locale","en"));
  await page.goto("/");
  const choose = page.getByLabel("Choose files",{exact:true});
  await page.locator("#file-drop-heading").evaluate(el=>el.scrollIntoView({block:"center"}));
  await capture("smart-file-drop",false);
  const buffer = Buffer.from(await samplePdf(1));
  await choose.setInputFiles(["meeting.pdf","notes.pdf"].map(name=>({name,buffer,mimeType:"application/pdf"})));
  const pdfs=page.getByRole("region",{name:"PDF documents"});
  await expect(pdfs).toContainText("meeting.pdf");
  await pdfs.evaluate(node=>node.scrollIntoView({block:"center"}));
  await capture("file-action-suggestions",false);
  await page.goto("/creator-hub");
  await expect(page.getByLabel("Search hooks")).toBeVisible();
  await capture("creator-hub",false);
  await page.getByLabel("Search hooks").fill("part I made twice");
  await page.getByLabel("Search hooks").evaluate(node=>node.scrollIntoView({block:"center"}));
  await capture("hook-library",false);
  for (const [name,label] of [["script-builder","Script builder"],["teleprompter","Teleprompter"],["content-calendar","Content calendar"]] as const) {
    await page.getByRole("button",{name:label,exact:true}).click();
    await expect(page.getByRole("heading",{name:label,exact:true}).first()).toBeVisible();
    await capture(name);
  }
  await writeFile(join(root,"manifest.json"),JSON.stringify({screens,overflow},null,2));
  expect(screens).toHaveLength(28);
  expect(overflow).toEqual([]);
});
