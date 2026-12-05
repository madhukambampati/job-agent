import { useEffect, useState } from "react";
import { Button } from "@platform/ui";
import { FilePicker } from "@platform/image-tools/ui";
import { importImage } from "../browser";
import { addAsset, clearAssets, ensureLoaded, MAX_ASSETS, removeAsset, setRemember, useAssets, type Asset } from "./library";

/** Adds files to the shared library; returns the new assets. */
export async function addFiles(files: File[]): Promise<{ added: Asset[]; errors: string[] }> {
  const added: Asset[] = [], errors: string[] = [];
  for (const f of files) {
    try {
      const im = await importImage(f);
      added.push(addAsset({ name: im.name, dataUrl: im.dataUrl, width: im.width, height: im.height }));
    } catch (e) {
      errors.push(e instanceof Error ? e.message : `${f.name} couldn't be read.`);
    }
  }
  return { added, errors };
}

export function RememberAssets() {
  const { remember, persistent, saved, cleared } = useAssets();
  return (
    <label className="flex items-start gap-2 text-sm">
      <input type="checkbox" className="mt-1" checked={remember} onChange={(e) => void setRemember(e.target.checked)} />
      <span>
        Keep my asset library on this device
        <span className="block text-xs text-muted-foreground">
          Off by default: images then last only until you close or reload the page. Turning it off deletes the saved copy. Nothing is uploaded.
          {remember && !persistent ? " This browser can't save right now (private mode?), so images last only for this visit." : ""}
        </span>
        {remember && saved && <span className="block text-xs font-medium text-emerald-800">Saved on this device.</span>}
        {!remember && cleared && <span className="block text-xs font-medium">The saved copy was deleted from this device.</span>}
      </span>
    </label>
  );
}

/**
 * The library as a panel: add images, pick one (`onPick`), remove. `pickLabel` names the action,
 * e.g. "Place on page".
 */
export function AssetPanel({ onPick, pickLabel = "Use", compact = false }: { onPick?: (a: Asset) => void; pickLabel?: string; compact?: boolean }) {
  const { assets, error } = useAssets();
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { void ensureLoaded(); }, []);

  const add = async (files: File[]) => {
    setBusy(true);
    setMsg("");
    const r = await addFiles(files);
    setBusy(false);
    setMsg([r.added.length ? `Added ${r.added.length} image${r.added.length === 1 ? "" : "s"} to the library.` : "", ...r.errors].filter(Boolean).join(" "));
  };

  return (
    <section aria-label="Asset library" className="space-y-3">
      <FilePicker label={busy ? "Adding…" : "Add images to the library"} hint="JPG, PNG, WebP, AVIF, HEIC, TIFF, BMP, GIF or SVG. Large images are reduced to 4096 px on the longest side." onFiles={add} disabled={busy} />
      <p role="status" className="text-sm">{msg}</p>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {assets.length === 0 ? (
        <p className="text-sm text-muted-foreground">No images yet.</p>
      ) : (
        <ul aria-label="Library images" className={`grid gap-2 ${compact ? "grid-cols-2" : "grid-cols-2 sm:grid-cols-4"}`}>
          {assets.map((a) => (
            <li key={a.id} className="rounded-lg border p-2 text-xs">
              <img src={a.dataUrl} alt={a.name} className="aspect-square w-full rounded object-contain bg-[repeating-conic-gradient(#e5e7eb_0_25%,#fff_0_50%)] bg-[length:16px_16px]" />
              <p className="mt-1 truncate" title={a.name}>{a.name}</p>
              <p className="text-muted-foreground">{a.width} × {a.height}</p>
              <div className="mt-1 flex flex-wrap gap-1">
                {onPick && <Button className="!px-2 !py-1 text-xs" onClick={() => onPick(a)} aria-label={`${pickLabel}: ${a.name}`}>{pickLabel}</Button>}
                <Button className="!px-2 !py-1 text-xs" onClick={() => removeAsset(a.id)} aria-label={`Remove ${a.name} from the library`}>Remove</Button>
              </div>
            </li>
          ))}
        </ul>
      )}
      <p className="text-xs text-muted-foreground">{assets.length} of {MAX_ASSETS} images.</p>
      <RememberAssets />
    </section>
  );
}

export default function AssetLibraryPage() {
  const { assets } = useAssets();
  return (
    <div className="space-y-4">
      <p className="text-sm">One place for the images you use in the Design Studio, Photo Studio and Collage Maker. Add them here or from any studio, and they're ready in the others.</p>
      <AssetPanel />
      {assets.length > 0 && <Button onClick={() => { if (confirm("Remove every image from the library?")) void clearAssets(); }}>Remove all images</Button>}
    </div>
  );
}
