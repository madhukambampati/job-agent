import { chromaKey } from "../engine/chroma";
import { captionAt } from "../engine/timing";
import { fitSize, filterString, type DrawOp } from "../engine/timing";
import { wrapText } from "../engine/captions";
import type { TextStyle, VProject } from "../engine/project";

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
export interface FrameImage { source: CanvasImageSource; width: number; height: number }

export const FONTS: Record<TextStyle["font"], string> = {
  sans: "system-ui, -apple-system, 'Segoe UI', Roboto, 'Noto Sans', 'Noto Sans Telugu', 'Noto Sans Devanagari', Arial, sans-serif",
  serif: "Georgia, 'Times New Roman', 'Noto Serif', serif",
  mono: "ui-monospace, 'SFMono-Regular', Menlo, Consolas, monospace",
  rounded: "ui-rounded, 'SF Pro Rounded', 'Nunito', 'Arial Rounded MT Bold', system-ui, sans-serif",
};

let scratch: OffscreenCanvas | HTMLCanvasElement | null = null;
function scratchCanvas(w: number, h: number) {
  if (!scratch) scratch = typeof OffscreenCanvas !== "undefined" ? new OffscreenCanvas(w, h) : document.createElement("canvas");
  if (scratch.width !== w || scratch.height !== h) { scratch.width = w; scratch.height = h; }
  return scratch;
}

function roundRect(ctx: Ctx, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function drawText(ctx: Ctx, s: TextStyle, chars: number, H: number, W: number) {
  const px = Math.max(4, s.size * H);
  ctx.font = `${s.bold ? "700" : "400"} ${px}px ${FONTS[s.font]}`;
  ctx.textBaseline = "middle";
  ctx.textAlign = s.align;
  const all = [...s.content].slice(0, chars).join("");
  const lines = all.split("\n").flatMap((l) => wrapText(l, Math.max(4, Math.floor((W * 0.9) / (px * 0.55)))));
  const lh = px * 1.2, widths = lines.map((l) => ctx.measureText(l).width), maxW = Math.max(0, ...widths), total = lh * lines.length;
  const x0 = s.align === "left" ? -maxW / 2 : s.align === "right" ? maxW / 2 : 0;
  if (s.background && maxW > 0) {
    ctx.fillStyle = s.background;
    const pad = px * 0.3;
    roundRect(ctx, -maxW / 2 - pad, -total / 2 - pad * 0.6, maxW + pad * 2, total + pad * 1.2, px * 0.25);
    ctx.fill();
  }
  ctx.fillStyle = s.color;
  if (!s.background) { ctx.shadowColor = "rgba(0,0,0,0.45)"; ctx.shadowBlur = px * 0.12; ctx.shadowOffsetY = px * 0.04; }
  lines.forEach((l, i) => ctx.fillText(l, x0, -total / 2 + lh * (i + 0.5)));
  ctx.shadowColor = "transparent";
}

/** Draws one frame of the project. `image` returns the decoded frame for a media op (or null). */
export function drawFrame(ctx: Ctx, p: VProject, ops: DrawOp[], t: number, W: number, H: number, image: (op: DrawOp) => FrameImage | null) {
  ctx.save();
  ctx.globalAlpha = 1;
  ctx.filter = "none";
  ctx.fillStyle = p.background;
  ctx.fillRect(0, 0, W, H);
  for (const op of ops) {
    const c = op.clip, tf = op.transform;
    const alpha = op.alpha * tf.opacity * (op.text?.alpha ?? 1);
    if (alpha <= 0.001) continue;
    ctx.save();
    if (op.reveal < 1) { ctx.beginPath(); ctx.rect(0, 0, W * op.reveal, H); ctx.clip(); }
    ctx.globalAlpha = alpha;
    ctx.translate(W * (tf.x + op.shiftX), H * (tf.y + (op.text?.dy ?? 0)));
    ctx.rotate((tf.rotation * Math.PI) / 180);
    const k = tf.scale * op.zoom * (op.text?.scale ?? 1);
    ctx.scale(c.flip ? -k : k, k);
    if (c.kind === "video" || c.kind === "image") {
      const img = image(op);
      if (img) {
        const sx = img.width * c.crop.left, sy = img.height * c.crop.top;
        const sw = Math.max(1, img.width * (1 - c.crop.left - c.crop.right)), sh = Math.max(1, img.height * (1 - c.crop.top - c.crop.bottom));
        const { w, h } = fitSize(sw, sh, W, H, c.fit);
        ctx.filter = filterString(c.filters, H / 1080);
        if (c.chroma) {
          // Key at the drawn size (capped) on a scratch canvas, then draw that.
          const kw = Math.max(1, Math.min(1920, Math.round(w))), kh = Math.max(1, Math.round((h * kw) / w));
          const s = scratchCanvas(kw, kh), sctx = s.getContext("2d", { willReadFrequently: true }) as Ctx;
          sctx.clearRect(0, 0, kw, kh);
          sctx.drawImage(img.source, sx, sy, sw, sh, 0, 0, kw, kh);
          const data = sctx.getImageData(0, 0, kw, kh);
          chromaKey(data.data, c.chroma);
          sctx.putImageData(data, 0, 0);
          ctx.drawImage(s, -w / 2, -h / 2, w, h);
        } else ctx.drawImage(img.source, sx, sy, sw, sh, -w / 2, -h / 2, w, h);
        ctx.filter = "none";
      }
    } else if (c.kind === "color") {
      ctx.fillStyle = c.color;
      ctx.fillRect(-W / 2, -H / 2, W, H);
    } else if (c.kind === "text" && c.text) {
      drawText(ctx, c.text, op.text?.chars ?? Infinity, H, W);
    }
    ctx.restore();
  }
  if (p.burnCaptions) drawCaption(ctx, p, t, W, H);
  ctx.restore();
}

export function drawCaption(ctx: Ctx, p: VProject, t: number, W: number, H: number) {
  const cap = captionAt(p.captions, t);
  if (!cap || !cap.text.trim()) return;
  const st = p.captionStyle, px = Math.max(8, st.size * H);
  ctx.save();
  ctx.font = `600 ${px}px ${FONTS.sans}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const lines = wrapText(cap.text, Math.max(8, Math.floor((W * 0.85) / (px * 0.52)))).slice(0, 4);
  const lh = px * 1.25, total = lh * lines.length, pad = px * 0.35;
  const cy = st.position === "top" ? H * 0.08 + total / 2 : H * 0.92 - total / 2;
  for (const [i, l] of lines.entries()) {
    const y = cy - total / 2 + lh * (i + 0.5), w = ctx.measureText(l).width;
    if (st.background) { ctx.fillStyle = st.background; roundRect(ctx, W / 2 - w / 2 - pad, y - lh / 2, w + pad * 2, lh, px * 0.2); ctx.fill(); }
    ctx.fillStyle = st.color;
    if (!st.background) { ctx.lineWidth = px * 0.12; ctx.strokeStyle = "rgba(0,0,0,0.8)"; ctx.strokeText(l, W / 2, y); }
    ctx.fillText(l, W / 2, y);
  }
  ctx.restore();
}
