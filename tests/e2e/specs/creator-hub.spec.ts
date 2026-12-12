import { readFile } from "node:fs/promises";
import type { Page } from "@playwright/test";
import { expect, expectAccessible, test } from "./fixtures";
import { decodePlan } from "../../../modules/studios/src/creator/model";

const button = (p: Page, name: string) => p.getByRole("button", { name, exact: true });
async function getFile(p: Page, name: string) {
  const [download] = await Promise.all([p.waitForEvent("download"),p.getByRole("button", { name: "Download " + name, exact: true }).click()]);
  return readFile((await download.path())!,"utf8");
}

test("hook to saved script, shots and moving teleprompter", async ({ page }) => {
  const sent: string[] = [];
  page.on("request",r => { if (r.postDataBuffer() || r.url().includes("CONFIDENTIAL")) sent.push(r.url()); });
  await page.goto("/");
  await page.getByRole("link",{name:/^Creator Hub/}).first().click();
  await expect(page.getByRole("heading", {level:1})).toHaveText("Creator Hub");
  await page.getByLabel("Search hooks").fill("part I made twice");
  await button(page,"Customize").click();
  await page.getByLabel("Customize hook").fill("CONFIDENTIAL test draft");
  await button(page,"Use hook").click();
  await button(page,"Apply template").click();
  await page.getByRole("textbox",{name:"Main content",exact:true}).fill("ఆలోచన हिन्दी فكرة ".repeat(25));
  await button(page,"Export script").click();
  const text=await getFile(page,"script.txt");
  expect(text).toContain("CONFIDENTIAL test draft"); expect(text).toContain("ఆలోచన हिन्दी فكرة");
  await button(page,"Create storyboard").click();
  await expect(page.getByRole("group",{name:/Scene \d/})).toHaveCount(4);
  await page.getByLabel("Recorded",{exact:true}).first().check();
  await page.getByLabel("Visual requirements").first().fill("Blue bowl");
  await button(page,"Export storyboard").click();
  expect(await getFile(page,"storyboard.txt")).toContain("Blue bowl");
  await button(page,"Read voice-over").click();
  const stage = page.getByRole("region",{name:"Reading view"});
  await expect(stage).toContainText("CONFIDENTIAL");
  await stage.focus(); await page.keyboard.press("Space");
  await expect.poll(() => stage.evaluate(el => el.scrollTop)).toBeGreaterThan(4);
  await page.keyboard.press("Space"); await expect(button(page,"Play")).toBeVisible();
  await page.keyboard.press("Home"); await expect.poll(()=>stage.evaluate(el=>el.scrollTop)).toBe(0);
  await page.getByLabel("Mirror",{exact:true}).check();
  expect(await stage.locator("div").evaluate(el=>getComputedStyle(el).transform)).toContain("-1");
  await expectAccessible(page);
  expect(sent).toEqual([]);
  expect(await page.evaluate(()=>JSON.stringify(localStorage))).not.toContain("CONFIDENTIAL");
});
test("planner has explicit retention and validated, confirmed import",async ({page})=>{
  await page.goto("/creator-hub");
  const keep = page.getByRole("checkbox",{name:"Keep calendar and favorites on this device"});
  await expect(keep).not.toBeChecked();
  await page.getByRole("button",{name:/^Favorite:/}).first().click();
  await button(page,"Content calendar").click();
  await page.getByLabel("Post title").fill("An original question");
  await page.getByLabel("Planned date").fill("2028-02-29");
  await button(page,"Add post").click();
  await button(page,"Export calendar and favorites").click();
  const text = await getFile(page,"creator-plan.json");
  const plan = decodePlan(text); expect(plan.stars.length).toBe(1); expect(plan.posts[0]?.day).toBe("2028-02-29");
  expect(await page.evaluate(()=>localStorage.getItem("studio.creator.planner"))).toBeNull();
  await keep.check(); await page.reload(); await button(page,"Content calendar").click();
  await expect(page.getByText("An original question", {exact:true})).toBeVisible();
  const load = (raw:string) => page.getByLabel(/Import plan/).setInputFiles({name:"draft.json",mimeType:"application/json",buffer:Buffer.from(raw)});
  await load("{}"); await expect(page.getByText(/current plan is unchanged/)).toBeVisible();
  await load(text.replace("An original question","Imported post"));
  await expect(page.getByText("An original question", {exact:true})).toBeVisible();
  await button(page,"Replace plan").click(); await expect(page.getByText("Imported post",{exact:true})).toBeVisible();
  page.once("dialog",d=>d.accept()); await keep.uncheck();
  expect(await page.evaluate(()=>localStorage.getItem("studio.creator.planner"))).toBeNull();
  await expectAccessible(page);
});
test("responsive creator sections and captions",async ({page})=>{
  await page.goto("/creator-hub");
  for(const width of [320,375,390,430,768,1024,1280,1440,1920]){
    await page.setViewportSize({width,height: width>1000?800:740});
    for (const name of ["Hook library","Content ideas","Script builder","Captions","Storyboard","Teleprompter","Content calendar"]) {
      await button(page,name).click();
      expect(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth),width+" "+name).toBe(true);
    }
  }
  await button(page,"Captions").click(); await button(page,"Tutorial").click();
  await button(page,"Use suggested tags").click(); await button(page,"Export caption").click();
  expect(await getFile(page,"caption.txt")).toContain("#CreatorLife");
});

for (const [i,locale] of ["te", "hi", "es", "ar"].entries()) test(`Creator starter script ${locale} preserves localized text`,async ({page})=>{
  const { default: messages } = await import("../../../scripts/i18n/tool-phrases.json",{with:{type:"json"}});
  const tx = (s:string) => messages.find((row:string[])=>row[0]===s)?.[i+1] ?? s;
  await page.addInitScript(l=>localStorage.setItem("ui.locale",l),locale);
  await page.goto("/creator-hub");
  await page.getByRole("button",{name:tx("Create script"),exact:true}).first().click();
  await button(page,tx("Apply template")).click();
  await button(page,tx("Open teleprompter")).click();
  const stage = page.getByRole("region",{name:tx("Reading view")});
  await expect(stage).toContainText(tx("Can you spot the part I made twice?"));
  await expect(stage).toContainText(tx("Which version would you keep?"));
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await expectAccessible(page);
});
