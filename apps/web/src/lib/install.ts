import { useSyncExternalStore } from "react";

/**
 * "Install as an app" (Phase 17). Chromium browsers fire beforeinstallprompt when the site can be
 * installed; the event is kept so a button in Settings can show the browser's own prompt. Other
 * browsers install from their menu (Safari: Share, Add to Home Screen), so only a hint is shown.
 */
type PromptEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };
export type InstallState = "available" | "installed" | "menu";

let deferred: PromptEvent | null = null;
let installed = false;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());

/** Call once at start-up, before the browser fires the event. */
export function listenForInstall() {
  if (typeof window === "undefined") return;
  installed = window.matchMedia?.("(display-mode: standalone)").matches ?? false;
  const startup = window as Window & { takeInstallPrompt?: () => PromptEvent | null };
  deferred = startup.takeInstallPrompt?.() ?? deferred;
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferred = e as PromptEvent;
    notify();
  });
  window.addEventListener("appinstalled", () => {
    installed = true;
    deferred = null;
    notify();
  });
}

const state = (): InstallState => (installed ? "installed" : deferred ? "available" : "menu");

export function useInstallState(): InstallState {
  return useSyncExternalStore((l) => (listeners.add(l), () => listeners.delete(l)), state, () => "menu");
}

/** Shows the browser's install prompt. The event can be used once. */
export async function installApp() {
  const e = deferred;
  if (!e) return;
  deferred = null;
  await e.prompt();
  const { outcome } = await e.userChoice;
  if (outcome === "accepted") installed = true;
  notify();
}
