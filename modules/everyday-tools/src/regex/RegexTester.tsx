import { useEffect, useMemo, useRef, useState } from "react";
import { useSettledOperation, Button, Field, inputClass } from "@platform/ui";
import { asLiteral, CHEAT_SHEET, FLAG_HELP, runRegex, segments, type RegexResponse } from "./engine";
import { RegexRunner } from "./runner";

const FLAGS = ["g", "i", "m", "s", "u", "y"] as const;

const EXAMPLES: { name: string; pattern: string; flags: string; text: string }[] = [
  { name: "ISO dates", pattern: "(?<year>\\d{4})-(?<month>\\d{2})-(?<day>\\d{2})", flags: "g", text: "Released 2026-12-05, patched 2027-01-15." },
  { name: "Hex colours", pattern: "#(?:[0-9a-f]{3}){1,2}\\b", flags: "gi", text: "Primary #1E40AF, accent #fc0, border #e5e7eb." },
  { name: "Repeated words", pattern: "\\b(\\w+)\\s+\\1\\b", flags: "gi", text: "This is is a test of the the tester." },
  { name: "Unicode words", pattern: "\\p{L}+", flags: "gu", text: "Hello नमस्ते హలో Привет 你好" },
];

// Compute only this small, fixed example here. An automatic worker fetch on
// page load can be interrupted by immediate navigation in WebKit.
const starter = EXAMPLES[0];
const starterResult = runRegex(starter);

const MARK_COLORS = ["bg-yellow-300/70 dark:bg-yellow-500/50", "bg-sky-300/70 dark:bg-sky-500/50"];

