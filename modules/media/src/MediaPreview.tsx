import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from "react";
import { Button, useToolText } from "@platform/ui";

type Props = {
  kind: "audio" | "video";
  src: string;
  label: string;
  className: string;
  videoRef?: RefObject<HTMLVideoElement | null>;
  frameStyle?: CSSProperties;
  children?: ReactNode;
};

// On high-density Mac displays, WebKit can fail to load its native player
// artwork even for empty controls. Keep the platform player everywhere else.
function needsInlineControls() {
  return typeof window !== "undefined" && window.devicePixelRatio > 2 &&
    navigator.platform.startsWith("Mac") && "webkitSupportsPresentationMode" in HTMLVideoElement.prototype;
}

export function MediaPreview({ kind, src, label, className, videoRef, frameStyle, children }: Props) {
  const audio = useRef<HTMLAudioElement>(null);
  const localVideo = useRef<HTMLVideoElement>(null);
  const video = videoRef ?? localVideo;
  const [inline] = useState(needsInlineControls);
  const host = useRef<HTMLDivElement>(null);
  const media = kind === "audio" ? audio : video;
  // Removing a player does not cancel a queued request for its blob. Stop
  // source selection before the owner revokes that URL in effect cleanup.
  useLayoutEffect(() => {
    const player = media.current;
    if (!player || !src.startsWith("blob:")) return;
    if (!player.hasAttribute("src")) player.src = src; // Strict Mode effect replay
    return () => {
      if (player.getAttribute("src") !== src) return;
      player.removeAttribute("src");
      player.load();
    };
  }, [media, src]);
  const element = kind === "audio"
    ? <audio ref={audio} controls={!inline} src={src} aria-label={inline ? undefined : label} className={className} preload="metadata" />
    : <video ref={video} controls={!inline} src={src} aria-label={label} className={className} playsInline preload="metadata" />;
  const preview = frameStyle
    ? <div className="relative mx-auto max-h-[60vh] max-w-full overflow-hidden rounded-xl bg-black" style={frameStyle}>{element}{children}</div>
    : element;
  if (!inline) return preview;
  return (
    <div ref={host} className="min-w-0 w-full space-y-1 rounded-xl bg-card text-foreground" role="group" aria-label={kind === "audio" ? label : undefined}>
      {preview}
      <PlaybackControls key={src} host={host} media={media} video={kind === "video"} />
    </div>
  );
}

const clock = (time: number) => Math.floor(time / 60) + ":" + String(Math.floor(time % 60)).padStart(2, "0");

function PlaybackControls({ media, video, host }: {
  media: RefObject<HTMLMediaElement | null>;
  video: boolean;
  host: RefObject<HTMLDivElement | null>;
}) {
  const tx = useToolText();
  const [state, setState] = useState({ playing: false, time: 0, duration: 0, muted: false, volume: 1, rate: 1 });
  const [error, setError] = useState("");
  useEffect(() => {
    const el = media.current!;
    const sync = () => {
      setState({
        playing: !el.paused && !el.ended, time: el.currentTime,
        duration: Number.isFinite(el.duration) ? el.duration : 0,
        muted: el.muted, volume: el.volume, rate: el.playbackRate,
      });
      if (el.error) setError("This browser could not play the preview.");
      else if (!el.paused) setError("");
    };
    const events = ["play", "pause", "ended", "timeupdate", "seeking", "seeked", "durationchange", "loadedmetadata", "volumechange", "ratechange", "error"];
    events.forEach(name => el.addEventListener(name, sync));
    sync();
    return () => events.forEach(name => el.removeEventListener(name, sync));
  }, [media]);

  const toggle = () => {
    const el = media.current!;
    if (!el.paused) el.pause();
    else void el.play().catch(() => setError("This browser could not play the preview."));
  };

  const seek = (time: number) => {
    media.current!.currentTime = time;
    setState(previous => ({ ...previous, time }));
  };
  return <div className="flex min-w-0 flex-wrap items-center gap-2 rounded-lg border px-2 py-1 text-sm">
    <Button variant="primary" onClick={toggle}>{state.playing ? tx("Pause") : tx("Play")}</Button>
    <input type="range" aria-label={tx("Playback position")} className="h-11 min-w-16 flex-1"
      min={0} max={state.duration} step="any" disabled={!state.duration}
      value={Math.min(state.time, state.duration)} aria-valuetext={clock(state.time) + " / " + clock(state.duration)}
      onChange={e => seek(e.currentTarget.valueAsNumber)}
      onKeyDown={e => {
        if (e.key !== "Home" && e.key !== "End") return;
        e.preventDefault();
        seek(e.key === "Home" ? 0 : state.duration);
      }} />
    <span dir="ltr" className="tabular-nums">{clock(state.time)} / {clock(state.duration)}</span>
    <Button onClick={() => {
      const el = media.current!;
      if (el.volume === 0) { el.volume = 1; el.muted = false; }
      else el.muted = !el.muted;
    }}>{state.muted || !state.volume ? tx("Unmute") : tx("Mute")}</Button>
    <input type="range" aria-label={tx("Volume")} className="h-11 w-20" min={0} max={1} step={0.05}
      value={state.muted ? 0 : state.volume} aria-valuetext={Math.round(state.muted ? 0 : state.volume * 100) + "%"}
      onChange={e => { media.current!.volume = e.currentTarget.valueAsNumber; media.current!.muted = false; }} />
    <select aria-label={tx("Playback speed")} className="min-h-11 rounded-lg border bg-card px-2" value={state.rate}
      onChange={e => { media.current!.playbackRate = Number(e.currentTarget.value); }}>
      {[0.5, 0.75, 1, 1.25, 1.5, 2].map(speed => <option key={speed} value={speed}>{speed}×</option>)}
    </select>
    {video && document.fullscreenEnabled && <Button onClick={() => {
      void (document.fullscreenElement ? document.exitFullscreen() : host.current!.requestFullscreen())
        .catch(() => setError("Fullscreen is unavailable."));
    }}>{tx("Toggle fullscreen")}</Button>}
    {error && <p role="alert" className="w-full text-destructive">{tx(error)}</p>}
  </div>;
}
