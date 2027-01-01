import { beginToolOperation } from "@platform/core";
import { useEffect, useRef, useState } from "react";
import { Button, Field, inputClass, useToolText } from "@platform/ui";
import { PASSAGES, score } from "./engine";

export default function TypingTest() {
  const tx = useToolText();
  const [lang, setLang] = useState("en"), [at, setAt] = useState(0), [typed, setTyped] = useState("");
  const attempt = useRef<ReturnType<typeof beginToolOperation> | null>(null);
  const [began, setBegan] = useState(0), [now, setNow] = useState(0);
  const target = PASSAGES[lang]![at % PASSAGES[lang]!.length]!, s = score(target, typed, began ? now - began : 0), running = began > 0 && !s.done;
  useEffect(() => { if (!running) return; const t = setInterval(() => setNow(performance.now()), 250); return () => clearInterval(t); }, [running]);
  useEffect(() => {
    if (s.done && Number.isFinite(s.wpm) && Number.isFinite(s.accuracy)) {
      attempt.current?.success();
      attempt.current = null;
    }
  }, [s.done, s.wpm, s.accuracy]);
  const restart = (next = at) => { attempt.current = null; setAt(next); setTyped(""); setBegan(0); setNow(0); };
  return <div className="space-y-4 rounded-2xl border bg-card p-4">
    <Field label={tx("Language of the text")} className="max-w-xs">{p => <select {...p} className={inputClass} value={lang} onChange={e => { setLang(e.target.value); restart(0); }}><option value="en">English</option><option value="te">తెలుగు</option><option value="hi">हिन्दी</option></select>}</Field>
    <p lang={lang} dir="ltr" className="rounded-xl bg-muted p-4 text-lg leading-9">{s.letters.map((c, i) => <span key={i} className={i < s.marks.length ? s.marks[i] ? "text-emerald-800 dark:text-emerald-300" : "rounded bg-red-200 text-red-950 underline" : i === s.marks.length ? "border-b-2 border-primary" : ""}>{c}</span>)}</p>
    <Field label={tx("Type the text here. The clock starts with the first letter.")}>{p => <textarea {...p} lang={lang} rows={4} autoCorrect="off" autoCapitalize="off" autoComplete="off" spellCheck={false} readOnly={s.done} className={inputClass} value={typed} onPaste={e => e.preventDefault()} onChange={e => { const t = performance.now(); if (!began) { attempt.current = beginToolOperation(); setBegan(t); } setNow(t); setTyped(e.target.value); }} />}</Field>
    <dl className="grid grid-cols-3 gap-3 text-center">{[["Words a minute", s.wpm], ["Accuracy", `${s.accuracy}%`], ["Seconds", Math.round(began ? (now - began) / 1000 : 0)]].map(([k, v]) => <div key={k} className="rounded-xl border p-3"><dt className="text-xs text-muted-foreground">{tx(String(k))}</dt><dd className="text-2xl font-bold tabular-nums">{v}</dd></div>)}</dl>
    <p role="status" className="text-sm font-medium">{s.done ? tx("Finished: {wpm} words a minute, {accuracy}% correct.", { wpm: s.wpm, accuracy: s.accuracy }) : ""}</p>
    <div className="flex flex-wrap gap-2"><Button variant="primary" onClick={() => restart()}>{tx("Start again")}</Button><Button onClick={() => restart(at + 1)}>{tx("Another text")}</Button></div>
  </div>;
}
