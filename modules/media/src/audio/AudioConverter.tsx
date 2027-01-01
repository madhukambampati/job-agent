import { beginToolOperation } from "@platform/core";
import { MediaPreview } from "../MediaPreview";
import { useEffect, useMemo, useRef, useState } from "react";
import { Button, CompressionResult, Field, focusResult, OutputFile } from "@platform/ui";
import { FilePicker, makeZip } from "@platform/image-tools/ui";
import { AudioError, duration, findSilences, normalize, resample, slice, toChannels, type Audio } from "./engine";
import { AUDIO_ACCEPT, baseName, decodeFile, download, exportAudio, extensionFor, formatTime, opusSupported, type ExportFormat } from "./browser";
import { mp3Rate } from "./mp3";

interface Result { name: string; blob: Blob; info: string; original?: File }

function CompressedAudio({ result }: { result: Result }) {
  const file = useMemo(() => new File([result.blob], result.name, { type: result.blob.type }), [result]);
  return <CompressionResult original={result.original!} processed={file} quality={`${result.info}. Opus is lossy; review the sound before downloading.`}><AudioPreview blob={result.blob} label={`Play ${result.name}`} /></CompressionResult>;
}
type Rate = "keep" | "48000" | "44100" | "22050" | "16000";
type Channels = "keep" | "1" | "2";

const selectClass = "w-full rounded-lg border bg-background px-3 py-2 text-sm";

/** Removes silence at the very start and end only. */
export function trimEnds(a: Audio, thresholdDb = -50): Audio {
  const s = findSilences(a, thresholdDb, 0.05, 0.01);
  const d = duration(a);
  let from = 0, to = d;
  const first = s[0], last = s.at(-1);
  if (first && first[0] <= 0.011) from = Math.max(0, first[1] - 0.05);
  if (last && last[1] >= d - 0.011) to = Math.min(d, last[0] + 0.05);
  return to - from > 0.05 && (from > 0 || to < d) ? slice(a, from, to) : a;
}

