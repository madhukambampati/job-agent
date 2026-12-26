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
