import { useToolText } from "@platform/ui";
import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowRight, ChevronDown, CircleCheck, Info, SquareUser } from "lucide-react";
import { describeRequirement, STANDARDS, type Standard } from "@platform/gov-center/engine";
import { useT } from "@/i18n";
import { PassportArt } from "./Illustrations";

const PHOTOS = STANDARDS.filter((s) => s.kind === "photo");
const COUNTRIES = [...new Set(PHOTOS.map((s) => s.country))].sort();

/** The official rules for one photo standard, from the same data the photo tool uses. */
function rulesOf(s: Standard, tx: ReturnType<typeof useToolText>): string[] {
  const out: string[] = [];
  if (s.print) {
    out.push(tx("Printed size {w} × {h} mm", { w: s.print.widthMm, h: s.print.heightMm }));
    if (s.print.headMinMm && s.print.headMaxMm) out.push(tx("Head (chin to crown) {min}–{max} mm", { min: s.print.headMinMm, max: s.print.headMaxMm }));
  }
  if (s.requirement) out.push(...describeRequirement(s.requirement, tx));
  if (s.background) out.push(tx("Background: {background}.", {background:tx(s.background)}));
  return out;
}

export function PassportWidget() {
  const t = useT(), tx = useToolText();
  const [country, setCountry] = useState(COUNTRIES[0]!);
  const options = useMemo(() => PHOTOS.filter((s) => s.country === country), [country]);
  const [id, setId] = useState(options[0]!.id);
  const std = options.find((s) => s.id === id) ?? options[0]!;
  const select = "mt-1 h-11 w-full rounded-lg border bg-card px-3 text-sm focus-visible:outline-2 focus-visible:outline-primary";

  return (
    <section aria-labelledby="passport-heading" className="rounded-2xl border bg-card p-5 shadow-sm">
      <div className="flex items-start gap-3">
        <span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-xl bg-accent text-accent-foreground"><SquareUser className="size-6" /></span>
        <div>
          <h2 id="passport-heading" className="text-xl font-semibold tracking-tight">{t("home.passportTitle")}</h2>
          <p className="mt-0.5 text-sm text-muted-foreground">{t("home.passportIntro")}</p>
        </div>
      </div>
      <div className="mt-5 grid gap-5 md:grid-cols-[minmax(0,20rem)_minmax(0,1fr)]">
        <div className="space-y-3">
          <label className="block text-sm font-medium">
            {t("home.passportCountry")}
            <select className={select} value={country} onChange={(e) => { const c = e.target.value; setCountry(c); setId(PHOTOS.find((s) => s.country === c)!.id); }}>
              {COUNTRIES.map((c) => <option key={c} value={c}>{tx(c)}</option>)}
            </select>
          </label>
          <label className="block text-sm font-medium">
            {t("home.passportType")}
            <span className="relative mt-1 flex min-h-11 items-center gap-2 rounded-lg border bg-card px-3 py-2 focus-within:outline-2 focus-within:outline-primary">
              {/* Let long names wrap while keeping the native picker and its label. */}
              <span aria-hidden className="min-w-0 flex-1 wrap-anywhere">{tx(std.name)}</span>
              <ChevronDown aria-hidden className="size-4 shrink-0" />
              <select className="absolute inset-0 h-full w-full cursor-pointer opacity-0" value={std.id} onChange={(e) => setId(e.target.value)}>
                {options.map((s) => <option key={s.id} value={s.id}>{tx(s.name)}</option>)}
              </select>
            </span>
          </label>
          <div className="mx-auto w-24"><PassportArt label={t("home.passportPhotoAlt")} /></div>
        </div>
        <div className="min-w-0 space-y-3">
          <div className="rounded-xl border p-4">
            <h3 className="text-sm font-semibold">{t("home.passportRules", { name: tx(std.name) })}</h3>
            <ul className="mt-2 space-y-1.5 text-sm">
              {rulesOf(std, tx).map((r) => (
                <li key={r} className="flex items-start gap-2"><CircleCheck aria-hidden className="mt-0.5 size-4 shrink-0 text-emerald-600 dark:text-emerald-400" /><span>{r}</span></li>
              ))}
            </ul>
            <p className="mt-3 text-xs text-muted-foreground">{t("home.passportSource", { authority: std.authority, date: std.source.checked })}</p>
          </div>
          <p className="flex items-start gap-2 rounded-xl bg-muted p-3 text-xs text-muted-foreground"><Info aria-hidden className="mt-0.5 size-4 shrink-0" />{t("home.passportNote")}</p>
          <Link to="/passport-photo" search={{ standard: std.id }} className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground shadow-sm hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">
            {t("home.passportOpen")} <ArrowRight aria-hidden className="size-4" />
          </Link>
        </div>
      </div>
    </section>
  );
}
