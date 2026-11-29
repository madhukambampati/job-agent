import { useSyncExternalStore } from "react";
import type { RawListing } from "@/data/jobs";

export type RemotePref = "any" | "remote" | "hybrid" | "onsite";
export type Source = "Greenhouse" | "Ashby" | "Lever" | "Workday" | "LinkedIn" | "Indeed" | "Glassdoor";
export type AppStatus = "Saved" | "Preparing" | "Applied" | "Interviewing" | "Offer" | "Rejected" | "Archived";
export type BoardSource = "Greenhouse" | "Lever" | "Ashby" | "Workday";

export const ALL_STATUSES: AppStatus[] = ["Saved", "Preparing", "Applied", "Interviewing", "Offer", "Rejected", "Archived"];

export interface Resume {
  fileName: string;
  pages: number;
  text: string;
}

export interface Preferences {
  role: string;
  location: string;
  country?: string;
  remote: RemotePref;
  minSalary: number;
}

export interface HistoryEvent {
  id: string;
  at: string;
  kind: "status" | "submitted" | "followup" | "note";
  text: string;
}

export interface SubmittedDoc {
  name: string;
  text: string;
}

export interface Submission {
  id: string;
  at: string;
  version: number;
  documents: SubmittedDoc[];
  answers: string;
  channel: "autofill" | "external";
}

export interface Application {
  id: string;
  jobId: string;
  status: AppStatus;
  followUp: string;
  followUpDone: boolean;
  documents: string[];
  notes: string;
  history: HistoryEvent[];
  submissions: Submission[];
  submittedAt: string | null;
  updatedAt: string;
  /** Snapshot of the listing so live roles still render after the feed changes. */
  listing?: RawListing;
}

export interface Draft {
  resume: string;
  cover: string;
  answers: Record<string, string>;
  /** "ai" when the current drafts were written by AI, otherwise built from résumé lines. */
  origin?: "ai" | "lines";
}

export interface BoardRef {
  source: BoardSource;
  slug: string;
}

export interface BoardReport {
  board: string;
  ok: boolean;
  total: number;
  matched: number;
  message: string;
}

export interface State {
  drafts: Record<string, Draft>;
  resume: Resume | null;
  prefs: Preferences;
  query: string;
  selectedJobId: string | null;
  applications: Application[];
  boards: BoardRef[];
  liveListings: RawListing[];
  liveReport: BoardReport[];
  liveFetchedAt: number | null;
  includeSamples: boolean;
}

export const DEFAULT_BOARDS: BoardRef[] = [
  { source: "Greenhouse", slug: "figma" },
  { source: "Greenhouse", slug: "airbnb" },
  { source: "Ashby", slug: "linear" },
  { source: "Ashby", slug: "ramp" },
  { source: "Lever", slug: "palantir" },
];

const defaults: State = {
  drafts: {},
  resume: null,
  prefs: { role: "", location: "", country: "", remote: "any", minSalary: 0 },
  query: "",
  selectedJobId: null,
  applications: [],
  boards: DEFAULT_BOARDS,
  liveListings: [],
  liveReport: [],
  liveFetchedAt: null,
  includeSamples: true,
};

function normalizeApp(a: Partial<Application> & { id: string; jobId: string }): Application {
  const now = new Date().toISOString();
  return {
    id: a.id,
    jobId: a.jobId,
    status: a.status && ALL_STATUSES.includes(a.status) ? a.status : "Saved",
    followUp: a.followUp ?? inDays(7),
    followUpDone: a.followUpDone ?? false,
    documents: Array.isArray(a.documents) ? a.documents : [],
    notes: a.notes ?? "",
    history: Array.isArray(a.history) ? a.history : [],
    submissions: Array.isArray(a.submissions) ? a.submissions : [],
    submittedAt: a.submittedAt ?? null,
    updatedAt: a.updatedAt ?? now,
    listing: a.listing,
  };
}

let state: State = defaults;

