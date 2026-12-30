// @vitest-environment jsdom
// @vitest-environment-options {"url":"https://toolkit-ondevice.pages.dev/"}
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { VisitorFooter } from "./VisitorFooter";

let root: Root;
const read = vi.fn(async (_url: string, _options: RequestInit) => Response.json({ monthly: 1234, live: 2 }));
const advance = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
const signal = (name: string) => act(() => { window.dispatchEvent(new Event(name, { cancelable: true })); });

beforeEach(async () => {
  vi.useFakeTimers();
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("fetch", read);
  vi.stubGlobal("navigator", { onLine: true, webdriver: true, language: "en-US" });
  root = createRoot(document.createElement("div"));
  await act(async () => root.render(<VisitorFooter />));
});

afterEach(() => {
  act(() => root.unmount());
  read.mockClear();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

test("queued footer reads cannot start between beforeunload and pagehide, and resume on restore", async () => {
  signal("beforeunload");
  await advance(1);
  signal("online");
  expect(read).not.toHaveBeenCalled();
  signal("pagehide");
  signal("pageshow");
  await advance(1);
  expect(read).toHaveBeenCalledTimes(1);
  expect(read).toHaveBeenCalledWith("/api/visitors", expect.objectContaining({
    method: "POST", headers: { "X-Toolkit-Visitors": "read" }, credentials: "omit", referrerPolicy: "no-referrer",
  }));
  expect(read.mock.calls[0][1].body).toBeUndefined();
});

test("an unsaved-work prompt can cancel the navigation and retain the two-minute refresh", async () => {
  window.addEventListener("beforeunload", event => event.preventDefault(), { once: true });
  signal("beforeunload");
  await advance(1);
  expect(read).toHaveBeenCalledTimes(1);
  await advance(119_998);
  expect(read).toHaveBeenCalledTimes(1);
  await advance(1);
  expect(read).toHaveBeenCalledTimes(2);
});

// Exercise the same read-only path as a person browsing with Do Not Track.
async function observedFooter(doNotTrack: boolean) {
  let notify!: (near: boolean) => void;
  vi.stubGlobal("navigator", { onLine: true, language: "en-US", doNotTrack: doNotTrack ? "1" : "0" });
  vi.stubGlobal("IntersectionObserver", class {
    constructor(callback: (items: { isIntersecting: boolean }[]) => void) {
      notify = near => callback([{ isIntersecting: near }]);
    }
    observe() {}
    disconnect() {}
  });
  await act(async () => root.render(<VisitorFooter key="observed" />));
  return (near: boolean) => act(async () => notify(near));
}

test("an offscreen totals read never starts on a short visit, and restores after pagehide", async () => {
  await observedFooter(true);
  await advance(400);
  signal("beforeunload");
  signal("pagehide");
  await advance(5000);
  expect(read).not.toHaveBeenCalled();
  signal("pageshow");
  await advance(1);
  expect(read).toHaveBeenCalledTimes(1);
  expect(read.mock.calls[0][1].headers).toEqual({ "X-Toolkit-Visitors": "read" });
});

test("offscreen totals still load after startup and refresh on their normal interval", async () => {
  await observedFooter(true);
  await advance(1999);
  expect(read).not.toHaveBeenCalled();
  await advance(1);
  expect(read).toHaveBeenCalledTimes(1);
  await advance(119_999);
  expect(read).toHaveBeenCalledTimes(1);
  await advance(1);
  expect(read).toHaveBeenCalledTimes(2);
});

test("a footer approaching the viewport brings forward the read without a duplicate", async () => {
  const show = await observedFooter(true);
  await advance(450);
  expect(read).not.toHaveBeenCalled();
  await show(true);
  await advance(349);
  expect(read).not.toHaveBeenCalled();
  await advance(1);
  expect(read).toHaveBeenCalledTimes(1);
  await advance(29_999);
  expect(read).toHaveBeenCalledTimes(1);
  await advance(1);
  expect(read).toHaveBeenCalledTimes(2);
});

test("a countable visit is sent immediately even with the footer offscreen", async () => {
  await observedFooter(false);
  await advance(1);
  expect(read).toHaveBeenCalledTimes(1);
  expect(read.mock.calls[0][1].headers).toEqual({ "X-Toolkit-Visitors": "visit" });
});

test("a briefly visible footer during layout does not start a premature totals read", async () => {
  const show = await observedFooter(true);
  await show(true);
  await advance(200);
  await show(false);
  await advance(200);
  expect(read).not.toHaveBeenCalled();
  await show(true);
  await advance(349);
  expect(read).not.toHaveBeenCalled();
  await advance(1);
  expect(read).toHaveBeenCalledTimes(1);
});

test("scrolling past a download and leaving before the counter settles starts no request", async () => {
  const show = await observedFooter(true);
  await advance(900);
  await show(true);
  await advance(30);
  signal("beforeunload");
  await advance(400);
  signal("pagehide");
  await advance(7000);
  expect(read).not.toHaveBeenCalled();
});

test("offscreen activity defers the first read only, with a deadline even during continuous edits", async () => {
  await observedFooter(true);
  for (let i = 0; i < 7; ++i) {
    await advance(800);
    document.dispatchEvent(new Event("input"));
  }
  await advance(399);
  expect(read).not.toHaveBeenCalled();
  await advance(1);
  expect(read).toHaveBeenCalledTimes(1);
  await advance(119_900);
  document.dispatchEvent(new Event("pointerdown"));
  await advance(100);
  expect(read).toHaveBeenCalledTimes(2);
});

test("the short 404 page does not rush a totals read on the way to the directory", async () => {
  const script = document.createElement("script");
  script.src = "/404-start.js";
  document.head.append(script);
  try {
    const show = await observedFooter(true);
    await show(true);
    await advance(1999);
    expect(read).not.toHaveBeenCalled();
    await advance(1);
    expect(read).toHaveBeenCalledTimes(1);
    expect(read.mock.calls[0][1].headers).toEqual({ "X-Toolkit-Visitors": "read" });
  } finally {
    script.remove();
  }
});
