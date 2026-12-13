import { readFile } from "node:fs/promises";
import { expect, test } from "./fixtures";

test.use({ launchOptions: { args: ["--use-fake-device-for-media-stream"] } });

// Synthetic sources only. Don't grant access to a desktop, camera or microphone.
for (const route of ["voice-recorder","screen-recorder"]) {
  test(route+" asks only after Start and recovers from denial",async({page})=>{
    await page.addInitScript(() => {
      const deny = async () => {
        document.body.dataset.asked = "yes";
        throw new DOMException("Permission denied","NotAllowedError");
      };
      Object.defineProperties(navigator.mediaDevices,{
        getDisplayMedia:{value:deny},getUserMedia:{value:deny},
      });
    });
    await page.goto("/"+route);
    const start=page.getByRole("button",{name:"Start recording",exact:true});
    await expect(start).toBeEnabled();
    await expect(page.locator("body")).not.toHaveAttribute("data-asked");
    await start.click();
    await expect(page.getByRole("alert").filter({hasText:"Permission to use"})).toBeVisible();
    await expect(start).toBeEnabled();
    await expect(page.getByRole("button",{name:"Stop",exact:true})).toHaveCount(0);
    await expect(page.getByRole("button",{name:/^Download (WAV|WebM|MP4)$/i})).toHaveCount(0);
  });
}

for (const delayed of [false,true]) test("ending a display share releases the camera and microphone "+(delayed?"during permission":"during recording"),async({page})=>{
  await page.addInitScript((delay: boolean)=>{
    const tracks: MediaStreamTrack[]=[];
    const add=(s:MediaStream)=>{tracks.push(...s.getTracks());return s;};
    const video=(color:string)=>{
      const canvas=document.createElement("canvas");
      canvas.width=320; canvas.height=180;
      const ctx=canvas.getContext("2d")!;
      const s=canvas.captureStream(15);
      const timer=setInterval(()=>{
        if(!s.active) { clearInterval(timer); return; }
        ctx.fillStyle=color;ctx.fillRect(0,0,320,180);
        ctx.fillStyle="white";ctx.fillRect(performance.now()/10%320,30,10,10);
      },50);
      return add(s);
    };
    let grant=()=>{};
    Object.defineProperties(navigator.mediaDevices,{
      getDisplayMedia:{value:async()=>video("teal")},
      getUserMedia:{value:async(o:MediaStreamConstraints)=>{
        if(o.video) return video("navy");
        if(delay) await new Promise<void>(resolve=>{grant=resolve;document.body.dataset.waiting="yes";});
        const ctx=new AudioContext(), osc=ctx.createOscillator(), dst=ctx.createMediaStreamDestination();
        osc.connect(dst);osc.start();
        return add(dst.stream);
      }},
    });
    window.addEventListener("test-end",()=>{
      const display=tracks[0]!;display.stop();display.dispatchEvent(new Event("ended"));
    });
    window.addEventListener("test-grant",()=>grant());
    window.addEventListener("test-check",()=>{document.body.dataset.tracks=tracks.map(t=>t.readyState).join(",");});
  },delayed);
  await page.goto("/screen-recorder");
  await page.getByLabel("Screen with my camera in a corner").check();
  await page.getByLabel("Record my microphone").check();
  const start=page.getByRole("button",{name:"Start recording",exact:true});
  await start.click();
  if(delayed) await expect(page.locator("body")).toHaveAttribute("data-waiting","yes");
  else {
    await expect(page.getByRole("button",{name:"Stop",exact:true})).toBeVisible();
    await page.waitForTimeout(1400);
  }
  await page.evaluate(()=>window.dispatchEvent(new Event("test-end")));
  await expect(start).toBeEnabled();
  if(delayed) {
    await expect(page.getByText(/Sharing ended before recording started/)).toBeVisible();
    await page.evaluate(()=>window.dispatchEvent(new Event("test-grant")));
  }
  await expect.poll(()=>page.evaluate(()=>{window.dispatchEvent(new Event("test-check"));return document.body.dataset.tracks;})).toEqual("ended,ended,ended");
  if(delayed) {
    await expect(page.getByLabel("Recording 1",{exact:true})).toHaveCount(0);
  } else {
    const [download]=await Promise.all([page.waitForEvent("download"),page.getByRole("button",{name:/^Download (webm|mp4)$/i}).click()]);
    const data=await readFile((await download.path())!);
    const stats=await page.evaluate(async b=>{
      const file=new Uint8Array(b);
      const audio=await new AudioContext().decodeAudioData(file.slice().buffer);
      const v=document.createElement("video");
      const url=URL.createObjectURL(new Blob([file]));
      try {
        await new Promise<void>((ok,fail)=>{v.onloadeddata=()=>ok();v.onerror=fail;v.src=url;});
        return {width:v.videoWidth,height:v.videoHeight,sound:audio.getChannelData(0).some(x=>Math.abs(x)>0.01)};
      } finally { URL.revokeObjectURL(url); }
    },[...data]);
    expect(stats).toEqual({width:320,height:180,sound:true});
  }
});

