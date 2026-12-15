/**
 * Learning progress shared by every Academy page. Kept in memory by default (survives moving between
 * pages, not a reload); saved in localStorage only after the learner opts in. Turning saving off
 * deletes the stored copy (D-017 pattern, D-057).
 */
import { useSyncExternalStore } from "react";
import { createRememberedStore } from "@platform/ui";
import { EMPTY, normalise, type Progress } from "./engine";

const store = createRememberedStore({
  flag: "learn.remember", enabledValue: "1", keys: { progress: "learn.progress" },
  initial: { progress: EMPTY }, normalize: data => ({ progress: normalise(data.progress) }),
});

export function setProgress(f: (p: Progress) => Progress) {
  store.edit(data => ({ progress: f(data.progress) }));
}

export const setRemember = store.setRemember;
export const resetProgress = () => setProgress(() => EMPTY);
const useSnapshot = () => useSyncExternalStore(store.subscribe, store.get, store.get);
export const useProgress = () => useSnapshot().data.progress;
export const useRemember = () => useSnapshot().remember;
export const useSavingWarning = () => useSnapshot().warning;

export function todayYmd(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
