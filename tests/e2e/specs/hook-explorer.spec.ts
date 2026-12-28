import { setupCopy } from "./browser-controls";
import { readFile } from "node:fs/promises";
import type { Page } from "@playwright/test";
import { expect, expectAccessible, test } from "./fixtures";

const press=(page:Page,name:string)=>page.getByRole("button",{name,exact:true}).first().click();
async function shot(page:Page,name:string){
  if(!process.env.TOOLKIT_VISUAL_DOCS) return;
  if(["script","shots","calendar","video","thumbnail"].includes(name)) {
    await page.evaluate(() => window.scrollTo({top: 0, behavior: "instant"}));
    await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
  }
  await page.screenshot({path:test.info().outputPath(name+".png"),animations:"disabled",scale:"css"});
}
test("Hook Explorer views, playback, filters, copy, save and reduced motion",async({page,isMobile,browserName})=>{
  test.setTimeout(60000);
  await page.setViewportSize(isMobile?{width:390,height:844}:{width:1440,height:1000});
  await setupCopy(page, browserName);
  await page.goto("/creator-hub");
  await expect(page.getByText("182 hooks",{exact:true})).toBeVisible();
  await page.evaluate(()=>document.fonts.ready.then(()=>window.scrollTo(0,0)));
  await shot(page,"explorer");
  await press(page,"Swipe view");
  await press(page,"Next hook");
  await expect.poll(()=>page.locator(".ch-swipe").evaluate(el=>el.scrollLeft)).toBeGreaterThan(30);
  await press(page,"List view");
  await expect(page.locator(".ch-list>li")).toHaveCount(6);
  await press(page,"Grid view");
  const first=page.locator(".ch-card").first();
  const opening=await first.locator("h3").innerText();
  const previewButton=first.locator(".ch-visual button").first();
  await expect(previewButton).toHaveAccessibleName("Small business Preview "+opening);
  await first.getByText("Why it works").click();
  await expect(first.getByText("Sample CTA")).toBeVisible();
  await first.getByRole("button",{name:"Copy",exact:true}).click();
  await expect.poll(()=>page.evaluate(()=>navigator.clipboard.readText())).toBe(opening);
  await first.getByRole("button",{name:/^Favorite:/}).click();
  await press(page,"Favorites only");
  await expect(page.locator(".ch-card")).toHaveCount(1);
  await previewButton.click();
  const reel=page.getByRole("dialog",{name:"Reel preview"});
  await expect(reel).toContainText(opening);
  await expect(reel.getByRole("button",{name:"Shot",exact:true})).toHaveAttribute("aria-pressed","true",{timeout:6000});
  await press(page,"Pause");
  await shot(page,"reel");
  await press(page,"Call to action");
  await expect(reel).toContainText("What should I test next?");
  await page.keyboard.press("Escape");
  await expect(reel).toHaveCount(0);
  await press(page,"Clear filters");
  if(isMobile)await press(page,"Filters");
  await page.getByLabel("Niche",{exact:true}).selectOption("kitchen");
  await page.getByLabel("Tone",{exact:true}).selectOption("Curious");
  await expect(first.locator("h3")).toContainText("pan");
  await page.emulateMedia({reducedMotion:"reduce"});
  await expect(page.locator(".ch-stack > div > div").first()).toHaveCSS("animation-name","none");
  await previewButton.click();
  await expect(reel.getByRole("button",{name:"Play",exact:true})).toBeVisible();
  await expectAccessible(page);
});

