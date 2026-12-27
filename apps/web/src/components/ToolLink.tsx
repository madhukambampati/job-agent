import type { AnchorHTMLAttributes, ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { TECHVISUAL_URL } from "@platform/techvisual";
import { ExternalLink } from "lucide-react";
import { useT } from "@/i18n";
import { careerKitLive, techVisualLive } from "@/lib/products";

type Props = Pick<AnchorHTMLAttributes<HTMLAnchorElement>, "id" | "role" | "aria-selected" | "tabIndex"> & { to: string; children: ReactNode; className?: string; lang?: string; onClick?: () => void };

/** Don't turn a stale favourite or recent entry into a link to a paused product. */
export function ToolLink({ to, children, ...props }: Props) {
  const t = useT();
  if ((!techVisualLive && to === "/techvisual") || (!careerKitLive && to === "/careers")) return null;
  if (to !== "/techvisual") return <Link to={to} {...props}>{children}</Link>;
  return (
    <a href={TECHVISUAL_URL} rel="noreferrer" {...props}>
      {children}
      <ExternalLink aria-hidden className="ms-1 inline-block size-4 shrink-0" />
      <span className="sr-only">{t("nav.externalSite")}</span>
    </a>
  );
}
