import { ToolLink } from "@/components/ToolLink";
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { availableTools, clearRecent, favourites, recentTools, rememberRecent, setRememberRecent, subscribeUsage, toggleFavourite, usageVersion } from "@platform/core";
import { getKV } from "@platform/storage";
import { Button } from "@platform/ui";
import { useT } from "@/i18n";
import { registry, usePageTitle } from "@/lib/site";
import { careerKitLive } from "@/lib/products";
import { clearEverything } from "@/lib/site-data";
import { groupStoredData, type DataGroup } from "@/lib/my-data";

export const Route = createFileRoute("/my-data")({ component: MyData });

const kb = (n: number) => (n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`);

function Section({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section aria-labelledby={id} className="space-y-3 rounded-2xl border bg-card p-5">
      <h2 id={id} className="text-lg font-semibold">{title}</h2>
      {children}
    </section>
  );
}

function Tools() {
  useSyncExternalStore(subscribeUsage, usageVersion, () => 0);
  const byId = useMemo(() => new Map(availableTools(registry).map((x) => [x.id, x])), []);
  const fav = favourites().flatMap((id) => byId.get(id) ?? []);
  const recent = recentTools().flatMap((id) => byId.get(id) ?? []);
  const remember = rememberRecent();
  return (
    <Section id="tools-heading" title="Favourite and recent tools">
      <p className="text-sm text-muted-foreground">Star a tool with the star next to its name. Only the tool's name is kept, never your files.</p>
      {fav.length ? (
        <ul className="flex flex-wrap gap-2">
          {fav.map((x) => (
            <li key={x.id} className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-sm">
              <ToolLink to={x.route} className="font-medium hover:underline">{x.name}</ToolLink>
              <button type="button" className="rounded px-1 text-muted-foreground hover:bg-muted" aria-label={`Remove ${x.name} from favourites`} onClick={() => toggleFavourite(x.id)}>✕</button>
            </li>
          ))}
        </ul>
      ) : <p className="text-sm">No favourites yet.</p>}
      <h3 className="pt-2 font-medium">Recently used</h3>
      <p className="text-sm">{recent.length ? recent.map((x) => x.name).join(", ") : "None in this tab."}</p>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={remember} onChange={(e) => setRememberRecent(e.target.checked)} />
        Remember recently used tools on this device (otherwise they are forgotten when this tab closes)
      </label>
      {recent.length > 0 && <Button onClick={clearRecent}>Clear recently used</Button>}
    </Section>
  );
}

function Stored() {
  const [groups, setGroups] = useState<DataGroup[] | null>(null);
  const [msg, setMsg] = useState("");
  const load = useCallback(async () => {
    const kv = await getKV();
    const local: [string, string][] = [];
    try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k !== null) local.push([k, localStorage.getItem(k) ?? ""]); } } catch { /* blocked */ }
    setGroups(groupStoredData(await kv.entries(), local));
  }, []);
  useEffect(() => { void load(); }, [load]);
  const remove = async (g: DataGroup) => {
    if (!window.confirm(`Delete "${g.label}" from this device? This can't be undone unless you have a backup.`)) return;
    const kv = await getKV();
    for (const it of g.items) {
      if (it.where === "device database") await kv.del(it.key);
      else try { localStorage.removeItem(it.key); } catch { /* blocked */ }
    }
    setMsg(`Deleted ${g.label}. Reload open tools to see the change.`);
    await load();
  };
  return (
    <Section id="stored-heading" title="Saved on this device">
      <p className="text-sm text-muted-foreground">Things are saved only when you ask (for example by ticking "remember" in a tool). Browsers can still delete site data when space runs low or when you clear your history, so keep a backup of anything important.</p>
      {groups === null ? <p className="text-sm">Reading…</p> : groups.length === 0 ? <p className="text-sm">Nothing is saved on this device.</p> : (
        <ul className="space-y-2">
          {groups.map((g) => (
            <li key={g.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3 text-sm">
              <div className="min-w-0 flex-1">
                <p className="font-medium">{g.label} <span className="font-normal text-muted-foreground">· about {kb(g.bytes)}</span></p>
                <p className="text-muted-foreground">{g.about}</p>
              </div>
              {g.route && (g.id !== "careers" || careerKitLive) && <Link to={g.route} className="rounded-lg border px-3 py-2 font-medium hover:bg-muted">Open</Link>}
              <Button onClick={() => void remove(g)}>Delete {g.label}</Button>
            </li>
          ))}
        </ul>
      )}
      <p className="text-sm" aria-live="polite">{msg}</p>
    </Section>
  );
}

function Space() {
  const [est, setEst] = useState<{ usage?: number; quota?: number } | null>(null);
  const [persisted, setPersisted] = useState<boolean | null>(null);
  useEffect(() => {
    void navigator.storage?.estimate?.().then(setEst).catch(() => {});
    void navigator.storage?.persisted?.().then(setPersisted).catch(() => {});
  }, []);
  return (
    <Section id="space-heading" title="Storage space">
      {est?.usage !== undefined ? <p className="text-sm">This site uses about {kb(est.usage)} of this browser's storage{est.quota ? `, out of about ${kb(est.quota)} it may use` : ""}. This includes the offline copy of the site and any downloaded AI models.</p> : <p className="text-sm">This browser doesn't report how much space is used.</p>}
      {persisted === false && (
        <div className="space-y-2 text-sm">
          <p>The browser may delete this site's data when space runs low. You can ask it to keep the data (the browser decides, and may ask you).</p>
          <Button onClick={() => void navigator.storage.persist().then(setPersisted)}>Ask the browser to keep this site's data</Button>
        </div>
      )}
      {persisted === true && <p className="text-sm">The browser has agreed to keep this site's data unless you clear it yourself.</p>}
      <p className="text-sm"><Link to="/ai-models" className="text-primary underline-offset-2 hover:underline">Manage downloaded AI models</Link></p>
    </Section>
  );
}

function MyData() {
  const t = useT();
  usePageTitle(t("mydata.title"));
  return (
    <div className="mx-auto max-w-4xl space-y-5 px-4 py-6 sm:px-6">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">{t("mydata.title")}</h1>
        <p lang="en" className="mt-1 text-sm text-muted-foreground">Everything here stays in this browser. Nothing is sent to a server, and there is no account.</p>
      </header>
      <div lang="en" className="space-y-5">
        <Tools />
        <Stored />
        <Space />
        <Section id="backup-heading" title="Backup, restore and deleting everything">
          <p className="text-sm">Download a backup file (optionally protected with a passphrase) or restore one in <Link to="/settings" className="text-primary underline underline-offset-2">Settings</Link>. Backups don't include downloaded AI models; they can be downloaded again.</p>
          <Button onClick={() => void clearEverything()}>Delete everything this site saved</Button>
        </Section>
      </div>
    </div>
  );
}
