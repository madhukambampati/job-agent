/**
 * Handing files from one tool to another ("Use in another tool"). The files stay in this tab's
 * memory: nothing is written to storage or sent anywhere, and a hand-off that isn't picked up
 * within a few minutes, or a page reload, drops it. The app registers the possible targets and a
 * navigate function; modules only call sendFiles/takeFiles.
 */

export interface HandoffTarget {
  /** Route of the receiving tool, e.g. "/merge-pdf". */
  route: string;
  name: string;
  /** MIME patterns the tool accepts, e.g. "image/*", "application/pdf", "text/plain". */
  accepts: string[];
  /** Whether the tool takes several files at once. */
  multiple: boolean;
  maxFiles?: number;
  maxBytes?: number;
}

export interface Handoff {
  files: File[];
  /** Name of the tool the files came from, for the receiving page's note. */
  from: string;
  route: string;
  at: number;
}

/** How long a hand-off waits for its tool to open. */
export const HANDOFF_TTL_MS = 5 * 60 * 1000;

let targets: HandoffTarget[] = [];
let navigate: ((route: string) => void) | null = null;
let current: () => string = () => (typeof location === "undefined" ? "" : location.pathname);
let pending: Handoff | null = null;

export function configureHandoff(o: { targets: HandoffTarget[]; navigate: (route: string) => void; current?: () => string }): void {
  targets = o.targets;
  navigate = o.navigate;
  if (o.current) current = o.current;
}

/** Every registered target. */
export const handoffTargets = (): readonly HandoffTarget[] => targets;

/** The route of the page being shown (as the app's router names it). */
export const currentRoute = () => current();

const matches = (type: string, pattern: string) => pattern === type || (pattern.endsWith("/*") && type.startsWith(pattern.slice(0, -1)));

/** Tools that can take every one of these files, other than the current page. */
export function targetsFor(files: { type: string; size?: number }[], currentRoute = ""): HandoffTarget[] {
  if (!files.length) return [];
  const bytes = files.reduce((sum, file) => sum + (file.size ?? Infinity), 0);
  return targets.filter(t =>
    t.route !== currentRoute && (t.multiple || files.length === 1) &&
    (t.maxFiles === undefined || files.length <= t.maxFiles) &&
    (t.maxBytes === undefined || bytes <= t.maxBytes) &&
    files.every(f => t.accepts.some(pattern => matches(f.type || "application/octet-stream", pattern)))
  );
}

/** Keeps the files for `route` and opens it. Returns false if no navigator is configured. */
export function sendFiles(route: string, files: File[], from: string, now = Date.now()): boolean {
  pending = { files, from, route, at: now };
  if (!navigate) return false;
  navigate(route);
  return true;
}

/** Takes (and forgets) files handed to `route`, if any arrived recently. */
export function takeFiles(route: string, now = Date.now()): Handoff | null {
  const h = pending;
  if (!h || h.route !== route) return null;
  pending = null;
  return now - h.at <= HANDOFF_TTL_MS ? h : null;
}

/** Drops any waiting hand-off (used when clearing personal data). */
export function clearHandoff(): void {
  pending = null;
}