// ---- Cloud sync status ---------------------------------------------------
export type SyncStatus =
  | { kind: "guest" }
  | { kind: "loading" }
  | { kind: "saving" }
  | { kind: "saved"; at: number }
  | { kind: "error"; message: string };

let sync: SyncStatus = { kind: "guest" };
let syncKey = "guest";
const listeners = new Set<() => void>();
const saveListeners = new Set<(s: State) => void>();
let hydrating = false;

function emit() {
  listeners.forEach((l) => l());
}

export function setSyncStatus(s: SyncStatus) {
  sync = s;
  syncKey = s.kind === "saved" ? `saved:${s.at}` : s.kind === "error" ? `error:${s.message}` : s.kind;
  emit();
}

export function getSyncStatus() {
  return sync;
}

/** CloudSync registers here to receive every local change. */
export function onLocalChange(fn: (s: State) => void) {
  saveListeners.add(fn);
  return () => {
    saveListeners.delete(fn);
  };
}

export function getState() {
  return state;
}

export function serialize(s: State = state): string {
  return JSON.stringify({ ...s, query: "", liveListings: s.liveListings.slice(0, 200) });
}

export function isEmptyWorkspace(s: State = state) {
  return !s.resume && s.applications.length === 0 && Object.keys(s.drafts).length === 0;
}

/** Replace local state with the copy stored in Shipper Cloud. */
export function hydrate(raw: string | null, keepQuery = false) {
  hydrating = true;
  try {
    if (!raw) {
      state = { ...defaults };
    } else {
      const parsed = JSON.parse(raw) as Partial<State>;
      state = {
        ...defaults,
        ...parsed,
        query: keepQuery && typeof parsed.query === "string" ? parsed.query : "",
        prefs: { ...defaults.prefs, ...(parsed.prefs ?? {}) },
        drafts: parsed.drafts ?? {},
        boards: Array.isArray(parsed.boards) && parsed.boards.length ? parsed.boards : DEFAULT_BOARDS,
        liveListings: Array.isArray(parsed.liveListings) ? parsed.liveListings : [],
        liveReport: Array.isArray(parsed.liveReport) ? parsed.liveReport : [],
        applications: Array.isArray(parsed.applications) ? parsed.applications.map(normalizeApp) : [],
      };
    }
  } catch {
    state = { ...defaults };
  } finally {
    hydrating = false;
  }
  emit();
}

const GUEST_STORAGE_KEY = "job-agent.workspace.v1";

/** Load and save the guest workspace in this browser only. */
export function enableGuestStorage() {
  try {
    hydrate(window.localStorage.getItem(GUEST_STORAGE_KEY), true);
  } catch {
    setSyncStatus({ kind: "error", message: "Browser storage is unavailable. Changes will last until you close or reload this page." });
  }
  return onLocalChange((workspace) => {
    try {
      window.localStorage.setItem(GUEST_STORAGE_KEY, JSON.stringify(workspace));
      if (getSyncStatus().kind === "error") setSyncStatus({ kind: "guest" });
    } catch (error) {
      const message = error instanceof DOMException && error.name === "QuotaExceededError"
        ? "Browser storage is full. Your latest changes could not be saved."
        : "Browser storage is unavailable. Your latest changes could not be saved.";
      setSyncStatus({ kind: "error", message });
    }
  });
}

