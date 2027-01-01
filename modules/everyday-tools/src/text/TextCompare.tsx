import { beginToolOperation } from "@platform/core";
import { useState } from "react";
import { Button, inputClass } from "@platform/ui";
import { diffLines, type DiffOp } from "./engine";

/** Line-by-line comparison of two texts. */
export default function TextCompare() {
  const [a, setA] = useState("");
  const [b, setB] = useState("");
  const [opts, setOpts] = useState({ ignoreCase: false, ignoreSpace: false });
  const [res, setRes] = useState<DiffOp[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const run = () => {
    const operation = beginToolOperation();
    setError(null);
    try {
      const result = diffLines(a, b, opts);
      setRes(result);
      if ((a || b) && result.length) operation.success();
    } catch (e) {
      setRes(null);
      setError(e instanceof Error ? e.message : "Couldn't compare.");
      operation.failure();
    }
  };
  const added = res?.filter((x) => x.op === "add").length ?? 0, removed = res?.filter((x) => x.op === "del").length ?? 0;
  return (
    <div className="space-y-4">
      <div className="grid gap-3 md:grid-cols-2">
        <label className="text-sm font-medium">Original<textarea rows={10} className={`${inputClass} mt-1 font-mono`} value={a} maxLength={1_000_000} onChange={(e) => setA(e.target.value)} /></label>
        <label className="text-sm font-medium">Changed<textarea rows={10} className={`${inputClass} mt-1 font-mono`} value={b} maxLength={1_000_000} onChange={(e) => setB(e.target.value)} /></label>
      </div>
      <div className="flex flex-wrap items-center gap-4 text-sm">
        <label className="flex items-center gap-2"><input type="checkbox" className="accent-[var(--primary)]" checked={opts.ignoreCase} onChange={(e) => setOpts({ ...opts, ignoreCase: e.target.checked })} />Ignore upper/lower case</label>
        <label className="flex items-center gap-2"><input type="checkbox" className="accent-[var(--primary)]" checked={opts.ignoreSpace} onChange={(e) => setOpts({ ...opts, ignoreSpace: e.target.checked })} />Ignore spacing</label>
        <Button variant="primary" onClick={run}>Compare</Button>
      </div>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {res && (
        <section aria-labelledby="diff" className="space-y-2 rounded-2xl border bg-card p-4">
          <h2 id="diff" className="font-semibold">{added || removed ? `${added} line${added === 1 ? "" : "s"} added, ${removed} removed` : "No differences"}</h2>
          <ol aria-label="Differences" className="overflow-x-auto font-mono text-sm" tabIndex={0}>
            {res.map((x, i) => (
              <li key={i} className={`whitespace-pre px-2 ${x.op === "add" ? "bg-emerald-500/15" : x.op === "del" ? "bg-red-500/15" : ""}`}>
                <span aria-hidden="true" className="me-2 select-none text-muted-foreground">{x.op === "add" ? "+" : x.op === "del" ? "−" : " "}</span>
                <span className="sr-only">{x.op === "add" ? "Added: " : x.op === "del" ? "Removed: " : ""}</span>{x.text || " "}
              </li>
            ))}
          </ol>
        </section>
      )}
    </div>
  );
}
