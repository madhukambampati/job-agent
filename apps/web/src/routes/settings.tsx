import { useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Archive, Download, HardDrive, Languages, Settings2, Trash2, Upload, type LucideIcon } from "lucide-react";
import { InfoPageHeader } from "@/components/InfoPageHeader";
import { countryOptions } from "@platform/config";
import { LOCALES, type Locale } from "@platform/i18n";
import { BackupError, MAX_BACKUP_BYTES, type BackupData, type BackupErrorCode } from "@platform/storage";
import { Button, downloadFile, Field, inputClass, readTextFile } from "@platform/ui";
import { useLocale, useT, type MessageKey } from "@/i18n";
import { analyticsChoice, browserOptOut, setAnalyticsOptOut, setUsageConsent, usageConsented, watchAnalyticsChoice } from "@/lib/analytics-choice";
import { useCountry } from "@/lib/preferences";
import { careerKitLive } from "@/lib/products";
import { brand, usePageTitle } from "@/lib/site";
import { applyBackup, buildBackup, clearEverything, inspectBackup, reviewBackup } from "@/lib/site-data";
import { setRemember, useWorkspacePersistence } from "@/lib/workspace-storage";
import { installApp, useInstallState } from "@/lib/install";
import { downloadForOffline, stopOfflineDownload, useOfflineStatus } from "@/lib/offline";

export const Route = createFileRoute("/settings")({
  component: Settings,
});

const BACKUP_ERRORS: Record<BackupErrorCode, MessageKey> = {
  "not-backup": "restore.notBackup",
  "newer-version": "restore.newer",
  "unsupported-version": "restore.unsupported",
  "needs-passphrase": "restore.needsPassphrase",
  "wrong-passphrase": "restore.wrongPassphrase",
  corrupt: "restore.corrupt",
  "too-large": "restore.tooLarge",
};

type Msg = { text: string; error?: boolean } | null;

function Section({ id, icon: Icon, title, children }: { id: string; icon: LucideIcon; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="rounded-2xl border bg-card p-4 shadow-sm sm:p-6">
      <h2 id={id} className="flex items-center gap-3 text-lg font-semibold tracking-tight sm:text-xl">
        <Icon aria-hidden className="size-5 shrink-0 text-primary" />
        {title}
      </h2>
      <div className="mt-4 space-y-3 text-sm leading-relaxed [overflow-wrap:anywhere]">{children}</div>
    </section>
  );
}

function Status({ msg }: { msg: Msg }) {
  return <p role="status" aria-live="polite" className={msg?.error ? "font-medium text-destructive" : "text-muted-foreground"}>{msg?.text}</p>;
}

function AnalyticsPreference() {
  const t = useT();
  const choice = useSyncExternalStore(watchAnalyticsChoice, analyticsChoice);
  const consent = useSyncExternalStore(watchAnalyticsChoice, usageConsented);
  const signal = browserOptOut();
  const [saveFailed, setSaveFailed] = useState(false);
  return (
    <div className="border-t pt-3">
      <label className="flex min-h-11 items-center gap-2 font-medium">
        <input id="analytics-opt-out" type="checkbox" aria-describedby="analytics-note" checked={choice !== "default"}
          disabled={choice === "blocked"} onChange={e => setAnalyticsOptOut(e.target.checked)} />
        {t("settings.analyticsOptOut")}
      </label>
      <p id="analytics-note" className="text-muted-foreground">{t("settings.analyticsNote")}</p>
      {import.meta.env.VITE_TOOL_USAGE === "1" && <>
        <label className="mt-2 flex min-h-11 items-center gap-2 font-medium">
          <input id="usage-opt-in" type="checkbox" aria-describedby="usage-note" checked={consent}
            disabled={choice !== "default" || signal}
            onChange={e => setSaveFailed(!setUsageConsent(e.target.checked))} />
          {t("settings.usageOptIn", { name: brand.name })}
        </label>
        <p id="usage-note" className="text-muted-foreground">
          {t("settings.usageNote")}{" "}
          <Link to="/privacy" hash="analytics" className="font-medium text-primary underline">{t("settings.usagePrivacy")}</Link>
        </p>
      </>}
      <p role="status" className="text-muted-foreground">
        {choice === "blocked" || choice === "temporary" ? t("settings.analyticsBlocked") :
          signal ? t("settings.analyticsSignal") : saveFailed && t("settings.usageSaveFailed")}
      </p>
    </div>
  );
}

