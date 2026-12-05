import type { Resource } from "./directory";

export const card = "space-y-3 rounded-2xl border bg-card p-4";

export function SourceLink({ r }: { r: Resource }) {
  return (
    <span className="text-xs text-muted-foreground">
      <a className="font-medium text-primary underline" href={r.url} target="_blank" rel="noopener noreferrer">{r.name}<span className="sr-only"> (official page, opens in a new tab)</span></a> · {r.provider} · checked {r.checked}
    </span>
  );
}

export function Disclaimer() {
  return <p className="text-xs text-muted-foreground">General information, not legal or immigration advice. Rules change: the official page is always the authority. This site isn't connected to any government, and nothing here is paid placement.</p>;
}
