/**
 * TechVisual simulations. Every model here is a simplified teaching model that runs in the browser;
 * none of them talks to a real network, cluster or AI model (D-055).
 */

// ---------- Web request (DNS + HTTP) ----------

export type Actor = "browser" | "resolver" | "root" | "tld" | "auth" | "server";
export const ACTORS: Record<Actor, string> = {
  browser: "Browser", resolver: "DNS resolver", root: "Root server", tld: ".com server", auth: "Authoritative DNS", server: "Web server",
};

export interface Hop {
  from: Actor;
  to: Actor;
  label: string;
  caption: string;
  kind: "dns" | "tcp" | "tls" | "http" | "error" | "wait";
}

export interface RequestOptions {
  /** The resolver already has the answer cached. */
  cached: boolean;
  https: boolean;
  failure: "none" | "nxdomain" | "server-503";
  /** Show the recovery path after a failure. */
  recover: boolean;
}

/** The sequence of messages for one page load of example.com, under the chosen conditions. */
export function requestSteps(o: RequestOptions): Hop[] {
  const s: Hop[] = [];
  s.push({ from: "browser", to: "resolver", label: "Where is example.com?", caption: "The browser has no saved address for example.com, so it asks a DNS resolver (usually run by your internet provider or network).", kind: "dns" });
  if (!o.cached) {
    s.push({ from: "resolver", to: "root", label: "Who handles .com?", caption: "The resolver doesn't know yet. It starts at a root server, which only knows who is responsible for each top-level domain.", kind: "dns" });
    s.push({ from: "root", to: "resolver", label: "Ask the .com servers", caption: "The root server refers the resolver to the .com servers.", kind: "dns" });
    s.push({ from: "resolver", to: "tld", label: "Who handles example.com?", caption: "The .com servers know which name servers are authoritative for example.com.", kind: "dns" });
    s.push({ from: "tld", to: "resolver", label: "Ask example.com's name servers", caption: "Another referral: the resolver is sent to example.com's own name servers.", kind: "dns" });
    s.push({ from: "resolver", to: "auth", label: "Address of example.com?", caption: "The authoritative server holds the real records for the domain.", kind: "dns" });
    if (o.failure === "nxdomain") {
      s.push({ from: "auth", to: "resolver", label: "NXDOMAIN: no such name", caption: "Failure: the name has no record (a typo, an expired domain or a missing DNS entry). The answer 'does not exist' is itself cached for a while.", kind: "error" });
      s.push({ from: "resolver", to: "browser", label: "Name not found", caption: "The browser shows an error such as DNS_PROBE_FINISHED_NXDOMAIN. No connection to any web server was ever attempted.", kind: "error" });
      if (o.recover) {
        s.push({ from: "browser", to: "browser", label: "Fix the name or the record", caption: "Recovery: retrying doesn't help a missing record. The user fixes the typo, or the domain owner adds the record and waits for the negative cache to expire.", kind: "wait" });
        s.push({ from: "browser", to: "resolver", label: "Where is example.com?", caption: "After the fix, the lookup is repeated.", kind: "dns" });
        s.push({ from: "resolver", to: "browser", label: "203.0.113.10", caption: "This time an address comes back (a documentation address).", kind: "dns" });
      } else return s;
    } else {
      s.push({ from: "auth", to: "resolver", label: "203.0.113.10", caption: "The answer comes back with a time-to-live (TTL): how long it may be cached. The address is from a range reserved for documentation.", kind: "dns" });
      s.push({ from: "resolver", to: "browser", label: "203.0.113.10", caption: "The resolver caches the answer for the TTL and passes it to the browser.", kind: "dns" });
    }
  } else {
    if (o.failure === "nxdomain") {
      s.push({ from: "resolver", to: "browser", label: "NXDOMAIN (cached)", caption: "Failure: the resolver remembers that the name doesn't exist and answers at once.", kind: "error" });
      if (!o.recover) return s;
      s.push({ from: "browser", to: "browser", label: "Wait for the cache, fix the name", caption: "Recovery: once the record exists and the cached 'does not exist' answer expires, lookups succeed.", kind: "wait" });
    }
    s.push({ from: "resolver", to: "browser", label: "203.0.113.10 (cached)", caption: "The resolver answers straight from its cache: no trip to the root, .com or authoritative servers.", kind: "dns" });
  }
  s.push({ from: "browser", to: "server", label: "TCP: SYN", caption: "The browser opens a TCP connection to port " + (o.https ? "443" : "80") + ": a three-way handshake (SYN, SYN-ACK, ACK).", kind: "tcp" });
  s.push({ from: "server", to: "browser", label: "SYN-ACK", caption: "The server agrees; after the browser's ACK the connection is open.", kind: "tcp" });
  if (o.https) {
    s.push({ from: "browser", to: "server", label: "TLS: ClientHello", caption: "HTTPS adds a TLS handshake: the two sides agree on encryption keys, and the server proves it owns example.com with a certificate.", kind: "tls" });
    s.push({ from: "server", to: "browser", label: "Certificate + keys", caption: "The browser checks the certificate. From here on, everything is encrypted.", kind: "tls" });
  }
  s.push({ from: "browser", to: "server", label: "GET / HTTP/1.1", caption: "The browser sends the HTTP request: a method (GET), a path (/) and headers such as Host: example.com.", kind: "http" });
  if (o.failure === "server-503") {
    s.push({ from: "server", to: "browser", label: "503 Service Unavailable", caption: "Failure: the server is overloaded or down for maintenance. It may send a Retry-After header saying when to try again.", kind: "error" });
    if (!o.recover) return s;
    s.push({ from: "browser", to: "browser", label: "Wait, then retry", caption: "Recovery: well-behaved clients wait (respecting Retry-After, or backing off: 1 s, 2 s, 4 s…) instead of hammering a struggling server. Operators add capacity or fix the fault.", kind: "wait" });
    s.push({ from: "browser", to: "server", label: "GET / (retry)", caption: "The request is sent again after the wait. GET is safe to retry because it doesn't change anything on the server.", kind: "http" });
  }
  s.push({ from: "server", to: "browser", label: "200 OK + HTML", caption: "Success: status 200 and the page's HTML. The browser then requests the images, styles and scripts the page refers to, often over the same connection.", kind: "http" });
  return s;
}

