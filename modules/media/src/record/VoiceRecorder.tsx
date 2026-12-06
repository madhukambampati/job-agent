import { useId, useState } from "react";
import { Button, Field } from "@platform/ui";
import { AudioError, duration, normalize } from "../audio/engine";
import { decodeFile, download, exportAudio, formatTime } from "../audio/browser";
import { AudioPreview } from "../audio/AudioConverter";
import { openMicrophone, useStreamRecorder } from "./useRecorder";
import { ConsentNote, LevelMeter, MicSelect, RecordingBadge } from "./parts";

interface Take { id: number; blob: Blob; seconds: number; at: Date }

const extOf = (b: Blob) => (b.type.includes("ogg") ? "ogg" : b.type.includes("mp4") ? "m4a" : "webm");

export default function VoiceRecorder() {
  const r = useStreamRecorder("audio");
  const [mic, setMic] = useState("");
  const [takes, setTakes] = useState<Take[]>([]);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const id = useId();
  const recording = r.state === "recording" || r.state === "paused";

  const saveWav = async (t: Take) => {
    setBusy("Making a WAV file…"); setError("");
    try {
      const a = normalize(await decodeFile(t.blob), -1);
      download(await exportAudio(a, "pcm16"), `voice-${t.at.toISOString().slice(0, 19).replace(/[T:]/g, "-")}.wav`);
    } catch (e) { setError(e instanceof AudioError ? e.message : "The recording couldn't be converted."); }
    setBusy("");
  };

  return (
    <div className="space-y-5">
      <section className="space-y-4 rounded-xl border bg-card p-4" aria-labelledby={`${id}-h`}>
        <h2 id={`${id}-h`} className="font-semibold">New recording</h2>
        {r.state === "unsupported" ? <p className="text-sm text-muted-foreground">This browser can't record audio.</p> : (
          <>
            {!recording && <ConsentNote what="microphone" />}
            <Field label="Microphone" hint="Device names appear after you allow the microphone once.">{(f) => <MicSelect id={f.id} value={mic} onChange={setMic} disabled={recording} refreshKey={r.state} />}</Field>
            {recording && <div className="space-y-3"><RecordingBadge elapsed={r.elapsed} paused={r.state === "paused"} /><LevelMeter level={r.level} /></div>}
            <div className="flex flex-wrap gap-2">
              {!recording ? (
                <Button variant="primary" disabled={r.state === "asking"} onClick={async () => {
                  r.setState("asking");
                  try {
                    r.start(await openMicrophone(mic || undefined), async (b) => {
                      if (!b) return;
                      let seconds = 0;
                      try { seconds = duration(await decodeFile(b)); } catch { /* duration is informational */ }
                      setTakes((t) => [{ id: Date.now(), blob: b, seconds, at: new Date() }, ...t]);
                    });
                  } catch (e) { r.fail(e, "microphone"); }
                }}>{r.state === "asking" ? "Waiting for permission…" : "Start recording"}</Button>
              ) : (
                <>
                  <Button variant="primary" onClick={r.stop}>Stop</Button>
                  {r.state === "recording" ? <Button onClick={r.pause}>Pause</Button> : <Button onClick={r.resume}>Resume</Button>}
                </>
              )}
            </div>
            {r.error && <p role="alert" className="text-sm font-medium text-destructive">{r.error}</p>}
          </>
        )}
      </section>

      <div aria-live="polite" className="text-sm">
        {busy && <p className="text-muted-foreground">{busy}</p>}
        {error && <p role="alert" className="font-medium text-destructive">{error}</p>}
      </div>

      {takes.length > 0 && (
        <section className="space-y-2" aria-labelledby={`${id}-t`}>
          <h2 id={`${id}-t`} className="font-semibold">Your recordings (this tab only)</h2>
          <ul className="divide-y rounded-lg border">
            {takes.map((t, i) => (
              <li key={t.id} className="flex flex-wrap items-center gap-3 px-3 py-2 text-sm">
                <span className="min-w-0 flex-1"><span className="block font-medium">Recording {takes.length - i}</span><span className="text-xs text-muted-foreground">{t.at.toLocaleTimeString()}{t.seconds ? ` · ${formatTime(t.seconds)}` : ""}</span></span>
                <AudioPreview blob={t.blob} label={`Play recording ${takes.length - i}`} />
                <Button onClick={() => download(t.blob, `voice-${t.id}.${extOf(t.blob)}`)}>Download ({extOf(t.blob).toUpperCase()})</Button>
                <Button onClick={() => void saveWav(t)} disabled={!!busy}>Download WAV</Button>
                <Button variant="ghost" onClick={() => setTakes((all) => all.filter((x) => x.id !== t.id))} aria-label={`Delete recording ${takes.length - i}`}>Delete</Button>
              </li>
            ))}
          </ul>
          <p className="text-xs text-muted-foreground">Recordings are kept in memory and disappear when you close the tab. To edit one, download it and open it in the Audio &amp; Podcast Studio.</p>
        </section>
      )}
    </div>
  );
}