for (const route of ["voice-recorder", "screen-recorder", "audio-studio"]) {
  test(route + " rejects a late grant after Cancel", async ({page}) => {
    await page.addInitScript(() => {
      const wait = () => new Promise<MediaStream>(resolve => {
        document.body.dataset.waiting = "yes";
        window.addEventListener("late-grant", () => {
          const synthetic = document.createElement("canvas").captureStream(5);
          resolve(synthetic);
          window.addEventListener("check-late", () => {
            document.body.dataset.track = synthetic.getTracks()[0]!.readyState;
          });
        }, {once: true});
      });
      Object.defineProperties(navigator.mediaDevices, {
        getUserMedia: {value: wait}, getDisplayMedia: {value: wait},
      });
    });
    await page.goto("/" + route);
    if (route === "audio-studio") await page.getByRole("button", {name: "Set up a recording"}).click();
    await page.getByRole("button", {name: "Start recording", exact: true}).click();
    await expect(page.locator("body")).toHaveAttribute("data-waiting", "yes");
    await page.getByRole("button", {name: /^Cancel( microphone request| recording request)?$/}).click();
    await page.evaluate(() => window.dispatchEvent(new Event("late-grant")));
    await expect.poll(() => page.evaluate(() => {
      window.dispatchEvent(new Event("check-late"));
      return document.body.dataset.track;
    })).toBe("ended");
    await expect(page.getByRole("button", { name: "Stop", exact: true })).toHaveCount(0);
  });
}

for (const route of ["voice-recorder", "screen-recorder"]) {
  test(route + " releases paused recording on pagehide and does not restart on return", async ({ page }) => {
    await page.addInitScript(() => {
      const tracks: MediaStreamTrack[] = [];
      const add = (s:MediaStream) => { tracks.push(...s.getTracks()); return s; };
      Object.defineProperties(navigator.mediaDevices, {
        getDisplayMedia: {value: async () => add(document.createElement("canvas").captureStream(5))},
        getUserMedia: {value: async () => add(new AudioContext().createMediaStreamDestination().stream)},
      });
      window.addEventListener("check-sources", () => {
        document.body.dataset.released = String(tracks.length > 0 && tracks.every(t => t.readyState === "ended"));
      });
    });
    await page.goto("/"+route);
    const start = page.getByRole("button", {name:"Start recording", exact:true});
    await start.click();
    await page.getByRole("button", {name:"Pause", exact:true}).click();
    await page.evaluate(() => {
      window.dispatchEvent(new PageTransitionEvent("pagehide", {persisted:true}));
      window.dispatchEvent(new PageTransitionEvent("pageshow", {persisted:true}));
      window.dispatchEvent(new Event("check-sources"));
    });
    await expect(page.locator("body")).toHaveAttribute("data-released","true");
    await expect(start).toBeEnabled();
  });
}

test.describe("browser permission denial", () => {
  test.use({ permissions: [] });
  test("a browser-denied microphone remains idle and can be retried", async ({page}) => {
    await page.goto("/voice-recorder");
    expect(await page.evaluate(async () => (await navigator.permissions.query({name: "microphone" as PermissionName})).state)).toBe("denied");
    const start = page.getByRole("button", {name: "Start recording", exact:true});
    await start.click();
    await expect(page.getByRole("alert").filter({hasText:/Permission to use/})).toBeVisible();
    await expect(start).toBeEnabled();
    await expect(page.getByRole("button",{name:"Stop",exact:true})).toHaveCount(0);
  });
});

for (const state of ["denied", "prompt", "unsupported"] as const) {
  test("microphone device error with " + state + " permission has the right recovery", async ({page}) => {
    await page.addInitScript(permission => {
      Object.defineProperty(navigator.mediaDevices, "getUserMedia", {value: async () => {
        throw new DOMException("Device unavailable", "NotFoundError");
      }});
      Object.defineProperty(navigator.permissions, "query", {value: async () => {
        if (permission === "unsupported") throw new TypeError("Unsupported permission");
        return { state: permission };
      }});
    }, state);
    await page.goto("/voice-recorder");
    const start = page.getByRole("button", {name:"Start recording",exact:true});
    await start.click();
    const message = state === "denied" ? /Permission to use the microphone/ : /No microphone was found/;
    await expect(page.getByRole("alert").filter({hasText:message})).toBeVisible();
    await expect(start).toBeEnabled();
    await expect(page.getByRole("button",{name:"Stop",exact:true})).toHaveCount(0);
  });
}