// ---------- Simulated cluster: load balancing and self-healing ----------

export interface Pod { id: string; node: string; state: "starting" | "ready"; served: number }
export interface Node { id: string; up: boolean }
export interface Cluster {
  nodes: Node[];
  pods: Pod[];
  desired: number;
  /** Round-robin position. */
  cursor: number;
  dropped: number;
  served: number;
  nextId: number;
  log: string[];
}

const MAX_LOG = 40;
const say = (c: Cluster, m: string) => { c.log = [m, ...c.log].slice(0, MAX_LOG); };

export function newCluster(nodes = 3, replicas = 3): Cluster {
  const c: Cluster = { nodes: Array.from({ length: nodes }, (_, i) => ({ id: `node-${i + 1}`, up: true })), pods: [], desired: replicas, cursor: 0, dropped: 0, served: 0, nextId: 1, log: [] };
  reconcile(c);
  for (const p of c.pods) p.state = "ready";
  c.log = ["Simulation started: " + replicas + " replicas on " + nodes + " nodes."];
  return c;
}

const clone = (c: Cluster): Cluster => ({ ...c, nodes: c.nodes.map((n) => ({ ...n })), pods: c.pods.map((p) => ({ ...p })), log: [...c.log] });

/** The controller loop: start replacement pods on the least-loaded healthy nodes, or remove extras. */
export function reconcile(c: Cluster): void {
  const up = c.nodes.filter((n) => n.up);
  while (c.pods.length > c.desired) { const p = c.pods.pop()!; say(c, `Scaled down: removed ${p.id}.`); }
  if (!up.length) { if (c.pods.length < c.desired) say(c, "No healthy node: replacement pods can't be scheduled."); return; }
  while (c.pods.length < c.desired) {
    const load = (n: Node) => c.pods.filter((p) => p.node === n.id).length;
    const target = [...up].sort((a, b) => load(a) - load(b) || a.id.localeCompare(b.id))[0];
    const pod: Pod = { id: `web-${c.nextId++}`, node: target.id, state: "starting", served: 0 };
    c.pods.push(pod);
    say(c, `Controller: ${c.pods.length - 1} of ${c.desired} running, so it started ${pod.id} on ${target.id}.`);
  }
}

/** One time step: starting pods become ready, then `requests` are balanced round-robin over ready pods. */
export function tick(prev: Cluster, requests: number): Cluster {
  const c = clone(prev);
  for (const p of c.pods) if (p.state === "starting") { p.state = "ready"; say(c, `${p.id} passed its readiness check and now receives traffic.`); }
  const ready = c.pods.filter((p) => p.state === "ready");
  for (let i = 0; i < requests; i++) {
    if (!ready.length) { c.dropped++; continue; }
    const p = ready[c.cursor % ready.length];
    c.cursor = (c.cursor + 1) % Math.max(1, ready.length);
    p.served++;
    c.served++;
  }
  if (!ready.length && requests > 0) say(c, `${requests} requests failed: no ready pod behind the load balancer.`);
  return c;
}