export default function RegexTester() {
  const [pattern, setPattern] = useState(EXAMPLES[0].pattern);
  const [flags, setFlags] = useState(EXAMPLES[0].flags);
  const [text, setText] = useState(EXAMPLES[0].text);
  const [replaceOn, setReplaceOn] = useState(false);
  const [replacement, setReplacement] = useState("$<day>/$<month>/$<year>");
  const [res, setRes] = useState<RegexResponse | null>(starterResult);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const runner = useRef<RegexRunner | null>(null);
  const operation = useSettledOperation();

  useEffect(() => {
    runner.current = new RegexRunner();
    return () => runner.current?.dispose();
  }, []);

  useEffect(() => {
    if (!replaceOn && pattern === starter.pattern && flags === starter.flags && text === starter.text) {
      runner.current?.dispose();
      setRes(starterResult);
      setBusy(false);
      return;
    }
    // All other inputs, including edits and replacements, use the time-limited worker.
    let live = true;
    const t = setTimeout(async () => {
      if (!runner.current) return;
      setBusy(true);
      const r = await runner.current.run({ pattern, flags, text, replacement: replaceOn ? replacement : undefined });
      if (!live || (!r.ok && r.error === "superseded")) return;
      setRes(r);
      setBusy(false);
      const demo = EXAMPLES.some(ex => pattern === ex.pattern && text === ex.text);
      if (!demo && pattern && text) operation.finish(!r.ok ? "failure" : r.truncated ? null : "success");
      else operation.cancel();
    }, 120);
    return () => { live = false; clearTimeout(t); };
  }, [pattern, flags, text, replaceOn, replacement, operation]);

  const segs = useMemo(() => (res?.ok ? segments(text, res.matches) : [{ text }]), [res, text]);
  const toggleFlag = (f: string) => setFlags((cur) => (cur.includes(f) ? cur.replace(f, "") : FLAGS.filter((x) => x === f || cur.includes(x)).join("")));

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_300px]">
      <div className="min-w-0 space-y-4" onChangeCapture={() => operation.change()}>
        <section className="rounded-2xl border bg-card p-4">
          <label htmlFor="rx-pattern" className="mb-1 block text-xs font-medium text-muted-foreground">Regular expression</label>
          <div className="flex items-stretch overflow-hidden rounded-lg border bg-background font-mono focus-within:outline-2 focus-within:outline-primary">
            <span aria-hidden className="grid place-items-center px-2 text-muted-foreground">/</span>
            <input id="rx-pattern" value={pattern} onChange={(e) => setPattern(e.target.value)} spellCheck={false} autoComplete="off"
              aria-invalid={res?.ok === false} aria-describedby="rx-status" className="min-w-0 flex-1 bg-transparent py-2 text-sm outline-none" />
            <span aria-hidden className="grid place-items-center px-2 text-muted-foreground">/{flags}</span>
          </div>
          <fieldset className="mt-3 flex flex-wrap gap-1.5">
            <legend className="sr-only">Flags</legend>
            {FLAGS.map((f) => (
              <label key={f} title={FLAG_HELP[f]} className={`cursor-pointer rounded-full border px-3 py-1 text-xs has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-primary ${flags.includes(f) ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted"}`}>
                <input type="checkbox" className="sr-only" checked={flags.includes(f)} onChange={() => toggleFlag(f)} />
                <span className="font-mono font-semibold">{f}</span> <span>{FLAG_HELP[f].split(":")[0]}</span>
              </label>
            ))}
            <Button className="ms-auto px-2 py-1 text-xs" onClick={async () => {
              try {
                await navigator.clipboard.writeText(asLiteral(pattern, flags));
                setCopied(true);
                setTimeout(() => setCopied(false), 1500);
              } catch { /* clipboard blocked */ }
            }}>{copied ? "Copied" : "Copy as JS literal"}</Button>
          </fieldset>
          <p id="rx-status" role="status" aria-live="polite" className={`mt-3 text-sm ${res?.ok === false ? "font-medium text-destructive" : "text-muted-foreground"}`}>
            {busy && !res ? "Running…" : res?.ok === false ? res.error : res?.ok
              ? `${res.matches.length}${res.truncated ? "+" : ""} match${res.matches.length === 1 ? "" : "es"}${res.truncated ? " (showing the first 5,000)" : ""}${!flags.includes("g") && res.matches.length ? ". Add the g flag to find every match" : ""}`
              : ""}
          </p>
        </section>

        <section className="rounded-2xl border bg-card p-4">
          <Field label="Test text">
            {(p) => <textarea {...p} value={text} onChange={(e) => setText(e.target.value)} rows={6} spellCheck={false} className={`${inputClass} font-mono`} />}
          </Field>
          <h2 className="mt-4 mb-1 text-xs font-medium text-muted-foreground">Highlighted matches</h2>
          <div className="max-h-72 overflow-auto whitespace-pre-wrap break-words rounded-lg border bg-background p-3 font-mono text-sm" aria-label="Test text with matches highlighted">
            {segs.map((s, i) => s.match === undefined
              ? <span key={i}>{s.text}</span>
              : <mark key={i} className={`rounded-sm text-foreground ${MARK_COLORS[s.match % 2]}`} title={`Match ${s.match + 1}`}>{s.text || "​"}</mark>)}
          </div>
        </section>

        <section className="rounded-2xl border bg-card p-4">
          <label className="flex items-center gap-2 text-sm font-medium">
            <input type="checkbox" checked={replaceOn} onChange={(e) => setReplaceOn(e.target.checked)} className="accent-[var(--primary)]" />
            Replace
          </label>
          {replaceOn && (
            <div className="mt-3 space-y-3">
              <Field label="Replacement" hint={<>Use <code>$1</code>, <code>$&lt;name&gt;</code>, <code>$&amp;</code> (whole match), <code>$$</code> (a dollar sign).</>}>
                {(p) => <input {...p} value={replacement} onChange={(e) => setReplacement(e.target.value)} spellCheck={false} className={`${inputClass} font-mono`} />}
              </Field>
              <div>
                <h2 className="mb-1 text-xs font-medium text-muted-foreground">Result</h2>
                <output className="block max-h-60 overflow-auto whitespace-pre-wrap break-words rounded-lg border bg-background p-3 font-mono text-sm">{res?.ok ? res.replaced : ""}</output>
              </div>
            </div>
          )}
        </section>

        {res?.ok && res.matches.length > 0 && (
          <section className="overflow-x-auto rounded-2xl border bg-card p-4">
            <h2 className="mb-2 font-semibold">Match details</h2>
            <table className="w-full text-start text-sm">
              <thead className="text-xs text-muted-foreground">
                <tr><th className="py-1 pe-3 font-medium">#</th><th className="py-1 pe-3 font-medium">Position</th><th className="py-1 pe-3 font-medium">Match</th><th className="py-1 font-medium">Groups</th></tr>
              </thead>
              <tbody className="font-mono">
                {res.matches.slice(0, 200).map((m, i) => (
                  <tr key={i} className="border-t align-top">
                    <td className="py-1.5 pe-3 text-muted-foreground">{i + 1}</td>
                    <td className="py-1.5 pe-3 whitespace-nowrap">{m.index}–{m.end}</td>
                    <td className="py-1.5 pe-3 break-all">{m.text === "" ? <span className="text-muted-foreground">(empty)</span> : m.text}</td>
                    <td className="py-1.5">
                      {m.groups.length === 0 ? <span className="text-muted-foreground">none</span> : (
                        <ul className="space-y-0.5">
                          {m.groups.map((g) => (
                            <li key={g.index}><span className="text-muted-foreground">{g.name ? `${g.index} ${g.name}` : g.index}:</span> {g.value === undefined ? <span className="text-muted-foreground">(no match)</span> : <span className="break-all">"{g.value}"</span>}</li>
                          ))}
                        </ul>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {res.matches.length > 200 && <p className="mt-2 text-xs text-muted-foreground">Showing details for the first 200 matches. All matches are highlighted above.</p>}
          </section>
        )}
      </div>

      <aside className="space-y-4">
        <section className="rounded-2xl border bg-card p-4">
          <h2 className="font-semibold">Examples</h2>
          <ul className="mt-2 space-y-1">
            {EXAMPLES.map((ex) => (
              <li key={ex.name}>
                <button type="button" className="w-full rounded-lg px-2 py-1.5 text-start text-sm hover:bg-muted" onClick={() => { operation.cancel(); setPattern(ex.pattern); setFlags(ex.flags); setText(ex.text); }}>
                  {ex.name}
                </button>
              </li>
            ))}
          </ul>
        </section>
        <section className="rounded-2xl border bg-card p-4 text-sm">
          <h2 className="font-semibold">Quick reference</h2>
          <dl className="mt-2 space-y-1.5">
            {CHEAT_SHEET.map(([k, v]) => (
              <div key={k}><dt className="font-mono text-xs font-semibold">{k}</dt><dd className="text-muted-foreground">{v}</dd></div>
            ))}
          </dl>
        </section>
      </aside>
    </div>
  );
}
