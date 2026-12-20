import { useLocale, useT } from "@/i18n";
import { brand } from "@/lib/site";
import "./visitor-count.css";

export type Counts = { monthly: number; live: number };

export function VisitorCount({ monthly, live }: Counts) {
  const t = useT();
  const { locale } = useLocale();
  return (
    <div className="footer-count-wrap">
      <p className="footer-identity">© {new Date().getFullYear()} {brand.name}</p>
      <a className="footer-count" href="/privacy#visitor-count" title={t("footer.countInfo")}>
        <bdi className="footer-month">{monthly.toLocaleString(locale)}</bdi>
        <span>
          {t("footer.visitors")}
          <small>{t("footer.period")}</small>
        </span>
        <span>
          <span className="footer-current"><i aria-hidden="true" />{t("footer.here", { count: live })}</span>
          <small>{t("footer.live")}</small>
        </span>
        <span className="sr-only">{t("footer.countInfo")}</span>
      </a>
    </div>
  );
}
