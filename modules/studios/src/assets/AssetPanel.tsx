import { beginToolOperation } from "@platform/core";
import { useToolText } from "@platform/ui";
import { useEffect, useState } from "react";
import { Button, Field, inputClass } from "@platform/ui";
import { FilePicker } from "@platform/image-tools/ui";
import { importImage } from "../browser";
import { addAsset, clearAssets, duplicateAsset, ensureLoaded, MAX_ASSETS, removeAsset, renameAsset, searchAssets, setRemember, useAssets, type Asset } from "./library";
import { studioNote, useStudioStatus, type StudioNote } from "../locale";
import { useLocale } from "@platform/i18n/react";

/** Adds files to the shared library; returns the new assets. */
export async function addFiles(files: File[]): Promise<{ added: Asset[]; errors: string[]; errorNotes: StudioNote[] }> {
  const added: Asset[] = [], errors: string[] = [], errorNotes: StudioNote[] = [];
  for (const f of files) {
    try {
      const im = await importImage(f);
      added.push(addAsset({ name: im.name, dataUrl: im.dataUrl, width: im.width, height: im.height }));
    } catch (e) {
      errors.push(e instanceof Error ? e.message : `${f.name} couldn't be read.`);
      errorNotes.push(e instanceof Error ? studioNote(e.message) : studioNote("{name} couldn't be read.", { name: f.name }));
    }
  }
  return { added, errors, errorNotes };
}

export function RememberAssets() {
  const tx = useToolText();
  const { locale } = useLocale();
  const { remember, persistent, saved, cleared } = useAssets();
  return (
    <label lang={locale} dir={locale === "ar" ? "rtl" : "ltr"} className="flex items-start gap-2 text-sm">
      <input type="checkbox" className="mt-1 accent-[var(--primary)]" checked={remember} onChange={(e) => void setRemember(e.target.checked)} />
      <span>
        {tx("Keep my asset library on this device")}
        <span className="block text-xs text-muted-foreground">
          {tx("Off by default: images then last only until you close or reload the page. Turning it off deletes the saved copy. Nothing is uploaded.")}
          {remember && !persistent ? tx(" This browser can't save right now (private mode?), so images last only for this visit.") : ""}
        </span>
        {remember && saved && <span className="block text-xs font-medium text-emerald-800 dark:text-emerald-400">{tx("Saved on this device.")}</span>}
        {!remember && cleared && <span className="block text-xs font-medium">{tx("The saved copy was deleted from this device.")}</span>}
      </span>
    </label>
  );
}

/**
 * The library as a panel: add images, pick one (`onPick`), remove. `pickLabel` names the action,
 * e.g. "Place on page".
 */
