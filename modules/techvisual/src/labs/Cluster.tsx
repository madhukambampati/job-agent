import { useState } from "react";
import { Button } from "@platform/ui";
import { failNode, healNow, newCluster, recoverNode, scale, tick, type Cluster as C } from "../engine";

/** A simulated cluster: a load balancer, nodes and replicas, with node failure and self-healing. */
export default function Cluster() {
  const [c, setC] = useState<C>(() => newCluster(3, 3));
  const [heal, setHeal] = useState(true);
  const ready = c.pods.filter((p) => p.state === "ready").length;
  return (
    <div className="space-y-3">
      <section aria-label="Simulated cluster" className="space-y-3 rounded-2xl border bg-card p-4">
        <p className="text-xs font-medium uppercase tracking-wide text-amber-700 dark:text-amber-400">Simulation: not a real Kubernetes cluster. Nothing is deployed anywhere.</p>
        <div className="rounded-xl border bg-background p-3 text-center text-sm">
          <span className="font-semibold">Load balancer</span> · {ready} ready pod{ready === 1 ? "" : "s"} · served {c.served} · failed {c.dropped}
        </div>
        <ul aria-label="Nodes" className="grid gap-3 sm:grid-cols-3">
          {c.nodes.map((n) => (
            <li key={n.id} className={`space-y-2 rounded-xl border p-3 text-sm ${n.up ? "" : "border-destructive bg-red-50 dark:bg-red-950"}`}>
              <p className="font-semibold">{n.id} <span className={n.up ? "text-emerald-700 dark:text-emerald-400" : "text-destructive"}>{n.up ? "healthy" : "down"}</span></p>
              <ul aria-label={`Pods on ${n.id}`} className="flex flex-wrap gap-2">
                {c.pods.filter((p) => p.node === n.id).map((p) => (
                  <li key={p.id} className={`rounded-full border px-2 py-1 text-xs ${p.state === "ready" ? "border-emerald-600 bg-emerald-50 dark:bg-emerald-950" : "border-amber-600 bg-amber-50 dark:bg-amber-950"}`}>{p.id} · {p.state} · {p.served}</li>
                ))}
              </ul>
              {n.up ? <Button onClick={() => setC(failNode(c, n.id, heal))}>Fail {n.id}</Button> : <Button onClick={() => setC(recoverNode(c, n.id))}>Recover {n.id}</Button>}
            </li>
          ))}
        </ul>
      </section>
      <fieldset className="flex flex-wrap items-center gap-3 rounded-2xl border bg-card p-4 text-sm">
        <legend className="px-1 font-semibold">Experiment</legend>
        <Button variant="primary" onClick={() => setC(tick(c, 6))}>Send 6 requests</Button>
        <label className="flex items-center gap-2">Desired replicas
          <select className="rounded border bg-background px-2 py-1" value={c.desired} onChange={(e) => setC(scale(c, Number(e.target.value), heal))}>
            {Array.from({ length: 7 }, (_, i) => <option key={i} value={i}>{i}</option>)}
          </select>
        </label>
        <label className="flex items-center gap-2"><input type="checkbox" className="accent-[var(--primary)]" checked={heal} onChange={(e) => setHeal(e.target.checked)} />Controller running (self-healing)</label>
        {!heal && <Button onClick={() => setC(healNow(c))}>Run the controller once</Button>}
        <Button variant="ghost" onClick={() => setC(newCluster(3, 3))}>Reset</Button>
      </fieldset>
      <section aria-labelledby="cl-log" className="rounded-2xl border bg-card p-4">
        <h3 id="cl-log" className="font-semibold">Events</h3>
        <ol aria-label="Events" aria-live="polite" className="mt-2 max-h-48 space-y-1 overflow-auto text-sm">{c.log.map((l, i) => <li key={c.log.length - i}>{l}</li>)}</ol>
      </section>
    </div>
  );
}
