// Absence of an objection is never consent to optional product analytics.
export const analyticsOptOutKey = "privacy.analyticsOptOut";
export const usageConsentKey = "privacy.toolCounts";
// A new collection purpose must require a fresh choice.
const consentVersion = "v1";
export const usageDeclined = "off";
let consentRemovalFailed = false;
const changed = "toolkit:analytics-choice";
let unsavedOptOut = false;

export function browserOptOut() {
  try {
    const browser = navigator as Navigator & { globalPrivacyControl?: boolean; msDoNotTrack?: string };
    return browser.globalPrivacyControl === true ||
      [browser.doNotTrack, browser.msDoNotTrack, (window as Window & { doNotTrack?: string }).doNotTrack]
        .some(value => value === "1" || value === "yes");
  } catch { return true; }
}

export function analyticsChoice() {
  try {
    if (localStorage.getItem(analyticsOptOutKey) !== null) return "out";
    return unsavedOptOut ? "temporary" : "default";
  } catch { return "blocked"; }
}

export function analyticsOptedOut(): boolean {
  return browserOptOut() || analyticsChoice() !== "default";
}

function revokeUsage() {
  try {
    // A browser signal or a broader opt-out must not erase a remembered refusal.
    if (localStorage.getItem(usageConsentKey) !== usageDeclined) localStorage.removeItem(usageConsentKey);
    consentRemovalFailed = localStorage.getItem(usageConsentKey) === consentVersion;
  } catch { consentRemovalFailed = true; }
  return !consentRemovalFailed;
}

export function needsUsageChoice(): boolean {
  if (analyticsOptedOut() || consentRemovalFailed) return false;
  try { return localStorage.getItem(usageConsentKey) === null; }
  catch { return false; }
}

export function usageConsented(): boolean {
  if (analyticsOptedOut() || consentRemovalFailed) return false;
  try { return localStorage.getItem(usageConsentKey) === consentVersion; }
  catch { return false; }
}

/** Return whether the requested choice could be saved in this browser. */
export function setUsageConsent(value: boolean) {
  let saved = false;
  if (analyticsOptedOut()) {
    saved = revokeUsage() && !value;
  } else if (!value) {
    // Withdraw first, even if storage is too full to remember "No thanks".
    if (revokeUsage()) {
      try {
        localStorage.setItem(usageConsentKey, usageDeclined);
        saved = localStorage.getItem(usageConsentKey) === usageDeclined;
      } catch { /* Sharing stays off. The caller explains the failed save. */ }
    }
  } else {
    try {
      localStorage.setItem(usageConsentKey, consentVersion);
      consentRemovalFailed = false;
      saved = usageConsented();
    } catch { /* Some browsers block storage or report it as full. */ }
    if (!saved) revokeUsage();
  }
  window.dispatchEvent(new Event(changed));
  return saved;
}

export function setAnalyticsOptOut(out: boolean) {
  // Removing a broad objection must never restore an earlier tool opt-in.
  revokeUsage();
  try {
    if (out) localStorage.setItem(analyticsOptOutKey, "1");
    else localStorage.removeItem(analyticsOptOutKey);
    // Some private browsing modes silently ignore writes.
    unsavedOptOut = out && localStorage.getItem(analyticsOptOutKey) === null;
  } catch { unsavedOptOut = true; }
  window.dispatchEvent(new Event(changed));
}

export function watchAnalyticsChoice(notify: () => void) {
  function sync() {
    if (analyticsOptedOut()) revokeUsage();
    notify();
  }
  const onStorage = (event: StorageEvent) => {
    if (event.key === analyticsOptOutKey || event.key === usageConsentKey || event.key === null) sync();
  };
  if (analyticsOptedOut()) revokeUsage();
  window.addEventListener("storage", onStorage);
  window.addEventListener(changed, sync);
  window.addEventListener("pageshow", sync);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(changed, sync);
    window.removeEventListener("pageshow", sync);
  };
}
