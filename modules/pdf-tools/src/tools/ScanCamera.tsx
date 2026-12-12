import { useCallback, useEffect, useRef, useState } from "react";
import { Button, useToolText } from "@platform/ui";
import { canvasToBlob } from "../browser/pdfjs";

/** Permission starts only on an explicit camera action. No audio or video is recorded. */
export function ScanCamera({ disabled, onCapture }: { disabled: boolean; onCapture: (f: File) => void }) {
  const tx = useToolText();
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const token = useRef(0);
  const [state, setState] = useState<"off" | "asking" | "live" | "failed" | "capturing">("off");

  const release = useCallback(() => {
    ++token.current;
    stream.current?.getTracks().forEach(t => t.stop());
    stream.current = null;
    if (video.current) video.current.srcObject = null;
  }, []);
  const stop = useCallback((failed = false) => {
    release();
    setState(failed ? "failed" : "off");
  }, [release]);
  useEffect(() => {
    const hide = () => { if (document.hidden) stop(); };
    const close = () => stop();
    document.addEventListener("visibilitychange", hide);
    window.addEventListener("pagehide", close);
    return () => {
      document.removeEventListener("visibilitychange", hide);
      window.removeEventListener("pagehide", close);
      release();
    };
  }, [stop, release]);
  useEffect(() => { if (disabled) stop(); }, [disabled, stop]);

  async function open() {
    const id = ++token.current;
    setState("asking");
    try {
      const s = await navigator.mediaDevices.getUserMedia({
        audio: false, video: { facingMode: { ideal: "environment" }, width: { ideal: 2400 }, height: { ideal: 1800 } },
      });
      if (id !== token.current || !video.current) { s.getTracks().forEach(t => t.stop()); return; }
      stream.current = s;
      for (const t of s.getTracks()) t.onended = () => { if (token.current === id) stop(true); };
      video.current.srcObject = s;
      await video.current.play();
      if (token.current === id) setState("live");
    } catch { if (token.current === id) stop(true); }
  }

  async function capture() {
    const el = video.current, id = token.current;
    if (!el || state !== "live") return;
    setState("capturing");
    try {
      if (!el.videoWidth || !el.videoHeight) throw new Error();
      const ratio = Math.min(1, 2400 / Math.max(el.videoWidth, el.videoHeight));
      const c = document.createElement("canvas");
      c.width = Math.max(1, Math.round(el.videoWidth * ratio));
      c.height = Math.max(1, Math.round(el.videoHeight * ratio));
      c.getContext("2d")!.drawImage(el,0,0,c.width,c.height);
      const blob = await canvasToBlob(c, "image/png");
      if (token.current !== id) return;
      stop();
      onCapture(new File([blob], "scan.png", {type:"image/png"}));
    } catch { if (token.current === id) stop(true); }
  }
  return <div className="space-y-3">
    <video ref={video} playsInline muted aria-label={tx("Camera preview")} hidden={state !== "live" && state !== "capturing"} className="max-h-96 w-full rounded-xl bg-black object-contain" />
    {state === "off" || state === "failed" ?
      <Button onClick={open} disabled={disabled}>{tx("Open camera")}</Button> :
      <div className="flex flex-wrap gap-2">
        <Button variant="primary" onClick={capture} disabled={state !== "live" || disabled}>{tx("Capture page")}</Button>
        <Button onClick={() => stop()}>{tx("Close camera")}</Button>
      </div>}
    {state === "failed" && <p role="alert" className="text-sm text-destructive">{tx("Camera unavailable. Allow camera access or choose a photo instead.")}</p>}
    {state === "asking" && <p role="status">{tx("Waiting for camera permission…")}</p>}
  </div>;
}
