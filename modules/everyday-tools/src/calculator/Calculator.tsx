import { beginToolOperation } from "@platform/core";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { Button, inputClass, usePreference } from "@platform/ui";
import { CalcError, evaluate, FUNCTIONS, formatResult, type AngleMode } from "./engine";

interface HistoryItem {
  expr: string;
  result: string;
  value: number;
  angle: AngleMode;
  ans?: number;
}

type Key = { label: string; insert?: string; action?: "clear" | "back" | "equals"; aria?: string; hint?: string; kind?: "fn" | "op" | "num" | "eq" };

const KEYS: Key[][] = [
  [
    { label: "sin", insert: "sin(", kind: "fn" }, { label: "cos", insert: "cos(", kind: "fn" }, { label: "tan", insert: "tan(", kind: "fn" },
    { label: "(", insert: "(", kind: "op" }, { label: ")", insert: ")", kind: "op" },
  ],
  [
    { label: "sin⁻¹", insert: "asin(", aria: "inverse sine", kind: "fn" }, { label: "cos⁻¹", insert: "acos(", aria: "inverse cosine", kind: "fn" },
    { label: "tan⁻¹", insert: "atan(", aria: "inverse tangent", kind: "fn" }, { label: "π", insert: "π", aria: "pi", kind: "fn" }, { label: "e", insert: "e", aria: "Euler's number", kind: "fn" },
  ],
  [
    { label: "ln", insert: "ln(", kind: "fn" }, { label: "log", insert: "log(", kind: "fn" }, { label: "√", insert: "√(", aria: "square root", kind: "fn" },
    { label: "x²", insert: "^2", aria: "squared", kind: "fn" }, { label: "xʸ", insert: "^", aria: "to the power", kind: "fn" },
  ],
  [
    { label: "n!", insert: "!", hint: "factorial", kind: "fn" }, { label: "nCr", insert: "nCr(", hint: "combinations", kind: "fn" },
    { label: "nPr", insert: "nPr(", hint: "permutations", kind: "fn" }, { label: "%", insert: "%", aria: "percent", kind: "fn" }, { label: "Ans", insert: "ans", hint: "previous answer", kind: "fn" },
  ],
  [
    { label: "7", insert: "7", kind: "num" }, { label: "8", insert: "8", kind: "num" }, { label: "9", insert: "9", kind: "num" },
    { label: "⌫", action: "back", aria: "delete", kind: "op" }, { label: "AC", action: "clear", hint: "clear all", kind: "op" },
  ],
  [
    { label: "4", insert: "4", kind: "num" }, { label: "5", insert: "5", kind: "num" }, { label: "6", insert: "6", kind: "num" },
    { label: "×", insert: "×", aria: "times", kind: "op" }, { label: "÷", insert: "÷", aria: "divided by", kind: "op" },
  ],
  [
    { label: "1", insert: "1", kind: "num" }, { label: "2", insert: "2", kind: "num" }, { label: "3", insert: "3", kind: "num" },
    { label: "+", insert: "+", aria: "plus", kind: "op" }, { label: "−", insert: "−", aria: "minus", kind: "op" },
  ],
  [
    { label: "0", insert: "0", kind: "num" }, { label: ".", insert: ".", aria: "decimal point", kind: "num" }, { label: ",", insert: ",", aria: "comma", kind: "num" },
    { label: "EXP", insert: "E", hint: "times ten to the power", kind: "op" }, { label: "=", action: "equals", aria: "equals", kind: "eq" },
  ],
];

const KIND_CLASS: Record<NonNullable<Key["kind"]>, string> = {
  fn: "bg-muted/60 text-sm",
  op: "bg-muted text-base",
  num: "bg-card text-lg font-semibold",
  eq: "bg-primary text-primary-foreground text-lg font-semibold hover:bg-primary/90",
};

