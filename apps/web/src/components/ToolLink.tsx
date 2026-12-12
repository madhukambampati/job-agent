import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { TECHVISUAL_URL } from "@platform/techvisual";
import { ExternalLink } from "lucide-react";
import { useT } from "@/i18n";

type Props = { to: string; children: ReactNode; className?: string; lang?: string; onClick?: () => void };

/** User-initiated launches only. Direct lab URLs and offline bookmarks still resolve in Toolkit. */
export function ToolLink({ to, children, ...props }: Props) {
  const t = useT();
  if (to !== "/techvisual") return <Link to={to} {...props}>{children}</Link>;
  return (
    <a href={TECHVISUAL_URL} rel="noreferrer" {...props}>
      {children}
      <ExternalLink aria-hidden className="ms-1 inline-block size-4 shrink-0" />
      <span className="sr-only">{t("nav.externalSite")}</span>
    </a>
  );
}
