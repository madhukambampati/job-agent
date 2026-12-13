import { LABS } from "../labs";

/** The list of TechVisual labs. */
const BASE = (import.meta.env.BASE_URL as string | undefined) ?? "/";

export default function LabList({ hrefFor = (id: string) => `${BASE}techvisual/${id}` }: { hrefFor?: (id: string) => string }) {
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">Each lab runs a simplified simulation in your browser: nothing connects to real servers, clusters or AI models. Every lab follows the same path: an analogy, the technical explanation, a step-by-step visual, an experiment, a failure, the recovery, a quiz and interview questions.</p>
      <ul aria-label="Labs" className="grid gap-4 md:grid-cols-3">
        {LABS.map((l) => (
          <li key={l.id} className="space-y-2 rounded-2xl border bg-card p-4">
            <p className="text-xs text-muted-foreground">{l.topic}</p>
            <h2 className="text-base font-semibold"><a className="block hover:underline" href={hrefFor(l.id)}>{l.title}</a></h2>
            <p className="text-sm">{l.summary}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}
