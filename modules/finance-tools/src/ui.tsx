import type { ReactNode } from "react";

/** A row of labelled results, read out as a description list. */
export function Results({ label, items }: { label: string; items: [string, ReactNode][] }) {
  return (
    <section aria-label={label} className="rounded-2xl border bg-card p-4">
      <dl className="grid gap-3 sm:grid-cols-3">
        {items.map(([k, v]) => (
          <div key={k}>
            <dt className="text-xs text-muted-foreground">{k}</dt>
            <dd className="break-words [overflow-wrap:anywhere] font-display text-xl font-semibold tabular-nums">{v}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

export function Note({ children }: { children: ReactNode }) {
  return <p className="text-xs text-muted-foreground">{children}</p>;
}

export const card = "space-y-3 rounded-2xl border bg-card p-4";
export const grid = "grid gap-3 sm:grid-cols-3";
