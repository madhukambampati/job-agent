import { useLayoutEffect, useRef, useState } from "react";
import { Button, useSettledOperation, Field, inputClass, useToolText } from "@platform/ui";
import { CSS_PAGES, defaultsOf, paletteOf, readable, styleOf } from "./engine/css";

const BACK: Record<string, string> = { "css-glass-generator": "linear-gradient(120deg, #4f46e5, #db2777 50%, #f59e0b)" };

export default function CssGenerator({ id }: { id: string }) {
  const tx = useToolText(), page = CSS_PAGES[id]!;
  const [set, setSet] = useState(() => defaultsOf(page)), [message, setMessage] = useState("");
  const css = page.css(set), code = page.html ? `${page.html(set)}\n\n<style>\n${css}\n</style>` : css;
  const operation = useSettledOperation();
  useLayoutEffect(() => operation.finish(code.trim() ? "success" : null), [code, operation]);
  const box = useRef<HTMLElement>(null);
  const button = id === "css-button-generator", palette = id === "color-palette-generator", grid = id === "css-grid-generator";
  // Set through the style object, so no inline style text reaches the page's security policy.
  useLayoutEffect(() => {
    const el = box.current; if (!el) return;
    const rules = styleOf(button ? css.slice(css.indexOf("{") + 1, css.indexOf("}")) : css);
    for (const [k, v] of Object.entries(rules)) el.style.setProperty(k, v);
    return () => { for (const k of Object.keys(rules)) el.style.removeProperty(k); };
  }, [css, button]);
  const top = (c: { key: string; max: number }) => page.max?.(c.key, set) ?? c.max;
  const change = (key: string, v: string | number | boolean) => {
    if (set[key] !== v) operation.change();
    setMessage(""); setSet(s => ({ ...s, [key]: v }));
  };
  const copy = (text: string) => void navigator.clipboard.writeText(text).then(() => setMessage(tx("Copied")), () => setMessage(tx("Your browser blocked copying. Select the text and copy it yourself.")));
  return <div className="grid items-start gap-5 lg:grid-cols-2">
    <section aria-label={tx("Options")} className="grid gap-3 rounded-2xl border bg-card p-4 sm:grid-cols-2">
      {page.controls.map(c => typeof c.def === "boolean" ? <label key={c.key} className="flex items-center gap-2 text-sm"><input type="checkbox" className="accent-[var(--primary)]" checked={!!set[c.key]} onChange={e => change(c.key, e.target.checked)} />{tx(c.label)}</label>
        : <Field key={c.key} label={"min" in c ? `${tx(c.label)}: ${Math.min(top(c), Number(set[c.key]))}${page.max?.(c.key, set) ? "%" : c.unit ?? ""}` : tx(c.label)}>{p => "min" in c ? <input {...p} type="range" min={c.min} max={top(c)} step={c.step} value={Math.min(top(c), Number(set[c.key]))} onChange={e => change(c.key, Number(e.target.value))} className="w-full accent-[var(--primary)]" />
          : "choices" in c && c.choices ? <select {...p} className={inputClass} value={String(set[c.key])} onChange={e => change(c.key, e.target.value)}>{c.choices.map(([k, l]) => <option key={k} value={k}>{tx(l)}</option>)}</select>
          : <input {...p} type={String(c.def).startsWith("#") ? "color" : "text"} maxLength={60} value={String(set[c.key])} onChange={e => change(c.key, e.target.value)} className={String(c.def).startsWith("#") ? "h-10 w-full cursor-pointer rounded-lg border bg-background p-1" : inputClass} />}</Field>)}
      <div className="sm:col-span-2"><Button onClick={() => { operation.cancel(); setMessage(""); setSet(defaultsOf(page)); }}>{tx("Reset")}</Button></div>
    </section>
    <section aria-label={tx("Result")} className="space-y-4 rounded-2xl border bg-card p-4">
      <h2 className="font-semibold">{tx("Preview")}</h2>
      {palette ? paletteOf(String(set.c)).map(p => <div key={p.name} className="space-y-1"><h3 className="text-sm font-medium">{tx(p.name)}</h3><div className="flex flex-wrap gap-1">{p.colours.map((c, i) => <button key={i} type="button" onClick={() => copy(c)} aria-label={`${tx("Copy")} ${c}`} className="min-h-12 min-w-20 flex-1 rounded-lg border font-mono text-xs" style={{ background: c, color: readable(c) }}>{c}</button>)}</div></div>)
        : <div className="grid min-h-64 place-items-center overflow-hidden rounded-xl border p-8" style={{ background: BACK[id] ?? "#f8fafc" }}>
          {button ? <span ref={box as React.RefObject<HTMLSpanElement>}>{String(set.text)}</span>
            : <div ref={box as React.RefObject<HTMLDivElement>} className={grid ? "w-full" : page.sample ? "p-8 text-4xl font-bold" : `size-40 ${id === "css-gradient-generator" ? "" : "bg-white"}`} style={id === "css-border-radius-generator" ? { background: "#4f46e5" } : id === "css-glass-generator" ? { color: "#fff" } : undefined}>
              {grid ? Array.from({ length: Number(set.cols) * Number(set.rows) }, (_, i) => <span key={i} className="grid min-h-10 place-items-center rounded bg-indigo-700 text-sm text-white">{i + 1}</span>) : page.sample}
            </div>}
        </div>}
      <Field label={tx("Code")}>{p => <textarea {...p} readOnly dir="ltr" rows={Math.min(16, code.split("\n").length + 1)} value={code} className={`${inputClass} font-mono text-xs`} />}</Field>
      <div className="flex items-center gap-3"><Button variant="primary" onClick={() => copy(code)}>{tx("Copy")}</Button><p role="status" className="text-sm text-muted-foreground">{message}</p></div>
    </section>
  </div>;
}