test("brand brief through planned scenes, rehearsal, caption and text export",async({page})=>{
  test.setTimeout(60000);
  const sent:string[]=[];
  page.on("request",r=>{if(r.postDataBuffer()||r.url().includes("PRIVATEBRAND"))sent.push(r.url());});
  await page.goto("/creator-hub");
  await press(page,"Find hooks for my brand");
  const form=page.getByRole("dialog");
  await form.getByLabel("Industry").selectOption("tech");
  await form.getByLabel("Audience").fill("Editors on the road");
  await form.getByLabel("Product or service").fill("PRIVATEBRAND app");
  await form.getByLabel("Platform").selectOption("YouTube Shorts");
  await form.getByLabel("Objective").selectOption("Demonstrate");
  await shot(page,"brief");
  await press(page,"Find ideas");
  await expect(form.getByRole("radio")).toHaveCount(3);
  await expect(form).toContainText("Editors on the road");
  await form.getByRole("button",{name:/Show \d+ hooks/}).click();
  await expect(page.locator(".ch-match")).toContainText("PRIVATEBRAND app");
  await expect(page.getByLabel("Niche",{exact:true})).toHaveValue("tech");
  await press(page,"Create script");
  await expect(page.getByRole("textbox",{name:"Context",exact:true})).toHaveValue(/Editors on the road.*PRIVATEBRAND/);
  await expect(page.getByRole("textbox",{name:"Main content",exact:true})).toHaveValue(/Repeat the question/);
  await shot(page,"script");
  await press(page,"Create storyboard");
  const groups=page.getByRole("group",{name:/Scene \d/});
  const a=groups.first().getByLabel("Voice-over");
  const original=await a.inputValue();
  await groups.first().getByRole("button",{name:"Move later"}).click();
  await expect(groups.nth(1).getByLabel("Voice-over")).toHaveValue(original);
  await shot(page,"shots");
  await press(page,"Read voice-over");
  await expect(page.getByRole("region",{name:"Reading view"})).toContainText("PRIVATEBRAND");
  await press(page,"Write caption");
  await press(page,"Use script for caption");
  await press(page,"Use suggested tags");
  await press(page,"Export full draft");
  const [d]=await Promise.all([page.waitForEvent("download"),press(page,"Download creator-draft.txt")]);
  const text=await readFile((await d.path())!,"utf8");
  for(const part of [original,"#TechTips","PRIVATEBRAND app","Editors on the road","Scene 4"])expect(text).toContain(part);
  await press(page,"Plan a post");
  await press(page,"Use current idea");
  await expect(page.getByRole("combobox",{name:"Platform",exact:true})).toHaveValue("YouTube Shorts");
  await press(page,"Add post");
  await expect(page.locator("#main")).toContainText("PRIVATEBRAND app");
  expect(await page.evaluate(()=>JSON.stringify(localStorage)+JSON.stringify(sessionStorage))).not.toContain("PRIVATEBRAND");
  expect(sent).toEqual([]);
});

async function checkFrame(page: Page, label: string, dimensions: number[]) {
  const [download] = await Promise.all([page.waitForEvent("download"), press(page, label)]);
  const data = await readFile((await download.path())!);
  expect(download.suggestedFilename()).toMatch(/\.png$/i);
  const decoded = await page.evaluate(async encoded => {
    const img = new Image();
    img.src = "data:image/png;base64," + encoded;
    await img.decode();
    const canvas = document.createElement("canvas");
    canvas.width = 80;
    canvas.height = 45;
    const ctx = canvas.getContext("2d")!;
    ctx.drawImage(img, 0, 0, 80, 45);
    const pixels = ctx.getImageData(0, 0, 80, 45).data;
    let teal = 0, amber = 0;
    for (let i = 0; i < pixels.length; i += 4) {
      if (pixels[i] < 80 && pixels[i + 1] > 110 && pixels[i + 2] > 100) teal++;
      if (pixels[i] > 180 && pixels[i + 1] > 100 && pixels[i + 2] < 90) amber++;
    }
    return { dimensions: [img.naturalWidth, img.naturalHeight], teal, amber };
  }, data.toString("base64"));
  expect(decoded.dimensions).toEqual(dimensions);
  expect(decoded.teal).toBeGreaterThan(1000);
  expect(decoded.amber).toBeGreaterThan(250);
  if (process.env.TOOLKIT_VISUAL_DOCS) {
    await download.saveAs(test.info().outputPath(label === "Download" ? "design-frame.png" : "photo-frame.png"));
  }
}