export default function Calculator() {
  const [expr, setExpr] = useState("");
  const [angle, setAngle] = usePreference<AngleMode>("calc.angle", "deg", ["deg", "rad"]);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [memory, setMemory] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [justEvaluated, setJustEvaluated] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const ans = history[0]?.value;

  const preview = useMemo(() => {
    if (!expr.trim()) return null;
    try {
      return formatResult(evaluate(expr, { angle, ans }));
    } catch {
      return null;
    }
  }, [expr, angle, ans]);

  // Place the caret in the same commit as the new expression. A delayed
  // animation frame can overwrite the selection for the user's next edit.
  const [caret, setCaret] = useState<{ pos: number } | null>(null);
  const focusAt = (pos: number) => setCaret({ pos });
  useLayoutEffect(() => {
    if (!caret) return;
    input.current?.focus();
    input.current?.setSelectionRange(caret.pos, caret.pos);
  }, [caret]);

  function insert(text: string) {
    const el = input.current;
    let base = expr;
    let start = el?.selectionStart ?? base.length;
    let end = el?.selectionEnd ?? base.length;
    // After "=", typing an operator continues from the answer; typing anything else starts fresh.
    if (justEvaluated) {
      if (/^[+−\-×÷*/^!%E]/.test(text)) { base = "ans"; start = end = 3; }
      else { base = ""; start = end = 0; }
    }
    const next = base.slice(0, start) + text + base.slice(end);
    setExpr(next);
    setError(null);
    setJustEvaluated(false);
    focusAt(start + text.length);
  }

  function equals() {
    if (!expr.trim()) return;
    const operation = beginToolOperation();
    try {
      const value = evaluate(expr, { angle, ans });
      const result = formatResult(value);
      setHistory((h) => [{ expr, result, value, angle, ans }, ...h].slice(0, 100));
      setExpr(result);
      setError(null);
      setJustEvaluated(true);
      focusAt(result.length);
      if (Number.isFinite(value)) operation.success();
      else operation.failure();
    } catch (e) {
      operation.failure();
      setError(e instanceof CalcError ? e.message : "Something went wrong evaluating this expression.");
    }
  }

  function backspace() {
    const el = input.current;
    const start = el?.selectionStart ?? expr.length;
    const end = el?.selectionEnd ?? expr.length;
    if (start !== end) { setExpr(expr.slice(0, start) + expr.slice(end)); focusAt(start); }
    else if (start > 0) { setExpr(expr.slice(0, start - 1) + expr.slice(start)); focusAt(start - 1); }
    setError(null);
    setJustEvaluated(false);
  }

  function press(k: Key) {
    if (k.action === "clear") { setExpr(""); setError(null); setJustEvaluated(false); focusAt(0); }
    else if (k.action === "back") backspace();
    else if (k.action === "equals") equals();
    else if (k.insert) insert(k.insert);
  }

  function reuse(item: HistoryItem) {
    // Freeze the answer used at evaluation time so "ans + 1" does not drift on recall.
    const expression = item.ans === undefined ? item.expr : item.expr.replace(/ans/gi, `(${item.ans})`);
    setExpr(expression);
    setAngle(item.angle);
    setJustEvaluated(false);
    setError(null);
    focusAt(expression.length);
  }

  function recallMemory() {
    // MR replaces the current number. After an operator it supplies the missing operand.
    const base = justEvaluated ? "" : expr.trimEnd();
    const prefix = /[+−\-×÷*/^(,]$/.test(base) ? base
      : base.match(/^(.*[+−\-×÷*/^(,])(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/)?.[1] ?? "";
    const recalled = formatResult(memory);
    const next = prefix + (memory < 0 && prefix ? `(${recalled})` : recalled);
    setExpr(next);
    setJustEvaluated(false);
    setError(null);
    focusAt(next.length);
  }

  function changeMemory(sign: number) {
    const v = memoryValue();
    if (v === null) return;
    const next = memory + sign * v;
    if (!Number.isFinite(next)) { setError("Memory value is too large."); return; }
    setMemory(next);
    setError(null);
  }

  function memoryValue(): number | null {
    try {
      return expr.trim() ? evaluate(expr, { angle, ans }) : ans ?? null;
    } catch (e) {
      setError(e instanceof CalcError ? e.message : "Can't use this value");
      return null;
    }
  }

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
      <section aria-label="Calculator" className="rounded-2xl border bg-card p-4 shadow-sm">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div role="radiogroup" aria-label="Angle unit" className="inline-flex rounded-lg border p-0.5">
            {(["deg", "rad"] as const).map((m) => (
              <button key={m} role="radio" aria-checked={angle === m} onClick={() => { setAngle(m); setError(null); }}
                className={`rounded-md px-3 py-1 text-xs font-semibold uppercase ${angle === m ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted"}`}>
                {m === "deg" ? "Degrees" : "Radians"}
              </button>
            ))}
          </div>
          <div role="group" className="flex items-center gap-1" aria-label="Memory">
            <span className="me-1 text-xs text-muted-foreground" aria-live="polite">M = {formatResult(memory)}</span>
            <Button className="px-2 py-1 text-xs" onClick={() => setMemory(0)} title="Memory clear">MC</Button>
            <Button className="px-2 py-1 text-xs" onClick={recallMemory} title="Recall memory in place of the current number">MR</Button>
            <Button className="px-2 py-1 text-xs" onClick={() => changeMemory(1)} title="Memory add">M+</Button>
            <Button className="px-2 py-1 text-xs" onClick={() => changeMemory(-1)} title="Memory subtract">M−</Button>
          </div>
        </div>

        <div className="rounded-xl border bg-background p-3">
          <label htmlFor="calc-expr" className="sr-only">Expression</label>
          <input
            id="calc-expr"
            ref={input}
            value={expr}
            onChange={(e) => { setExpr(e.target.value); setError(null); setJustEvaluated(false); }}
            onKeyDown={(e) => {
              if (e.key === "Enter" || (e.key === "=" && !e.shiftKey)) { e.preventDefault(); equals(); }
              if (e.key === "Escape") { e.preventDefault(); setExpr(""); setError(null); setJustEvaluated(false); }
            }}
            autoComplete="off"
            spellCheck={false}
            inputMode="text"
            placeholder="Type or tap, e.g. 2sin(30) + 5!"
            aria-describedby="calc-result"
            className="w-full bg-transparent text-end font-mono text-2xl outline-none"
          />
          <p id="calc-result" aria-live="polite" className={`mt-1 min-h-6 text-end font-mono text-sm ${error ? "text-destructive" : "text-muted-foreground"}`}>
            {error ?? (preview !== null && !justEvaluated ? `= ${preview}` : "")}
          </p>
        </div>

        <div className="mt-3 grid grid-cols-5 gap-1.5">
          {KEYS.flat().map((k) => (
            <button key={k.label} type="button" onClick={() => press(k)} title={k.hint ?? k.aria}
              className={`rounded-lg border py-3 transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-primary ${KIND_CLASS[k.kind ?? "op"]}`}>
              {/* Symbol keys are announced by name ("times"); word keys ("AC") keep their visible text as the name. */}
              {k.aria ? <><span aria-hidden="true">{k.label}</span><span className="sr-only">{k.aria}</span></> : k.label}
            </button>
          ))}
        </div>
      </section>

      <aside className="space-y-4">
        <section aria-labelledby="calc-history" className="rounded-2xl border bg-card p-4">
          <div className="flex items-center justify-between">
            <h2 id="calc-history" className="font-semibold">History</h2>
            {history.length > 0 && <Button variant="ghost" className="px-2 py-1 text-xs" onClick={() => setHistory([])}>Clear</Button>}
          </div>
          {history.length === 0 ? (
            <p className="mt-2 text-sm text-muted-foreground">Results appear here. Select one to reuse it. History is not saved when you leave the page.</p>
          ) : (
            <ol className="mt-2 max-h-80 space-y-1 overflow-auto">
              {history.map((h, i) => (
                <li key={`${i}-${h.expr}`}>
                  <button type="button" onClick={() => reuse(h)}
                    className="w-full rounded-lg px-2 py-1.5 text-end font-mono text-sm hover:bg-muted" aria-label={`Reuse ${h.expr} equals ${h.result} in ${h.angle === "deg" ? "degrees" : "radians"}`}>
                    <span className="block truncate text-muted-foreground">{h.expr}</span>
                    <span className="me-2 text-xs uppercase text-muted-foreground">{h.angle}</span>
                    <span className="font-semibold">= {h.result}</span>
                  </button>
                </li>
              ))}
            </ol>
          )}
        </section>

        <details className="rounded-2xl border bg-card p-4 text-sm">
          <summary className="cursor-pointer font-semibold">Functions and syntax</summary>
          <ul className="mt-2 space-y-1 text-muted-foreground">
            <li><code>2pi</code>, <code>3(4+1)</code>: implicit multiplication</li>
            <li><code>-2^2 = -4</code>, <code>2^3^2 = 512</code>: powers bind tighter than minus and group right to left</li>
            <li><code>50%</code> = 0.5, <code>5!</code> = 120, <code>1.5E3</code> = 1500</li>
            <li><code>log(x)</code> is base 10, <code>log(x, b)</code> base b, <code>ln</code> natural</li>
            {Object.entries(FUNCTIONS).filter(([n]) => !["sin", "cos", "tan", "log"].includes(n)).map(([n, f]) => (
              <li key={n}><code>{n}</code>: {f.help}</li>
            ))}
            <li>Constants: <code>pi</code> (π), <code>e</code>, <code>tau</code>, <code>phi</code>; <code>ans</code> is the last result</li>
            <li>MR replaces the last number or supplies the next value after an operator. History restores the angle unit.</li>
            <li>Keyboard: Enter evaluates, Esc clears</li>
          </ul>
        </details>
      </aside>
    </div>
  );
}