export default function AudioConverter({ to = "pcm16" }: { to?: ExportFormat }) {
  const [files, setFiles] = useState<File[]>([]);
  const [format, setFormat] = useState<ExportFormat>(to);
  const [kbps, setKbps] = useState(192);
  const [rate, setRate] = useState<Rate>("keep");
  const [channels, setChannels] = useState<Channels>("keep");
  const [norm, setNorm] = useState(false);
  const [trim, setTrim] = useState(false);
  const [canOpus, setCanOpus] = useState(false);
  const [busy, setBusy] = useState("");
  const [results, setResults] = useState<Result[]>([]);
  const resultHeading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { if (results.length && !results[0]?.original) focusResult(resultHeading.current); }, [results]);
  const [errors, setErrors] = useState<string[]>([]);
  useEffect(() => { void opusSupported().then(setCanOpus); }, []);

  const run = async () => {
    const operation = beginToolOperation();
    setResults([]); setErrors([]);
    const out: Result[] = [], errs: string[] = [], used = new Set<string>();
    for (const [i, f] of files.entries()) {
      setBusy(`Converting ${i + 1} of ${files.length}: ${f.name}`);
      try {
        let a = await decodeFile(f);
        if (channels !== "keep") a = toChannels(a, Number(channels) as 1 | 2);
        if (format !== "opus" && rate !== "keep" && Number(rate) !== a.sampleRate) a = resample(a, Number(rate));
        if (trim) a = trimEnds(a);
        if (norm) a = normalize(a, -1);
        const label = `Converting ${i + 1} of ${files.length}: ${f.name}`;
        const blob = await exportAudio(a, format, p => setBusy(`${label} (${Math.round(p * 100)}%)`), kbps);
        let name = `${baseName(f.name)}.${extensionFor(format)}`;
        for (let n = 2; used.has(name); n++) name = `${baseName(f.name)}-${n}.${extensionFor(format)}`;
        used.add(name);
        out.push({ name, blob, info: `${formatTime(duration(a))} · ${format === "opus" ? 48000 : format === "mp3" ? mp3Rate(a.sampleRate) : a.sampleRate} Hz · ${a.channels.length === 1 ? "mono" : "stereo"} · ${f.size.toLocaleString()} → ${blob.size.toLocaleString()} bytes`, ...(format === "opus" ? { original: f } : {}) });
      } catch (e) {
        errs.push(e instanceof AudioError ? e.message : `${f.name} couldn't be converted.`);
      }
    }
    setResults(out); setErrors(errs); setBusy("");
    if (files.length && out.length === files.length && out.every(result => result.blob.size > 0)) operation.success();
    else if (files.length) operation.failure();
  };

  return (
    <div className="space-y-5">
      <FilePicker accept={AUDIO_ACCEPT} label="Choose audio files" hint="WAV, MP3, M4A/AAC, Ogg, Opus, FLAC or WebM audio, up to 1 GB each." onFiles={(f) => { setFiles((old) => [...old, ...f].slice(0, 50)); setResults([]); }} disabled={!!busy} />
      {files.length > 0 && (
        <div className="space-y-2">
          <div className="flex items-center justify-between"><h2 className="text-sm font-semibold">{files.length} file{files.length > 1 ? "s" : ""} chosen</h2><Button variant="ghost" onClick={() => { setFiles([]); setResults([]); setErrors([]); }} disabled={!!busy}>Clear</Button></div>
          <ul className="divide-y rounded-lg border text-sm">{files.map((f, i) => <li key={i} className="truncate px-3 py-1.5">{f.name}</li>)}</ul>
        </div>
      )}
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Convert to">
          {(f) => (
            <select {...f} value={format} onChange={(e) => setFormat(e.target.value as ExportFormat)} className={selectClass}>
              <option value="pcm16">WAV, 16-bit</option>
              <option value="pcm24">WAV, 24-bit</option>
              <option value="float32">WAV, 32-bit float</option>
              <option value="mp3">MP3 (.mp3)</option>
              <option value="opus" disabled={!canOpus}>Opus (.opus), 128 kbps{canOpus ? "" : " – not supported here"}</option>
            </select>
          )}
        </Field>
        {format === "mp3" && <Field label="MP3 quality" hint="Higher sounds better and makes a larger file.">
          {(f) => (
            <select {...f} value={kbps} onChange={(e) => setKbps(Number(e.target.value))} className={selectClass}>
              <option value={96}>96 kbps (speech, small)</option>
              <option value={128}>128 kbps</option>
              <option value={192}>192 kbps (good for music)</option>
              <option value={320}>320 kbps (largest)</option>
            </select>
          )}
        </Field>}
        <Field label="Sample rate" hint={format === "opus" ? "Opus always uses 48 kHz." : undefined}>
          {(f) => (
            <select {...f} value={rate} onChange={(e) => setRate(e.target.value as Rate)} disabled={format === "opus"} className={selectClass}>
              <option value="keep">Keep original</option>
              <option value="48000">48 kHz (video)</option>
              <option value="44100">44.1 kHz (CD)</option>
              <option value="22050">22.05 kHz</option>
              <option value="16000">16 kHz (speech)</option>
            </select>
          )}
        </Field>
        <Field label="Channels">
          {(f) => (
            <select {...f} value={channels} onChange={(e) => setChannels(e.target.value as Channels)} className={selectClass}>
              <option value="keep">Keep original</option>
              <option value="1">Mono</option>
              <option value="2">Stereo</option>
            </select>
          )}
        </Field>
      </div>
      <div className="flex flex-wrap gap-4 text-sm">
        <label className="flex items-center gap-2"><input type="checkbox" checked={norm} onChange={(e) => setNorm(e.target.checked)} /> Normalize volume to −1 dB</label>
        <label className="flex items-center gap-2"><input type="checkbox" checked={trim} onChange={(e) => setTrim(e.target.checked)} /> Trim silence at the start and end</label>
      </div>
      <Button variant="primary" disabled={!files.length || !!busy} onClick={() => void run()}>Convert {files.length > 1 ? `${files.length} files` : ""}</Button>
      <div aria-live="polite" className="space-y-2 text-sm">
        {busy && <p className="text-muted-foreground">{busy}</p>}
        {errors.map((e, i) => <p key={i} role="alert" className="font-medium text-destructive">{e}</p>)}
      </div>
      {results.length > 0 && (
        <section className="space-y-2" aria-label="Converted files">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 ref={resultHeading} tabIndex={-1} className="font-semibold outline-none focus-visible:ring-2 focus-visible:ring-primary">Ready: {results.length} file{results.length > 1 ? "s" : ""}</h2>
            {results.length > 1 && <Button onClick={async () => download(await makeZip(results.map(r => r.original && r.blob.size >= r.original.size ? { ...r, blob: r.original, name: r.original.name } : r)), "converted-audio.zip")}>Download all (ZIP)</Button>}
          </div>
          <ul className="divide-y rounded-lg border">
            {results.map((r) => (
              <li key={r.name} className="flex flex-wrap items-center gap-3 px-3 py-2 text-sm">
                {r.original ? <div className="w-full"><CompressedAudio result={r} /></div> : <div className="w-full"><OutputFile name={r.name} blob={r.blob} note={r.info}><AudioPreview blob={r.blob} label={`Play ${r.name}`} /></OutputFile></div>}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

export function AudioPreview({ blob, label }: { blob: Blob; label: string }) {
  const [url, setUrl] = useState("");
  useEffect(() => { const u = URL.createObjectURL(blob); setUrl(u); return () => URL.revokeObjectURL(u); }, [blob]);
  return url ? <MediaPreview kind="audio" src={url} label={label} className="h-9 max-w-full" /> : null;
}
