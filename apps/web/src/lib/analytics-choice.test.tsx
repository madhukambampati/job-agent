// @vitest-environment jsdom
// @vitest-environment-options {"url":"https://toolkit-ondevice.pages.dev/"}
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, test, vi } from "vitest";
import { VisitorFooter } from "@/components/shell/VisitorFooter";
import { analyticsChoice, analyticsOptedOut, analyticsOptOutKey, needsUsageChoice, setAnalyticsOptOut, setUsageConsent, usageConsented, usageConsentKey, watchAnalyticsChoice } from "./analytics-choice";
import { groupStoredData } from "./my-data";
import { applyBackup, buildBackup, reviewBackup } from "./site-data";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
  setAnalyticsOptOut(false);
  localStorage.clear();
});

test("a versioned choice is required for tool counts, independently of visitor counting", () => {
  expect(usageConsented()).toBe(false);
  localStorage.setItem(usageConsentKey, "true");
  expect(usageConsented()).toBe(false);
  expect(setUsageConsent(true)).toBe(true);
  expect(usageConsented()).toBe(true);
  expect(localStorage.getItem(usageConsentKey)).toBe("v1");
  expect(groupStoredData([], [[usageConsentKey, "v1"]])[0]).toMatchObject({ id: "analytics", route: "/settings" });
  expect(document.cookie).toBe("");
  expect(setUsageConsent(false)).toBe(true);
  expect(usageConsented()).toBe(false);
  expect(analyticsOptedOut()).toBe(false);
});

test("an unanswered prompt grants nothing and a refusal survives broader objections", () => {
  expect(needsUsageChoice()).toBe(true);
  expect(usageConsented()).toBe(false);
  expect(setUsageConsent(false)).toBe(true);
  expect(needsUsageChoice()).toBe(false);
  expect(analyticsOptedOut()).toBe(false);
  setAnalyticsOptOut(true);
  setAnalyticsOptOut(false);
  expect(needsUsageChoice()).toBe(false);
  expect(usageConsented()).toBe(false);
  expect(setUsageConsent(true)).toBe(true);
  expect(usageConsented()).toBe(true);
  expect(needsUsageChoice()).toBe(false);
  setUsageConsent(false);
  expect(needsUsageChoice()).toBe(false);
  localStorage.clear();
  expect(needsUsageChoice()).toBe(true);
});

test("a refusal is local to this browser across backup restore", async () => {
  setUsageConsent(false);
  const data = await reviewBackup(await buildBackup());
  expect(data.localStorage).not.toHaveProperty([usageConsentKey]);
  data.localStorage[usageConsentKey] = "v1";
  await applyBackup(data);
  expect(needsUsageChoice()).toBe(false);
  expect(usageConsented()).toBe(false);
});

test("a full store cannot keep a prior opt-in alive on withdrawal", () => {
  expect(setUsageConsent(true)).toBe(true);
  vi.spyOn(Storage.prototype, "setItem").mockImplementationOnce(() => { throw new DOMException("Full"); });
  expect(setUsageConsent(false)).toBe(false);
  expect(usageConsented()).toBe(false);
  expect(localStorage.getItem(usageConsentKey)).toBeNull();
});

test("removing an opt-out never renews a previous opt-in", () => {
  setUsageConsent(true);
  setAnalyticsOptOut(true);
  expect(usageConsented()).toBe(false);
  expect(localStorage.getItem(usageConsentKey)).toBeNull();
  expect(setUsageConsent(true)).toBe(false);
  setAnalyticsOptOut(false);
  expect(usageConsented()).toBe(false);
});

test("browser privacy signals revoke a stored permission on page restoration", () => {
  const stop = watchAnalyticsChoice(vi.fn());
  try {
    for (const browser of [{ doNotTrack: "1" }, { globalPrivacyControl: true }]) {
      expect(setUsageConsent(true)).toBe(true);
      vi.stubGlobal("navigator", browser);
      window.dispatchEvent(new Event("pageshow"));
      expect(usageConsented()).toBe(false);
      expect(localStorage.getItem(usageConsentKey)).toBeNull();
      expect(setUsageConsent(true)).toBe(false);
      vi.unstubAllGlobals();
      expect(usageConsented()).toBe(false);
    }
  } finally { stop(); }
});

test("rejected writes cannot authorize counting and a failed removal blocks reporting", () => {
  vi.spyOn(Storage.prototype, "setItem").mockImplementationOnce(() => { throw new DOMException("Full"); })
    .mockImplementationOnce(() => {});
  expect(setUsageConsent(true)).toBe(false);
  expect(setUsageConsent(true)).toBe(false);
  expect(usageConsented()).toBe(false);
  expect(setUsageConsent(true)).toBe(true);
  vi.spyOn(Storage.prototype, "removeItem").mockImplementationOnce(() => { throw new DOMException("Blocked"); });
  expect(setUsageConsent(false)).toBe(false);
  expect(usageConsented()).toBe(false);
});

