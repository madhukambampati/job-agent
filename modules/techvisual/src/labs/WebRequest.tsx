import { useMemo, useState } from "react";
import { ACTORS, requestSteps, type Actor, type RequestOptions } from "../engine";
import { Player } from "../Player";

const POS: Record<Actor, [number, number]> = { browser: [70, 150], resolver: [250, 150], root: [430, 40], tld: [430, 150], auth: [430, 260], server: [610, 150] };
const COLOR = { dns: "#2563eb", tcp: "#7c3aed", tls: "#0f766e", http: "#15803d", error: "#dc2626", wait: "#b45309" } as const;

/** DNS lookup and HTTP request, step by step, with switches for caching, HTTPS and two failures. */
export default function WebRequest() {
  const [o, setO] = useState<RequestOptions>({ cached: false, https: true, failure: "none", recover: false });
  const steps = useMemo(() => requestSteps(o), [o]);
  const key = JSON.stringify(o);
  return (
    <div className="space-y-3">
      <fieldset className="flex min-w-0 flex-wrap gap-4 rounded-2xl border bg-card p-4 text-sm">
        <legend className="px-1 font-semibold">Experiment</legend>
        <label className="flex items-center gap-2"><input type="checkbox" className="accent-[var(--primary)]" checked={o.cached} onChange={(e) => setO({ ...o, cached: e.target.checked })} />Resolver already has the answer cached</label>
        <label className="flex items-center gap-2"><input type="checkbox" className="accent-[var(--primary)]" checked={o.https} onChange={(e) => setO({ ...o, https: e.target.checked })} />Use HTTPS</label>
        <label className="flex min-w-0 max-w-full flex-wrap items-center gap-2">Failure
          <select className="min-w-0 max-w-full rounded border bg-background px-2 py-1" value={o.failure} onChange={(e) => setO({ ...o, failure: e.target.value as RequestOptions["failure"] })}>
            <option value="none">None</option><option value="nxdomain">The name doesn't exist (NXDOMAIN)</option><option value="server-503">Server overloaded (503)</option>
          </select>
        </label>
        <label className="flex items-center gap-2"><input type="checkbox" className="accent-[var(--primary)]" checked={o.recover} disabled={o.failure === "none"} onChange={(e) => setO({ ...o, recover: e.target.checked })} />Show recovery</label>
      </fieldset>
      <Player key={key} label="Web request visualisation" steps={steps} render={(i) => {
        const h = steps[i];
        const seen = new Set(steps.slice(0, i + 1).flatMap((s) => [s.from, s.to]));
        const [x1, y1] = POS[h.from], [x2, y2] = POS[h.to];
        return (
          <svg viewBox="0 0 680 310" role="img" aria-label={`${ACTORS[h.from]} to ${ACTORS[h.to]}: ${h.label}`} className="w-full">
            <rect width="680" height="310" fill="#f8fafc" />
            <defs><marker id="wr-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill={COLOR[h.kind]} /></marker></defs>
            {(Object.keys(POS) as Actor[]).map((a) => (
              <g key={a} opacity={seen.has(a) ? 1 : 0.35}>
                <rect x={POS[a][0] - 60} y={POS[a][1] - 20} width="120" height="40" rx="10" fill={a === h.from || a === h.to ? "#eff6ff" : "#ffffff"} stroke={a === h.from || a === h.to ? COLOR[h.kind] : "#94a3b8"} strokeWidth="2" />
                <text x={POS[a][0]} y={POS[a][1] + 5} textAnchor="middle" fontSize="13" fill="#0f172a">{ACTORS[a]}</text>
              </g>
            ))}
            {h.from !== h.to ? (
              <>
                <line x1={x1 + (x2 > x1 ? 60 : x2 < x1 ? -60 : 0)} y1={y1 + (y2 > y1 ? 20 : y2 < y1 ? -20 : 0)} x2={x2 + (x2 > x1 ? -60 : x2 < x1 ? 60 : 0)} y2={y2 + (y2 > y1 ? -20 : y2 < y1 ? 20 : 0)} stroke={COLOR[h.kind]} strokeWidth="3" markerEnd="url(#wr-arrow)" className="tv-dash" />
                <text x={(x1 + x2) / 2} y={(y1 + y2) / 2 - 28} textAnchor="middle" fontSize="13" fontWeight="600" fill={COLOR[h.kind]}>{h.label}</text>
              </>
            ) : <text x={x1} y={y1 - 32} textAnchor="middle" fontSize="13" fontWeight="600" fill={COLOR[h.kind]}>{h.label}</text>}
          </svg>
        );
      }} />
    </div>
  );
}
