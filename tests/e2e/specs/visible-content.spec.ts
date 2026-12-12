import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import matrix from "../../../docs/platform/MULTILINGUAL_MATRIX.json" with {type:"json"};
import { expect, test } from "./fixtures";

// Reconstructed, not the unknown original route list. Exact English matches are a
// diagnostic, not a translation-quality score. Keep untranslated names and loanwords in the count.
test("visible main content for the reconstructed 13 by 5 sample", async ({page,isMobile},info) => {
  test.skip(isMobile,"One baseline width. Separate tests check responsive controls.");
  test.setTimeout(300_000);
  const dir=process.env.TOOLKIT_EVIDENCE || info.outputPath("language-sample");
  await mkdir(dir,{recursive:true});
  const baseline=new Map<string,Set<string>>();
  const results: object[]=[];
  const overflows:string[]=[];
  await page.goto("/");
  for(const language of matrix.languages) {
    await page.evaluate(lang=>localStorage.setItem("ui.locale",lang),language);
    for(const route of matrix.pages) {
      await page.goto(route);
      await expect(page.locator("html")).toHaveAttribute("lang",language);
      await expect(page.locator("#main h1").first()).toBeVisible();
      await expect(page.locator("html")).toHaveAttribute("dir",language==="ar" ? "rtl" : "ltr");
      await page.evaluate(()=>document.fonts.ready.then(()=>true));
      const sample=await page.locator("#main").evaluate(root=>{
        const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);
        const texts:string[]=[];
        for(let n=walker.nextNode();n;n=walker.nextNode()){
          const el=n.parentElement;
          if (!el || el.closest('[aria-hidden=true],.sr-only,script,style,option') || !el.getClientRects().length || getComputedStyle(el).visibility==="hidden") continue;
          const value=n.textContent?.trim().replace(/\s+/g," ") ?? "";
          if (/\p{L}/u.test(value)) texts.push(value);
        }
        return {texts,overflow:document.documentElement.scrollWidth>innerWidth,title:document.title};
      });
      if (language==="en") baseline.set(route,new Set(sample.texts));
      const same=sample.texts.filter(t=>baseline.get(route)!.has(t));
      const result={language,route,title:sample.title,visible:sample.texts.length,unchanged:same.length,changedPercent: Math.round(1000*(1-same.length/Math.max(1,sample.texts.length)))/10,overflow:sample.overflow,unchangedExamples:[...new Set(same)].slice(0,30)};
      results.push(result); if(sample.overflow)overflows.push(language+route);
      await writeFile(join(dir,"visible-content.json"),JSON.stringify(results,null,2));
      if(language==="en" || route==="/merge-pdf")await page.screenshot({path:join(dir,language+"-"+(route.slice(1)||"home")+".png"),animations:"disabled"});
      console.log(language,route,result.visible,result.changedPercent,sample.overflow);
    }
  }
  expect(results).toHaveLength(65);
  expect(overflows).toEqual([]);
});
