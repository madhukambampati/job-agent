import { useEffect, useState } from "react";
import { Button } from "@platform/ui";
import { openPdf, pickPages, savePdf } from "../engine";
import { errorText, outName, pdfBlob, PdfFileList, PdfPicker, PdfResults, PageThumb, usePdfList } from "../components/pdf-list";
import { usePdfResults } from "../components/usePdfOutput";

interface Tile {
  index: number;
  rotate: number;
  removed: boolean;
}

/** Rotate, reorder and remove pages, with thumbnails. Removed pages are left out of the new file entirely. */
export default function OrganizePdf() {
  const list = usePdfList(false);
  const it = list.ready[0];
  const [tiles, setTiles] = useState<Tile[]>([]);
  const [busy, setBusy] = useState(false);
  const { results, error, beginExport } = usePdfResults([list.items, tiles]);

  useEffect(() => {
    setTiles(it?.pages ? Array.from({ length: it.pages }, (_, index) => ({ index, rotate: 0, removed: false })) : []);
  }, [it?.id, it?.pages]);

  const set = (i: number, patch: Partial<Tile>) => setTiles((t) => t.map((x, k) => (k === i ? { ...x, ...patch } : x)));
  const move = (i: number, d: number) => setTiles((t) => {
    const j = i + d;
    if (j < 0 || j >= t.length) return t;
    const a = [...t];
    [a[i], a[j]] = [a[j]!, a[i]!];
    return a;
  });
  const kept = tiles.filter((t) => !t.removed);
  const changed = tiles.some((t, i) => t.rotate || t.removed || t.index !== i);

  const save = async () => {
    if (!it) return;
    setBusy(true);
    const { setResults, setError } = beginExport();
    setResults([]);
    try {
      const src = await openPdf(it.bytes!, it.password);
      const bytes = await savePdf(await pickPages(src, kept.map((t) => ({ index: t.index, rotate: t.rotate }))));
      const removed = tiles.length - kept.length;
      setResults([{ name: outName(it.file.name, "-organized"), blob: pdfBlob(bytes), note: `${kept.length} pages${removed ? `, ${removed} removed` : ""}` }]);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <PdfPicker multiple={false} label="Choose a PDF" onFiles={list.add} disabled={busy} />
      <PdfFileList list={list} label="Chosen PDF" />
      {it?.view && tiles.length > 0 && (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <Button onClick={() => setTiles((t) => t.map((x) => ({ ...x, rotate: (x.rotate + 90) % 360 })))}>↻ Rotate all right</Button>
            <Button variant="ghost" onClick={() => setTiles(tiles.map((_, index) => ({ index, rotate: 0, removed: false })).sort((a, b) => a.index - b.index))}>Reset</Button>
            <Button variant="primary" disabled={busy || !kept.length || !changed} onClick={() => void save()}>{busy ? "Saving…" : `Save ${kept.length} page${kept.length === 1 ? "" : "s"}`}</Button>
            {!kept.length && <p className="text-sm font-medium text-destructive">Keep at least one page.</p>}
          </div>
          <ol className="grid grid-cols-[repeat(auto-fill,minmax(160px,1fr))] gap-3" aria-label="Pages">
            {tiles.map((t, i) => (
              <li key={t.index} className={`space-y-1 rounded-xl border p-2 text-center text-xs ${t.removed ? "opacity-50" : "bg-card"}`}>
                <div className="flex justify-center">
                  <PageThumb doc={it.view!} index={t.index} rotate={t.rotate} alt={`Page ${t.index + 1}${t.rotate ? `, turned ${t.rotate}°` : ""}`} />
                </div>
                <p className="font-medium">Page {t.index + 1}{t.removed ? " (removed)" : ""}</p>
                <div className="flex flex-wrap justify-center gap-1" role="group" aria-label={`Page ${t.index + 1}`}>
                  <Button variant="ghost" className="px-2 py-1" onClick={() => set(i, { rotate: (t.rotate + 270) % 360 })} aria-label={`Rotate page ${t.index + 1} left`}>↺</Button>
                  <Button variant="ghost" className="px-2 py-1" onClick={() => set(i, { rotate: (t.rotate + 90) % 360 })} aria-label={`Rotate page ${t.index + 1} right`}>↻</Button>
                  <Button variant="ghost" className="px-2 py-1" onClick={() => move(i, -1)} disabled={i === 0} aria-label={`Move page ${t.index + 1} earlier`}>←</Button>
                  <Button variant="ghost" className="px-2 py-1" onClick={() => move(i, 1)} disabled={i === tiles.length - 1} aria-label={`Move page ${t.index + 1} later`}>→</Button>
                  <Button variant="ghost" className="px-2 py-1" aria-pressed={t.removed} onClick={() => set(i, { removed: !t.removed })} aria-label={`${t.removed ? "Keep" : "Remove"} page ${t.index + 1}`}>{t.removed ? "↩" : "✕"}</Button>
                </div>
              </li>
            ))}
          </ol>
        </>
      )}
      <PdfResults busy={Boolean(busy)} onRestart={list.clear} results={results} zipName="organized.zip" error={error} />
    </div>
  );
}