test("an actual recorded canvas take passes to Video Studio and its frame opens in both image editors",async({page})=>{
  test.setTimeout(90000);
  await page.addInitScript(()=>{
    // WebKit can recreate the MediaDevices wrapper between the mock and the
    // button press. Pin this context's object so the real camera is never used.
    Object.defineProperty(navigator, "mediaDevices", { value: navigator.mediaDevices });
    Object.defineProperty(navigator.mediaDevices,"getUserMedia",{value:async (c:MediaStreamConstraints)=>{
      if(c.audio){
        const audio=new AudioContext(),out=audio.createMediaStreamDestination(),tone=audio.createOscillator();
        tone.connect(out);tone.start();return out.stream;
      }
      const canvas=document.createElement("canvas");canvas.width=480;canvas.height=270;
      const ctx=canvas.getContext("2d")!,stream=canvas.captureStream(20);
      const tick=()=>{
        ctx.fillStyle="#11b2a4";ctx.fillRect(0,0,480,270);
        ctx.fillStyle="#ffbe23";ctx.fillRect((performance.now()/10)%140,40,200,160);
        if(stream.active)requestAnimationFrame(tick);
      };
      tick();
      Object.assign(window,{cameraTrack:stream.getVideoTracks()[0]});
      return stream;
    }});
  });
  page.on("dialog",d=>d.accept());
  await page.goto("/creator-hub");
  await press(page,"Record & edit");
  await press(page,"Start recording");
  await expect(page.getByRole("button",{name:"Stop",exact:true})).toBeVisible();
  await page.waitForTimeout(1900);
  await press(page,"Stop");
  await expect(page.getByRole("button",{name:"Edit this recording"})).toBeVisible();
  expect(await page.evaluate(()=>(window as unknown as {cameraTrack:MediaStreamTrack}).cameraTrack.readyState)).toBe("ended");
  await press(page,"Edit this recording");
  await expect(page.getByText(/Added 1 file to the timeline/)).toBeVisible({timeout:20000});
  const timeline=page.locator('#main canvas[role=img]').first();
  await expect.poll(()=>timeline.evaluate((c:HTMLCanvasElement)=>{
    const data=c.getContext("2d")!.getImageData(0,0,c.width,c.height).data;
    let colored=0;for(let i=0;i<data.length;i+=16)if(data[i+1]>120&&data[i+2]>80)colored++;return colored;
  })).toBeGreaterThan(300);
  const dimensions=await timeline.evaluate((c:HTMLCanvasElement)=>[c.width,c.height]);
  await shot(page,"video");
  await press(page,"Use preview frame");
  await expect(page.getByText(/Image ready. Add text/)).toBeVisible({timeout:15000});
  await shot(page,"thumbnail");
  await checkFrame(page,"Download",dimensions);
  await press(page,"Photo Studio");
  await expect(page.locator("#main")).toContainText(/thumbnail.png/,{timeout:15000});
  await checkFrame(page,"Download photo",dimensions);
  expect(new URL(page.url()).pathname).toBe("/creator-hub");
});

test("localized discovery offers translated openings across all four additional languages",async({page,isMobile})=>{
  test.setTimeout(90000);
  const {default:rows}=await import("../../../scripts/i18n/tool-phrases.json",{with:{type:"json"}});
  await page.setViewportSize({width:isMobile?320:1280,height:isMobile?740:900});
  await page.goto("/creator-hub");
  const languages=["te","hi","es","ar"];
  for (const [i,language] of languages.entries()){
    const t=(key:string)=>rows.find(r=>r[0]===key)?.[i+1]??key;
    await page.locator(".ch-filters>select").selectOption(language);
    await expect(page.getByRole("heading",{name:t("Hook Explorer"),exact:true})).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute("dir",language==="ar"?"rtl":"ltr");
    const comparison=page.getByRole("checkbox",{name:t("Show English originals")});
    await expect(comparison).not.toBeChecked();
    await expect(page.locator(".ch-count p")).toHaveText(t("{count} hooks").replace("{count}","182"));
    const needle=t("What happens if I toast just half the spices?");
    await page.locator(".ch-search input").fill(needle);
    await expect(page.locator(".ch-card h3")).toHaveText(needle);
    await expect(page.locator(".ch-visual button").first()).toHaveAccessibleName([t("Food"),t("Preview"),needle].join(" "));
    await comparison.check();
    await expect(page.locator(".ch-card [lang=en]")).toHaveText("What happens if I toast just half the spices?");
    await comparison.uncheck();
    await page.locator(".ch-search input").clear();
    await page.evaluate(()=>document.fonts.ready.then(()=>window.scrollTo(0,0)));
    await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    await shot(page,"explorer-"+language);
    await press(page,t("Find hooks for my brand"));
    const panel=page.getByRole("dialog");
    await expect(panel.getByLabel(t("Audience"))).toBeVisible();
    await expect.poll(()=>panel.evaluate(p=>p.scrollWidth<=p.clientWidth)).toBe(true);
    await page.keyboard.press("Escape");
  }
});