function PreferencesSection() {
  const t = useT();
  const { locale, setLocale } = useLocale();
  const [country, setCountry] = useCountry();
  const countries = useMemo(() => countryOptions(locale), [locale]);
  return (
    <Section id="prefs-heading" icon={Languages} title={t("settings.preferences")}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={t("settings.language")} hint={t("settings.languageDraft")}>
          {(p) => (
            <select {...p} className={`${inputClass} font-system`} value={locale} onChange={(e) => setLocale(e.target.value as Locale)}>
              {LOCALES.map((l) => <option key={l.code} value={l.code} lang={l.code}>{l.nativeName}{l.code !== "en" ? ` (${l.englishName})` : ""}</option>)}
            </select>
          )}
        </Field>
        <Field label={t("settings.country")} hint={t("settings.countryHint")}>
          {(p) => (
            <select {...p} className={inputClass} value={country} onChange={(e) => setCountry(e.target.value)}>
              <option value="">{t("settings.countryNone")}</option>
              {countries.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
            </select>
          )}
        </Field>
      </div>
      <AnalyticsPreference />
    </Section>
  );
}

function BackupSection() {
  const t = useT();
  const [protect, setProtect] = useState(true);
  const [pass, setPass] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<Msg>(null);
  const mismatch = protect && confirm.length > 0 && pass !== confirm;
  const tooShort = protect && pass.length > 0 && pass.length < 8;

  async function download() {
    if (protect && (pass.length < 8 || pass !== confirm)) {
      setMsg({ text: t("backup.invalid"), error: true });
      return;
    }
    setBusy(true);
    setMsg(null);
    try {
      const text = await buildBackup(protect ? pass : undefined);
      downloadFile(`backup-${new Date().toISOString().slice(0, 10)}.json`, text, "application/json");
      setMsg({ text: t(protect ? "backup.doneProtected" : "backup.done") });
      setPass("");
      setConfirm("");
    } catch {
      setMsg({ text: t("backup.failed"), error: true });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Section id="backup-heading" icon={Archive} title={t("backup.title")}>
      <p>{t(careerKitLive ? "backup.intro" : "backup.savedIntro")}</p>
      <label className="flex items-center gap-2 font-medium">
        <input type="checkbox" className="size-4 shrink-0 accent-[var(--primary)]" checked={protect} onChange={(e) => setProtect(e.target.checked)} />
        {t("backup.protect")}
      </label>
      {protect && (
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={t("backup.passphrase")} error={tooShort ? t("backup.tooShort") : undefined}>
            {(p) => <input {...p} type="password" autoComplete="new-password" className={inputClass} value={pass} onChange={(e) => setPass(e.target.value)} />}
          </Field>
          <Field label={t("backup.repeat")} error={mismatch ? t("backup.mismatch") : undefined}>
            {(p) => <input {...p} type="password" autoComplete="new-password" className={inputClass} value={confirm} onChange={(e) => setConfirm(e.target.value)} />}
          </Field>
        </div>
      )}
      <Button variant="primary" onClick={() => void download()} disabled={busy}>{busy ? t("backup.creating") : t("backup.download")}</Button>
      <Status msg={msg} />
    </Section>
  );
}

function RestoreSection() {
  const t = useT();
  const input = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<{ name: string; text: string; encrypted: boolean } | null>(null);
  const [review, setReview] = useState<BackupData | null>(null);
  const [approved, setApproved] = useState(false);
  const reviewHeading = useRef<HTMLHeadingElement>(null);
  useLayoutEffect(() => {
    if (review) reviewHeading.current?.focus();
  }, [review]);
  const [pass, setPass] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [msg, setMsg] = useState<Msg>(null);

  const errorText = (e: unknown, fallback: MessageKey) => t(e instanceof BackupError ? BACKUP_ERRORS[e.code] : fallback);

  async function choose(file: File) {
    setMsg(null); setBusy(true); setPending(null);
    setReview(null); setApproved(false); setDone(false); setPass("");
    try {
      const text = await readTextFile(file, MAX_BACKUP_BYTES);
      setPending({ name: file.name, text, encrypted: inspectBackup(text).encrypted });
    } catch (e) {
      setPending(null);
      setMsg({ text: e instanceof BackupError ? errorText(e, "restore.failed") : e instanceof Error ? e.message : t("restore.failed"), error: true });
    } finally { setBusy(false); }
  }

  async function restore() {
    if (!pending) return;
    setBusy(true);
    setMsg({ text: t("restore.checking") });
    try {
      const data = await reviewBackup(pending.text, pass);
      setReview(data); setApproved(false); setMsg(null);
    } catch (e) { setMsg({ text: errorText(e, "restore.failed"), error: true }); }
    finally { setBusy(false); }
  }

  async function commitRestore() {
    if (!review || !approved) return;
    setBusy(true); setMsg({ text: t("restore.applying") });
    try {
      const { hadWorkspace } = await applyBackup(review);
      const summary = t("restore.summary", { preferences: Object.keys(review.localStorage).length, workspaces: Object.keys(review.kv).length });
      setPending(null);
      setReview(null); setApproved(false); setPass("");
      setDone(true);
      setMsg({ text: `${t(careerKitLive && hadWorkspace ? "restore.doneWorkspace" : "restore.done")} ${summary}` });
    } catch (e) {
      setMsg({ text: errorText(e, "restore.failed"), error: true });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Section id="restore-heading" icon={Upload} title={t("restore.title")}>
      <p>{t("restore.intro")}</p>
      <input ref={input} type="file" accept=".json,application/json" disabled={busy} className="hidden" onChange={(e) => {
        const f = e.target.files?.[0];
        e.target.value = "";
        if (f) void choose(f);
      }} />
      <Button variant="secondary" disabled={busy} onClick={() => input.current?.click()}>{t("restore.choose")}</Button>
      {pending && (
        <div className="space-y-3 rounded-xl border p-3">
          <p>{t("restore.selected", { name: pending.name })}{pending.encrypted ? ` ${t("restore.protected")}` : ""}</p>
          {pending.encrypted && (
            <Field label={t("restore.passphrase")}>
              {(p) => <input {...p} type="password" autoComplete="current-password" className={inputClass} value={pass} disabled={busy} onChange={(e) => { setPass(e.target.value); setReview(null); setApproved(false); }} />}
            </Field>
          )}
          {!review && <Button variant="primary" onClick={() => void restore()} disabled={busy || (pending.encrypted && !pass)}>{t("restore.apply")}</Button>}
        </div>
      )}
      {review && <section aria-labelledby="restore-review-heading" className="space-y-3 rounded-xl border border-warning bg-warning/10 p-4">
        <h3 id="restore-review-heading" ref={reviewHeading} tabIndex={-1} className="font-semibold outline-none focus-visible:ring-2 focus-visible:ring-primary">{t("restore.review")}</h3>
        <p>{t("restore.summary", { preferences: Object.keys(review.localStorage).length, workspaces: Object.keys(review.kv).length })}</p>
        <p>{t("restore.confirm")}</p>
        <label className="flex items-start gap-2 font-medium"><input type="checkbox" className="mt-1 size-4 shrink-0 accent-[var(--primary)]" disabled={busy} checked={approved} onChange={(e) => setApproved(e.target.checked)} />{t("restore.approval", { name: brand.name })}</label>
        <div className="flex flex-wrap gap-2">
          <Button variant="primary" disabled={busy || !approved} onClick={() => void commitRestore()}>{t("restore.commit")}</Button>
          <Button disabled={busy} onClick={() => { setReview(null); setApproved(false); setMsg({ text: t("restore.cancelled") }); }}>{t("restore.cancel")}</Button>
        </div>
      </section>}
      <Status msg={msg} />
      {done && <Button variant="primary" onClick={() => window.location.reload()}>{t("restore.reload")}</Button>}
    </Section>
  );
}

function OfflineSection() {
  const t = useT();
  const s = useOfflineStatus();
  const install = useInstallState();
  const done = s.total > 0 && s.cached >= s.total;
  return (
    <Section id="offline-heading" icon={Download} title={t("offline.title")}>
      <p>{t("offline.intro", { name: brand.name })}</p>
      {!s.supported ? (
        <p className="text-muted-foreground">{t("offline.unsupported")}</p>
      ) : (
        <>
          {s.total > 0 && <p role="status" className="font-medium">{t(done ? "offline.ready" : "offline.partial", { cached: s.cached, total: s.total })}</p>}
          {s.downloading && !done && s.total > 0 && (
            <progress aria-labelledby="offline-heading" max={s.total} value={s.cached} className="block h-2 w-full" />
          )}
          {s.saveData && !done && <p className="text-muted-foreground">{t("offline.saveData")}</p>}
          {!done && s.total > 0 && <Button variant="secondary" onClick={s.downloading ? stopOfflineDownload : downloadForOffline}>
            {s.downloading ? t("offline.stop") : t("offline.download")} · {(s.bytes / 1e6).toFixed(1)} MB
          </Button>}
        </>
      )}
      {install === "installed" ? (
        <p className="font-medium">{t("install.installed")}</p>
      ) : install === "available" ? (
        <div className="flex flex-wrap items-center gap-3">
          <Button variant="secondary" onClick={() => void installApp()}>{t("install.button")}</Button>
          <span className="text-muted-foreground">{t("install.note")}</span>
        </div>
      ) : (
        <p className="text-muted-foreground">{t("install.menu")}</p>
      )}
    </Section>
  );
}

function CareersStorage() {
  const t = useT();
  const ws = useWorkspacePersistence();
  return (
    <li>
      {t("settings.storedWorkspace")} {t(ws.remember ? "settings.storedWorkspaceOn" : "settings.storedWorkspaceOff")}{" "}
      {ws.ready && ws.available && (
        <button type="button" className="font-medium text-primary underline-offset-2 hover:underline" onClick={() => void setRemember(!ws.remember)}>
          {t(ws.remember ? "settings.stopRemembering" : "settings.rememberIt")}
        </button>
      )}
    </li>
  );
}

function Settings() {
  const t = useT();
  usePageTitle(t("settings.title"));
  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-6 sm:px-6 sm:py-10">
      <InfoPageHeader icon={Settings2} title={t("settings.title")} intro={t("settings.intro")} />

      <PreferencesSection />

      <Section id="stored-heading" icon={HardDrive} title={t("settings.stored")}>
        <ul className="list-disc space-y-2 ps-5">
          {careerKitLive && <CareersStorage />}
          <li>{t("settings.storedTools")}</li>
          <li>{t("settings.storedPrefs")}</li>
        </ul>
        <p className="rounded-lg border-s-4 border-warning bg-muted px-4 py-3 text-muted-foreground">
          {t("settings.storedWarning")}{" "}
          {careerKitLive && <Link to="/careers" search={{ view: "find" }} className="underline underline-offset-2">{t("settings.goCareers")}</Link>}
        </p>
      </Section>

      <OfflineSection />
      <BackupSection />
      <RestoreSection />

      <Section id="delete-heading" icon={Trash2} title={t("delete.title")}>
        <p>{t("delete.intro")}</p>
        <Button variant="secondary" onClick={() => void clearEverything()}>{t("footer.clear")}</Button>
      </Section>
    </div>
  );
}
