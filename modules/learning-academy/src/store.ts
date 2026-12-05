/**
 * Learning progress shared by every Academy page. Kept in memory by default (survives moving between
 * pages, not a reload); saved in localStorage only after the learner opts in. Turning saving off
 * deletes the stored copy (D-017 pattern, D-057).
 */
import { useSyncExternalStore } from "react";
import { EMPTY, normalise, type Progress } from "./engine";

const KEY = "learn.progress";
const FLAG = "learn.remember";

const read = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const write = (k: string, v: string | null) => { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { /* storage unavailable */ } };

let remember = read(FLAG) === "1";
let state: Progress = remember ? (() => { try { return normalise(JSON.parse(read(KEY) ?? "null")); } catch { return EMPTY; } })() : EMPTY;
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());
const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };

export function setProgress(f: (p: Progress) => Progress) {
  state = f(state);
  if (remember) write(KEY, JSON.stringify(state));
  emit();
}

export function setRemember(on: boolean) {
  remember = on;
  write(FLAG, on ? "1" : null);
  write(KEY, on ? JSON.stringify(state) : null);
  emit();
}

export function resetProgress() {
  state = EMPTY;
  if (remember) write(KEY, JSON.stringify(state));
  emit();
}

export const useProgress = () => useSyncExternalStore(subscribe, () => state, () => state);
export const useRemember = () => useSyncExternalStore(subscribe, () => remember, () => remember);

export function todayYmd(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