test("recording notes match the chosen prompter source after a storyboard edit",async({page})=>{
  page.on("dialog",dialog=>dialog.accept());
  await page.goto("/creator-hub");
  await press(page,"Create script");
  await page.getByRole("textbox",{name:"Hook",exact:true}).fill("My revised script");
  await press(page,"Create storyboard");
  await page.getByRole("group",{name:/Scene 1/}).getByLabel("Voice-over").fill("My alternate voice-over");
  await press(page,"Read voice-over");
  await expect(page.getByRole("region",{name:"Reading view"})).toContainText("My alternate voice-over");
  await press(page,"Script");
  await press(page,"Record with script");
  const notes=page.locator("#main details[open]").filter({hasText:"Script"}).first();
  await expect(notes).toContainText("My revised script");
  await expect(notes).not.toContainText("My alternate voice-over");
  await press(page,"Storyboard");
  await press(page,"Read voice-over");
  await press(page,"Record with script");
  await expect(notes).toContainText("My alternate voice-over");
  await expect(notes).not.toContainText("My revised script");
});

test("calendar month navigation handles leap days and moves a saved post",async({page})=>{
  await page.goto("/creator-hub");
  await press(page,"Content calendar");
  const calendar=page.getByRole("region",{name:"Monthly calendar"});
  const day=page.getByLabel("Planned date");
  await day.fill("2028-01-31");
  await press(page,"Next month");
  await calendar.getByRole("button",{name:/February 29, 2028/}).click();
  await expect(day).toHaveValue("2028-02-29");
  await page.getByLabel("Post title").fill("Test leap day");
  await press(page,"Add post");
  await press(page,"Edit: Test leap day");
  await expect(calendar.getByRole("button",{name:/February 29, 2028.*1 planned post/})).toBeVisible();
  await shot(page,"calendar");
  await press(page,"Next month");
  await calendar.getByRole("button",{name:"March 1, 2028",exact:true}).click();
  await press(page,"Update post");
  await expect(page.locator('#main time[datetime="2028-03-01"]')).toBeVisible();
  await expect(page.locator('#main time[datetime="2028-02-29"]')).toHaveCount(0);
});

test("a delayed visual frame cannot take keyboard focus from the teleprompter", async ({page}) => {
  await page.goto("/creator-hub");
  await press(page, "Create script");
  const start = page.getByRole("button",{name:"Open teleprompter",exact:true});
  await expect(start).toBeEnabled();
  // Hold the navigation frame until the reader has moved to the prompter.
  await start.evaluate(button => {
    const request = window.requestAnimationFrame;
    const deferred: FrameRequestCallback[] = [];
    window.requestAnimationFrame = callback => deferred.push(callback);
    Object.assign(window, {resumeFrames: () => {
      window.requestAnimationFrame = request;
      for (const callback of deferred) request(callback);
    }});
    button.click();
  });
  const reader = page.getByRole("region",{name:"Reading view"});
  await reader.focus();
  await page.evaluate(async () => {
    (window as unknown as {resumeFrames: () => void}).resumeFrames();
    await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
  });
  await expect(reader).toBeFocused();
  await page.keyboard.press("Space");
  await expect(page.getByRole("button",{name:"Pause",exact:true})).toBeVisible();
});
