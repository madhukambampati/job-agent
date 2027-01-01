import { beginToolOperation } from "@platform/core";
import { useEffect, useRef, useState } from "react";
import { Button, Field, inputClass, OutputFile, useToolText } from "@platform/ui";
import { encodeWav } from "./engine";
import { audioContext, toAudioBuffer } from "./browser";
import { noise, noteOf, tone, type Noise, type Wave } from "./tones";

/** A steady tone, or background noise, to play or save as WAV. */
export default function ToneGenerator({ mode }: { mode: "tone" | "noise" }) {
  const tx = useToolText();
  const [wave, setWave] = useState<Wave>("sine"), [hz, setHz] = useState("440"), [kind, setKind] = useState<Noise>("pink"), [volume, setVolume] = useState(20), [seconds, setSeconds] = useState(mode === "tone" ? "5" : "60");
  const [playing, setPlaying] = useState(false), [file, setFile] = useState<Blob | null>(null), [error, setError] = useState("");
  const live = useRef<{ gain: GainNode; stop: () => void; osc?: OscillatorNode }>(null);
  const f = Number(hz), ok = mode === "noise" || (f >= 20 && f <= 20000), length = Number(seconds), lengthOk = length >= 1 && length <= 600;
  const stop = () => { live.current?.stop(); live.current = null; setPlaying(false); };
  useEffect(() => () => live.current?.stop(), []);
  useEffect(() => { const l = live.current; if (!l) return; l.gain.gain.setTargetAtTime(volume / 100, l.gain.context.currentTime, 0.03); if (l.osc && ok) { l.osc.frequency.setTargetAtTime(f, l.gain.context.currentTime, 0.01); l.osc.type = wave; } }, [volume, f, ok, wave]);
  const play = async () => {
    try {
      const ctx = audioContext(); await ctx.resume(); const gain = ctx.createGain(); gain.gain.value = 0; gain.connect(ctx.destination); gain.gain.setTargetAtTime(volume / 100, ctx.currentTime, 0.05);
      let node: OscillatorNode | AudioBufferSourceNode, osc: OscillatorNode | undefined;
      if (mode === "tone") { osc = ctx.createOscillator(); osc.type = wave; osc.frequency.value = f; node = osc; } else { const b = ctx.createBufferSource(); b.buffer = toAudioBuffer(ctx, noise(kind, 10, 1)); b.loop = true; node = b; }
      node.connect(gain); node.start();
      live.current = { gain, osc, stop: () => { gain.gain.setTargetAtTime(0, ctx.currentTime, 0.03); node.stop(ctx.currentTime + 0.2); node.onended = () => gain.disconnect(); } }; setPlaying(true);
    } catch { setError(tx("Sound could not start in this browser.")); }
  };
  const makeWav = () => {
    if (!ok || !lengthOk) return;
    const operation = beginToolOperation();
    try {
      const track = mode === "tone" ? tone(wave, f, length, volume / 100) : noise(kind, length, volume / 100);
      const blob = new Blob([encodeWav(track) as BlobPart], { type: "audio/wav" });
      setFile(blob);
      if (blob.size > 44) operation.success(); // PCM samples after the WAV header
      else operation.failure();
    } catch (e) {
      operation.failure();
      throw e;
    }
  };
  const clear = () => setFile(null), note = mode === "tone" && ok ? noteOf(f) : null;
  return <div className="space-y-4">
    <form className="grid gap-3 rounded-2xl border bg-card p-4 sm:grid-cols-2" onSubmit={e => { e.preventDefault(); makeWav(); }}>
      {mode === "tone" ? <>
        <Field label={tx("Frequency (Hz)")} hint={note ? `${tx("Nearest note")}: ${note.name}${note.cents ? ` (${note.cents > 0 ? "+" : ""}${note.cents} cents)` : ""}` : undefined} error={ok ? undefined : tx("Enter 20 to 20,000 Hz.")}>{p => <input {...p} inputMode="decimal" className={inputClass} value={hz} onChange={e => { clear(); setHz(e.target.value); }} />}</Field>
        <Field label={tx("Shape")}>{p => <select {...p} className={inputClass} value={wave} onChange={e => { clear(); setWave(e.target.value as Wave); }}><option value="sine">{tx("Smooth (sine)")}</option><option value="triangle">{tx("Triangle")}</option><option value="square">{tx("Square")}</option><option value="sawtooth">{tx("Sawtooth")}</option></select>}</Field>
      </> : <Field label={tx("Sound")}>{p => <select {...p} disabled={playing} className={inputClass} value={kind} onChange={e => { clear(); setKind(e.target.value as Noise); }}><option value="pink">{tx("Pink: like steady rain")}</option><option value="brown">{tx("Brown: deep, like a waterfall")}</option><option value="white">{tx("White: like a fan or radio hiss")}</option></select>}</Field>}
      <Field label={`${tx("Volume")}: ${volume}%`}>{p => <input {...p} type="range" min={1} max={100} value={volume} onChange={e => { clear(); setVolume(Number(e.target.value)); }} className="w-full accent-[var(--primary)]" />}</Field>
      <Field label={tx("Length of the file (seconds)")} error={lengthOk ? undefined : tx("Enter 1 to 600 seconds.")}>{p => <input {...p} inputMode="numeric" className={inputClass} value={seconds} onChange={e => { clear(); setSeconds(e.target.value); }} />}</Field>
      <div className="flex flex-wrap gap-2 sm:col-span-2"><Button variant="primary" disabled={!playing && !ok} aria-pressed={playing} onClick={() => playing ? stop() : void play()}>{playing ? tx("Stop") : tx("Play")}</Button><Button type="submit" disabled={!ok || !lengthOk}>{tx("Make WAV file")}</Button></div>
      <p className="text-sm text-muted-foreground sm:col-span-2">{tx("Start quietly, above all with headphones. Loud or long sound can harm hearing.")}</p>
      {error && <p role="alert" className="text-sm font-medium text-destructive">{error}</p>}
    </form>
    {file && <OutputFile name={mode === "tone" ? `tone-${f}hz.wav` : `${kind}-noise.wav`} blob={file} />}
  </div>;
}
