import { Component, type ReactNode } from "react";
import { reportDestination } from "@/lib/report-routes";
import { Link, Navigate, useRouterState, useRouter, type ErrorComponentProps } from "@tanstack/react-router";
import { useT } from "@/i18n";
import { usePageTitle } from "@/lib/site";

/** Show meaningful feedback while a lazily loaded route is arriving. */
export function RoutePending() {
  const t = useT();
  return <div role="status" className="mx-auto max-w-4xl space-y-4 px-4 py-10 sm:px-6">
    <p className="text-sm text-muted-foreground">{t("route.loading")}</p>
    <div aria-hidden className="space-y-3 motion-safe:animate-pulse">
      <div className="h-8 w-2/3 rounded-lg bg-muted" /><div className="h-28 rounded-2xl border bg-muted/40" />
    </div>
  </div>;
}

/**
 * Shown in place of a page that crashed while rendering or loading. The rest of the site (navigation,
 * footer) keeps working. Nothing is reported anywhere: raw errors can contain private input and are never rendered or logged here.
 */
export function RouteError({ reset }: ErrorComponentProps) {
  const t = useT();
  const router = useRouter();
  return (
    <div role="alert" className="mx-auto max-w-2xl px-4 py-12 sm:px-6">
      <h1 className="text-2xl font-semibold tracking-tight">{t("error.title")}</h1>
      <p className="mt-2 text-muted-foreground">{t(navigator.onLine ? "error.body" : "error.notSaved")}</p>
      <div className="mt-5 flex flex-wrap gap-2">
        <button
          type="button"
          className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:opacity-90"
          onClick={() => {
            reset();
            void router.invalidate();
          }}
        >
          {t("error.retry")}
        </button>
        <Link to="/tools" className="rounded-lg border px-4 py-2 text-sm font-medium hover:bg-muted">{t("error.home")}</Link>
      </div>
    </div>
  );
}

export function NotFound() {
  const t = useT();
  const destination = useRouterState({ select: s => reportDestination(s.location.pathname) });
  usePageTitle(t("notFound.title"));
  if (destination) return <Navigate to={destination} replace />;
  return (
    <div className="mx-auto max-w-2xl px-4 py-12 sm:px-6">
      <h1 className="text-2xl font-semibold tracking-tight">{t("notFound.title")}</h1>
      <p className="mt-2 text-muted-foreground">{t("notFound.body")}</p>
      <Link to="/tools" className="mt-5 inline-block rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:opacity-90">{t("error.home")}</Link>
    </div>
  );
}

/**
 * Last-resort boundary around the whole app, for crashes outside a route (for example in the
 * site header). Deliberately plain: it must not depend on anything that might have failed.
 */
export class AppErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div role="alert" lang="en" style={{ maxWidth: 560, margin: "4rem auto", padding: "0 1rem", fontFamily: "system-ui, sans-serif" }}>
        <h1 style={{ fontSize: "1.5rem" }}>Something went wrong</h1>
        <p>The page could not be displayed. Nothing you entered was sent anywhere.</p>
        <button type="button" onClick={() => window.location.reload()} style={{ padding: "0.5rem 1rem", marginTop: "1rem" }}>Reload the page</button>
      </div>
    );
  }
}