test("restoring a backup never transfers or restores consent", async () => {
  setUsageConsent(true);
  const data = await reviewBackup(await buildBackup());
  expect(data.localStorage).not.toHaveProperty([usageConsentKey]);
  data.localStorage[usageConsentKey] = "v1";
  await applyBackup(data);
  expect(usageConsented()).toBe(false);
  expect(localStorage.getItem(usageConsentKey)).toBeNull();
});

test("refusal is stored and visible in My data", () => {
  expect(analyticsOptedOut()).toBe(false);
  setAnalyticsOptOut(true);
  expect(analyticsOptedOut()).toBe(true);
  expect(localStorage.getItem(analyticsOptOutKey)).toBe("1");
  expect(groupStoredData([], [[analyticsOptOutKey, "1"]])[0]).toMatchObject({ id: "analytics", route: "/settings" });
  setAnalyticsOptOut(false);
  expect(localStorage.getItem(analyticsOptOutKey)).toBeNull();
  expect(document.cookie).toBe("");
});

test("GPC and DNT still take priority after the user clears an opt-out", () => {
  for (const browser of [{ doNotTrack: "1" }, { globalPrivacyControl: true }, { msDoNotTrack: "1" }]) {
    vi.stubGlobal("navigator", browser);
    setAnalyticsOptOut(false);
    expect(analyticsOptedOut()).toBe(true);
  }
});

test("storage failures preserve an objection in memory", () => {
  vi.spyOn(Storage.prototype, "getItem").mockImplementationOnce(() => { throw new DOMException("Blocked"); });
  expect(analyticsOptedOut()).toBe(true);
  vi.spyOn(Storage.prototype, "setItem")
    .mockImplementationOnce(() => {})
    .mockImplementationOnce(() => { throw new DOMException("Full"); });
  setAnalyticsOptOut(true);
  expect(analyticsChoice()).toBe("temporary");
  setAnalyticsOptOut(false);
  setAnalyticsOptOut(true);
  expect(analyticsChoice()).toBe("temporary");
  expect(analyticsOptedOut()).toBe(true);
});

test("watchers react to this tab, other tabs and clearing storage", () => {
  const notify = vi.fn();
  const stop = watchAnalyticsChoice(notify);
  setAnalyticsOptOut(true);
  expect(notify).toHaveBeenCalledTimes(1);
  window.dispatchEvent(new StorageEvent("storage", { key: analyticsOptOutKey }));
  window.dispatchEvent(new StorageEvent("storage", { key: null }));
  window.dispatchEvent(new StorageEvent("storage", { key: usageConsentKey }));
  expect(notify).toHaveBeenCalledTimes(4);
  stop();
  window.dispatchEvent(new StorageEvent("storage", { key: analyticsOptOutKey }));
  expect(notify).toHaveBeenCalledTimes(4);
});

test("an old or modified backup cannot remove a local objection or transfer a choice to another browser", async () => {
  setAnalyticsOptOut(true);
  const data = await reviewBackup(await buildBackup());
  expect(data.localStorage).not.toHaveProperty([analyticsOptOutKey]);
  await applyBackup(data);
  expect(analyticsOptedOut()).toBe(true);
  data.localStorage[analyticsOptOutKey] = "0";
  await applyBackup(data);
  expect(localStorage.getItem(analyticsOptOutKey)).toBe("1");
  setAnalyticsOptOut(false);
  data.localStorage[analyticsOptOutKey] = "1";
  await applyBackup(data);
  expect(localStorage.getItem(analyticsOptOutKey)).toBeNull();
});

test("the footer aborts a pending visit on revocation and then only requests totals", async () => {
  vi.useFakeTimers();
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("navigator", { onLine: true, language: "en-US" });
  const request = vi.fn((_url: string, options: RequestInit) => new Promise<Response>((_, reject) => {
    options.signal!.addEventListener("abort", () => reject(new Error("aborted")));
  }));
  vi.stubGlobal("fetch", request);
  const root = createRoot(document.createElement("div"));
  try {
    await act(async () => root.render(<VisitorFooter />));
    await act(async () => { await vi.advanceTimersByTimeAsync(1); });
    const first = request.mock.calls[0][1];
    expect(first.headers).toEqual({ "X-Toolkit-Visitors": "visit" });
    await act(async () => {
      localStorage.setItem(analyticsOptOutKey, "1");
      window.dispatchEvent(new StorageEvent("storage", { key: analyticsOptOutKey }));
    });
    expect(first.signal!.aborted).toBe(true);
    await act(async () => { await vi.advanceTimersByTimeAsync(120_000); });
    expect(request.mock.calls[1][1].headers).toEqual({ "X-Toolkit-Visitors": "read" });
    expect(request.mock.calls[1][1].body).toBeUndefined();
  } finally { act(() => root.unmount()); }
});