/** A node fails: its pods are gone. With `heal`, the controller reacts in the same step. */
export function failNode(prev: Cluster, nodeId: string, heal: boolean): Cluster {
  const c = clone(prev);
  const n = c.nodes.find((x) => x.id === nodeId);
  if (!n || !n.up) return prev;
  n.up = false;
  const lost = c.pods.filter((p) => p.node === nodeId);
  c.pods = c.pods.filter((p) => p.node !== nodeId);
  say(c, `${nodeId} failed. Lost ${lost.length ? lost.map((p) => p.id).join(", ") : "no pods"}.`);
  if (heal) reconcile(c);
  return c;
}

export function recoverNode(prev: Cluster, nodeId: string): Cluster {
  const c = clone(prev);
  const n = c.nodes.find((x) => x.id === nodeId);
  if (!n || n.up) return prev;
  n.up = true;
  say(c, `${nodeId} is healthy again. Existing pods stay where they are; new pods may be scheduled here.`);
  return c;
}

export function scale(prev: Cluster, replicas: number, heal = true): Cluster {
  const c = clone(prev);
  c.desired = Math.max(0, Math.min(12, Math.round(replicas)));
  say(c, `Desired replicas set to ${c.desired}.`);
  if (heal) reconcile(c);
  return c;
}

export function healNow(prev: Cluster): Cluster {
  const c = clone(prev);
  reconcile(c);
  return c;
}

// ---------- Toy BPE tokenizer ----------

export const TOY_CORPUS = "the cat sat on the mat. the dog sat on the log. a cat and a dog are friends. the friendly cat likes the warm mat. tokens are pieces of words. models read tokens, not letters. reading and writing are skills. the reader reads the token list.";

export interface Bpe { merges: [string, string][] }

const wordsOf = (text: string) => text.toLowerCase().match(/[a-z]+|[0-9]+|[^\sa-z0-9]/g) ?? [];

/**
 * Learns `count` merges from a corpus: repeatedly join the most frequent adjacent pair of symbols
 * inside words (ties broken alphabetically, so the result is deterministic).
 */
export function trainBpe(corpus: string, count: number): Bpe {
  const freq = new Map<string, number>();
  for (const w of wordsOf(corpus)) freq.set(w, (freq.get(w) ?? 0) + 1);
  let words = [...freq].map(([w, f]) => ({ syms: [...w.slice(0, -1)].concat(w.slice(-1) + "</w>"), f }));
  const merges: [string, string][] = [];
  for (let m = 0; m < count; m++) {
    const pairs = new Map<string, number>();
    for (const { syms, f } of words) for (let i = 0; i < syms.length - 1; i++) { const k = syms[i] + "\u0000" + syms[i + 1]; pairs.set(k, (pairs.get(k) ?? 0) + f); }
    let best: string | null = null, bestF = 1;
    for (const [k, f] of pairs) if (f > bestF || (f === bestF && best !== null && k < best)) { best = k; bestF = f; }
    if (best === null) break;
    const [a, b] = best.split("\u0000") as [string, string];
    merges.push([a, b]);
    words = words.map(({ syms, f }) => ({ syms: applyMerge(syms, a, b), f }));
  }
  return { merges };
}

function applyMerge(syms: string[], a: string, b: string): string[] {
  const out: string[] = [];
  for (let i = 0; i < syms.length; i++) {
    if (i < syms.length - 1 && syms[i] === a && syms[i + 1] === b) { out.push(a + b); i++; } else out.push(syms[i]);
  }
  return out;
}

export interface Token { text: string; id: number; word: number }

/** Splits text into tokens using the learned merges, in the order they were learned. Ids are stable per token text. */
export function tokenize(bpe: Bpe, text: string): Token[] {
  const vocab = new Map<string, number>();
  const idOf = (t: string) => { if (!vocab.has(t)) vocab.set(t, vocab.size); return vocab.get(t)!; };
  // Seed ids with single characters a–z then merges, so ids don't depend on the input order.
  for (const ch of "abcdefghijklmnopqrstuvwxyz") { idOf(ch); idOf(ch + "</w>"); }
  for (const [a, b] of bpe.merges) idOf(a + b);
  const out: Token[] = [];
  wordsOf(text).slice(0, 400).forEach((w, wi) => {
    let syms = [...w.slice(0, -1)].concat(w.slice(-1) + "</w>");
    for (const [a, b] of bpe.merges) syms = applyMerge(syms, a, b);
    for (const s of syms) out.push({ text: s.replace("</w>", ""), id: idOf(s), word: wi });
  });
  return out;
}