export function setState(patch: Partial<State> | ((s: State) => Partial<State>)) {
  const next = typeof patch === "function" ? patch(state) : patch;
  if (!Object.keys(next).length) return;
  state = { ...state, ...next };
  emit();
  if (!hydrating) saveListeners.forEach((l) => l(state));
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

export function useStore<T>(selector: (s: State) => T): T {
  return useSyncExternalStore(subscribe, () => selector(state), () => selector(defaults));
}

export function useSaveStatus(): SyncStatus {
  useSyncExternalStore(subscribe, () => syncKey, () => "guest");
  return sync;
}

export function inDays(n: number, from = new Date()) {
  const date = new Date(from);
  date.setDate(date.getDate() + n);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function event(kind: HistoryEvent["kind"], text: string): HistoryEvent {
  return { id: crypto.randomUUID(), at: new Date().toISOString(), kind, text };
}

function liveSnapshot(s: State, jobId: string): RawListing | undefined {
  return s.liveListings.find((l) => l.id === jobId);
}

export function saveApplication(jobId: string, status: AppStatus = "Saved") {
  setState((s) => {
    const existing = s.applications.find((a) => a.jobId === jobId);
    if (existing) return {};
    const app = normalizeApp({ id: crypto.randomUUID(), jobId, status, listing: liveSnapshot(s, jobId), history: [event("status", `Added to tracker as ${status}`)] });
    return { applications: [app, ...s.applications] };
  });
}

export function updateApplication(id: string, patch: Partial<Application>) {
  setState((s) => ({
    applications: s.applications.map((a) => {
      if (a.id !== id) return a;
      const history = [...a.history];
      if (patch.status && patch.status !== a.status) history.unshift(event("status", `Moved from ${a.status} to ${patch.status}`));
      if (patch.followUp && patch.followUp !== a.followUp) history.unshift(event("followup", `Follow-up set for ${patch.followUp}`));
      if (patch.followUpDone === true && !a.followUpDone) history.unshift(event("followup", `Followed up (was due ${a.followUp})`));
      return { ...a, ...patch, history, updatedAt: new Date().toISOString() };
    }),
  }));
}

export function addNote(id: string, text: string) {
  const t = text.trim();
  if (!t) return;
  setState((s) => ({
    applications: s.applications.map((a) => (a.id === id ? { ...a, history: [event("note", t), ...a.history], updatedAt: new Date().toISOString() } : a)),
  }));
}

export function setDraft(jobId: string, patch: Partial<Draft>) {
  setState((s) => {
    const prev = s.drafts[jobId] ?? { resume: "", cover: "", answers: {} };
    return { drafts: { ...s.drafts, [jobId]: { ...prev, ...patch } } };
  });
}

export function markSubmitted(
  jobId: string,
  documents: string[],
  snapshot: { docs: SubmittedDoc[]; answers?: string; channel: Submission["channel"] } = { docs: [], channel: "external" },
) {
  setState((s) => {
    const now = new Date().toISOString();
    const followUp = inDays(7);
    const prev = s.applications.find((a) => a.jobId === jobId);
    const version = (prev?.submissions.length ?? 0) + 1;
    const submission: Submission = { id: crypto.randomUUID(), at: now, version, documents: snapshot.docs, answers: snapshot.answers ?? "", channel: snapshot.channel };
    const submittedEvent = event("submitted", `Submitted v${version} with ${documents.length ? documents.join(", ") : "no documents"}`);
    const applications = prev
      ? s.applications.map((a) =>
          a.jobId === jobId
            ? { ...a, status: "Applied" as AppStatus, documents, followUp, followUpDone: false, submittedAt: now, submissions: [submission, ...a.submissions], history: [submittedEvent, ...a.history], updatedAt: now, listing: a.listing ?? liveSnapshot(s, jobId) }
            : a,
        )
      : [normalizeApp({ id: crypto.randomUUID(), jobId, status: "Applied", followUp, documents, submittedAt: now, submissions: [submission], history: [submittedEvent], listing: liveSnapshot(s, jobId) }), ...s.applications];
    return { applications };
  });
}

export function removeApplication(id: string) {
  setState((s) => ({ applications: s.applications.filter((a) => a.id !== id) }));
}

export function clearGuestData() {
  try {
    window.localStorage.removeItem(GUEST_STORAGE_KEY);
    hydrate(null);
    setSyncStatus({ kind: "guest" });
  } catch {
    setSyncStatus({ kind: "error", message: "Could not clear saved browser data. Check your browser’s storage settings." });
  }
}