export function AssetPanel({ standalone = false, onPick, pickLabel = "Use", compact = false }: { standalone?: boolean; onPick?: (a: Asset) => void; pickLabel?: string; compact?: boolean }) {
  const tx = useToolText();
  const { locale } = useLocale();
  const { assets, error } = useAssets();
  const [msg, setMsg] = useStudioStatus();
  const [busy, setBusy] = useState(false);
  const [query, setQuery] = useState("");
  const [renaming, setRenaming] = useState<{ id: string; name: string } | null>(null);
  useEffect(() => { void ensureLoaded(); }, []);
  const shown = searchAssets(assets, query);
  const saveName = () => {
    if (!renaming) return;
    const name = renaming.name.trim();
    if (name) { renameAsset(renaming.id, name); setMsg("Renamed to {name}.", { name }); }
    setRenaming(null);
  };
  const duplicate = (a: Asset) => {
    try { const c = duplicateAsset(a.id); if (c) setMsg("Added {name}.", { name: c.name }); } catch (e) { setMsg(e instanceof Error ? e.message : "That image couldn't be copied."); }
  };

  const add = async (files: File[]) => {
    setBusy(true);
    setMsg("");
    const operation = standalone ? beginToolOperation() : undefined;
    const r = await addFiles(files);
    if (r.errors.length) operation?.failure();
    else if (r.added.length && r.added.length === files.length) operation?.success();
    setBusy(false);
    setMsg([...(r.added.length ? [studioNote(r.added.length === 1 ? "Added {count} image to the library." : "Added {count} images to the library.", { count: r.added.length })] : []), ...r.errorNotes]);
  };

  return (
    <section lang={locale} dir={locale === "ar" ? "rtl" : "ltr"} aria-label={tx("Asset library")} className="space-y-3">
      <FilePicker label={busy ? tx("Adding…") : tx("Add images to the library")} hint={tx("JPG, PNG, WebP, AVIF, HEIC, TIFF, BMP, GIF or SVG. Large images are reduced to 4096 px on the longest side.")} onFiles={add} disabled={busy} />
      <p role="note" className="text-xs text-muted-foreground">{tx("Animated inputs are edited as a still image; animation is not preserved.")}</p>
      <p role="status" className="text-sm">{msg}</p>
      {error && <p role="alert" className="text-sm text-destructive">{tx(error)}</p>}
      {assets.length > 1 && (
        <Field label={tx("Search the library")} className={compact ? "" : "max-w-sm"}>
          {(p) => <input {...p} type="search" className={inputClass} value={query} onChange={(e) => setQuery(e.target.value)} placeholder={tx("Image name")} />}
        </Field>
      )}
      {assets.length === 0 ? (
        <p className="text-sm text-muted-foreground">{tx("No images yet.")}</p>
      ) : shown.length === 0 ? (
        <p className="text-sm text-muted-foreground">{tx("No image names match “{query}”.", { query })}</p>
      ) : (
        <ul aria-label={tx("Library images")} className={`grid gap-2 ${compact ? "grid-cols-2" : "grid-cols-2 sm:grid-cols-4"}`}>
          {shown.map((a) => (
            <li key={a.id} className="rounded-lg border p-2 text-xs">
              <img src={a.dataUrl} alt={a.name} className="aspect-square w-full rounded object-contain bg-[repeating-conic-gradient(#e5e7eb_0_25%,#fff_0_50%)] bg-[length:16px_16px]" />
              {renaming?.id === a.id ? (
                <form className="mt-1 space-y-1" onSubmit={(e) => { e.preventDefault(); saveName(); }}>
                  <label className="block">
                    <span className="sr-only">{tx("New name for {name}", { name: a.name })}</span>
                    <input autoFocus className={`${inputClass} !py-1 text-xs`} value={renaming.name} maxLength={100} onChange={(e) => setRenaming({ id: a.id, name: e.target.value })} onKeyDown={(e) => { if (e.key === "Escape") setRenaming(null); }} />
                  </label>
                  <div className="flex gap-1">
                    <Button type="submit" className="!px-2 !py-1 text-xs" disabled={!renaming.name.trim()}>{tx("Save")}</Button>
                    <Button className="!px-2 !py-1 text-xs" onClick={() => setRenaming(null)}>{tx("Cancel")}</Button>
                  </div>
                </form>
              ) : (
                <p className="mt-1 truncate" title={a.name}>{a.name}</p>
              )}
              <p className="text-muted-foreground">{tx("{width} × {height} pixels", { width: a.width, height: a.height })}</p>
              <div className="mt-1 flex flex-wrap gap-1">
                {onPick && <Button className="!px-2 !py-1 text-xs" onClick={() => onPick(a)} aria-label={tx("{action}: {name}", { action: tx(pickLabel), name: a.name })}>{tx(pickLabel)}</Button>}
                <Button className="!px-2 !py-1 text-xs" onClick={() => setRenaming({ id: a.id, name: a.name })} aria-label={tx("Rename {name}", { name: a.name })}>{tx("Rename")}</Button>
                <Button className="!px-2 !py-1 text-xs" onClick={() => duplicate(a)} aria-label={tx("Duplicate {name}", { name: a.name })}>{tx("Duplicate")}</Button>
                <Button className="!px-2 !py-1 text-xs" onClick={() => removeAsset(a.id)} aria-label={tx("{action}: {name}", { action: tx("Remove"), name: a.name })}>{tx("Remove")}</Button>
              </div>
            </li>
          ))}
        </ul>
      )}
      <p className="text-xs text-muted-foreground">{tx("{count} of {max} images.", { count: assets.length, max: MAX_ASSETS })}</p>
      <RememberAssets />
    </section>
  );
}

export default function AssetLibraryPage() {
  const tx = useToolText();
  const { assets } = useAssets();
  return (
    <div className="space-y-4">
      <p className="text-sm">{tx("One place for the images you use in the Design Studio, Photo Studio and Collage Maker. Add them here or from any studio, and they're ready in the others.")}</p>
      <AssetPanel standalone />
      {assets.length > 0 && <Button onClick={() => { if (confirm(tx("Remove every image from the library?"))) void clearAssets(); }}>{tx("Remove all images")}</Button>}
    </div>
  );
}
