import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";

/** Compact, shared page heading for personal settings, history and guidance. */
export function InfoPageHeader({ icon: Icon, title, intro, children }: {
  icon: LucideIcon;
  title: string;
  intro: string;
  children?: ReactNode;
}) {
  return (
    <header className="space-y-3">
      <div className="flex items-center gap-3">
        <span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-xl bg-accent text-accent-foreground">
          <Icon className="size-6" />
        </span>
        <h1 className="min-w-0 font-display text-2xl font-semibold tracking-tight [overflow-wrap:anywhere] sm:text-4xl">{title}</h1>
      </div>
      <p className="max-w-2xl leading-relaxed text-muted-foreground">{intro}</p>
      {children}
    </header>
  );
}
