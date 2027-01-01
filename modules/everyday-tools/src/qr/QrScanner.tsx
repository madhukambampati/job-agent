import { beginToolOperation } from "@platform/core";
import { useCallback, useEffect, useRef, useState } from "react";
import { Button, useToolText } from "@platform/ui";
import { FilePicker, checkDecodable, decodeImage, loadFile, render } from "@platform/image-tools/ui";
import { describe } from "./payload";

const read = async (c: HTMLCanvasElement) => { const { default: jsQR } = await import("jsqr"); const d = c.getContext("2d", { willReadFrequently: true })!.getImageData(0, 0, c.width, c.height); return jsQR(d.data, d.width, d.height)?.data; };

/** Reads QR codes from a picture or the camera. Frames are looked at and dropped; nothing opens by itself. */
export default function QrScanner() {
  const tx = useToolText();
  const [text, setText] = useState(""), [message, setMessage] = useState(""), [live, setLive] = useState(false);
  const video = useRef<HTMLVideoElement>(null), stream = useRef<MediaStream>(null), turn = useRef(0);
  const stop = useCallback(() => { turn.current++; stream.current?.getTracks().forEach(t => t.stop()); stream.current = null; if (video.current) video.current.srcObject = null; setLive(false); }, []);
  useEffect(() => { const hide = () => { if (document.hidden) stop(); }; document.addEventListener("visibilitychange", hide); return () => { document.removeEventListener("visibilitychange", hide); stop(); }; }, [stop]);

  const open = async () => {
    const operation = beginToolOperation();
    setText(""); setMessage(""); const id = ++turn.current;
    try {
      const s = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 } } });
      if (id !== turn.current || !video.current) { s.getTracks().forEach(t => t.stop()); return; }
      stream.current = s; video.current.srcObject = s; setLive(true); await video.current.play();
      const c = document.createElement("canvas");
      while (id === turn.current) {
        const v = video.current; if (!v) return;
        if (v.videoWidth) { const k = Math.min(1, 900 / Math.max(v.videoWidth, v.videoHeight)); c.width = v.videoWidth * k; c.height = v.videoHeight * k; c.getContext("2d", { willReadFrequently: true })!.drawImage(v, 0, 0, c.width, c.height); const found = await read(c); if (id !== turn.current) return; if (found) { setText(found); stop(); operation.success(); return; } }
        await new Promise(r => setTimeout(r, 150));
      }
    } catch { if (id === turn.current) { stop(); operation.failure(); setMessage(tx("The camera could not be opened. Allow it in your browser, or choose a picture.")); } }
  };
  const picture = async (files: File[]) => {
    if (!files[0]) return;
    stop(); setText(""); setMessage(tx("Working…"));
    const id = turn.current, operation = beginToolOperation();
    try {
      const f = await loadFile(files[0]); checkDecodable(f);
      let found: string | undefined;
      // Large photos can hide a code from the reader, so smaller copies are tried too.
      for (const size of [1000, 2000, 500]) { const d = await decodeImage(f), r = render(d, { resize: { mode: "fit", width: size, height: size } }); d.close(); const c = document.createElement("canvas"); c.width = r.canvas.width; c.height = r.canvas.height; const x = c.getContext("2d", { willReadFrequently: true })!; x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.drawImage(r.canvas, 0, 0); found = await read(c); if (found) break; }
      setText(found ?? ""); setMessage(found ? "" : tx("No QR code was found. Try a sharper picture with the whole code and its white edge."));
      if (id === turn.current) {
        if (found) operation.success();
        else operation.failure();
      }
    } catch (e) {
      if (id === turn.current) operation.failure();
      setMessage(e instanceof Error ? tx(e.message) : tx("This picture can't be opened. Use a JPG or PNG."));
    }
  };
  const about = text ? describe(text) : null;
  return <div className="space-y-4">
    <FilePicker multiple={false} label={tx("Choose a picture of the code")} onFiles={f => void picture(f)} disabled={live} />
    <section aria-label={tx("Camera")} className="space-y-3 rounded-2xl border bg-card p-4">
      <video ref={video} playsInline muted hidden={!live} aria-label={tx("Camera preview")} className="max-h-96 w-full rounded-xl bg-black object-contain" />
      {live ? <Button onClick={stop}>{tx("Close camera")}</Button> : <Button onClick={() => void open()}>{tx("Scan with the camera")}</Button>}
    </section>
    <p role="status" className="text-sm font-medium">{message}</p>
    {about && <section aria-label={tx("Result")} className="space-y-3 rounded-2xl border bg-card p-4">
      <h2 className="font-semibold">{tx(about.kind)}</h2>
      <p dir="auto" className="whitespace-pre-wrap break-all rounded-lg bg-muted p-3 font-mono text-sm">{text}</p>
      <div className="flex flex-wrap items-center gap-3"><Button variant="primary" onClick={() => void navigator.clipboard.writeText(text).then(() => setMessage(tx("Copied")), () => setMessage(tx("Your browser blocked copying. Select the text and copy it yourself.")))}>{tx("Copy")}</Button>
        {about.link && <a href={about.link} target="_blank" rel="noopener noreferrer nofollow" className="font-medium text-primary underline">{tx("Open {site}", { site: about.host! })}</a>}</div>
      {about.kind !== "Text" && <p className="text-sm text-muted-foreground">{tx("Check that you trust the sender before you open a link or pay.")}</p>}
    </section>}
  </div>;
}
