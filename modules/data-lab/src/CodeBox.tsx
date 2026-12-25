import { useId } from "react";

/** A plain code editor: Tab indents, Ctrl or Cmd+Enter runs, Enter keeps the indent. */
export function CodeBox({ label, value, onChange, onRun, indent = "    ", colon = false }: { label: string; value: string; onChange: (v: string) => void; onRun: () => void; indent?: string; colon?: boolean }) {
  const id = useId();
  const insert = (el: HTMLTextAreaElement, text: string) => {
    const s = el.selectionStart;
    onChange(value.slice(0, s) + text + value.slice(el.selectionEnd));
    requestAnimationFrame(() => { el.selectionStart = el.selectionEnd = s + text.length; });
  };
  return <div className="space-y-1">
    <label htmlFor={id} className="block text-sm font-medium">{label}</label>
    <textarea id={id} value={value} spellCheck={false} autoCapitalize="off" autoCorrect="off" autoComplete="off" aria-describedby={`${id}-h`}
      className="h-72 w-full rounded-lg border bg-background p-3 font-mono text-sm leading-relaxed" onChange={e => onChange(e.target.value)}
      onKeyDown={e => {
        const el = e.currentTarget;
        if ((e.ctrlKey || e.metaKey) && e.key === "Enter") { e.preventDefault(); onRun(); }
        else if (e.key === "Escape") el.dataset.leave = "1";
        else if (e.key === "Tab" && !e.shiftKey && !e.altKey && !el.dataset.leave) { e.preventDefault(); insert(el, indent); }
        else if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
          const line = value.slice(0, el.selectionStart).split("\n").pop()!;
          const lead = /^\s*/.exec(line)![0] + (colon && /:\s*$/.test(line) ? indent : "");
          if (lead) { e.preventDefault(); insert(el, "\n" + lead); }
        } else if (e.key !== "Tab") delete el.dataset.leave;
      }}
      onBlur={e => { delete e.currentTarget.dataset.leave; }} />
    <p id={`${id}-h`} className="text-xs text-muted-foreground">Ctrl+Enter runs. Tab indents; press Escape and then Tab to move on.</p>
  </div>;
}
