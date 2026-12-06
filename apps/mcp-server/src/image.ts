/**
 * Image tools that work without a browser: reading headers and metadata, removing metadata and
 * setting DPI losslessly (JPEG, PNG, WebP, and more), and pixel effects on PNG files.
 */
import { basename, dirname, extname, join } from "node:path";
import * as I from "@platform/image-tools/engine";
import { bool, kb, num, readFile, str, writeFile } from "./files";
import { decodePng, encodePng } from "./png";
import { ok, ToolError, type Args, type JsonSchema, type Tool } from "./types";

type Props = JsonSchema["properties"];
const FILE = { type: "string", description: "Path of the image." };
const OUTPUT = { type: "string", description: "Path for the new image. Default: next to the input, with a suffix." };
const OVERWRITE = { type: "boolean", default: false, description: "Replace the output file if it exists." };

function outPath(a: Args, input: string, suffix: string, ext?: string): string {
  if (typeof a.output === "string" && a.output) return a.output;
  return join(dirname(input), `${basename(input, extname(input))}-${suffix}${ext ?? extname(input)}`);
}

function make(name: string, title: string, description: string, props: Props, required: string[], run: (a: Args) => Promise<string> | string, readOnly = false): Tool {
  const inputSchema: JsonSchema = { type: "object", properties: props, required, additionalProperties: false };
  return {
    name, title, description, group: "image", inputSchema, readOnly,
    call: async (a) => {
      const unknown = Object.keys(a).filter((k) => !(k in props));
      if (unknown.length) throw new ToolError(`Unknown argument${unknown.length > 1 ? "s" : ""}: ${unknown.join(", ")}. Accepted: ${Object.keys(props).join(", ")}.`);
      return ok(await run(a));
    },
  };
}

/** A PNG effect: read, change the pixels, write a PNG. */
function effect(name: string, title: string, description: string, props: Props, apply: (img: I.Img, a: Args) => I.Img, suffix: string): Tool {
  return make(name, title, `${description} PNG in, PNG out (other formats need converting to PNG first).`, { file: { type: "string", description: "Path of the PNG image." }, ...props, output: OUTPUT, overwrite: OVERWRITE }, ["file"], (a) => {
    const path = str(a, "file");
    const img = decodePng(readFile(path));
    const out = apply(img, a);
    const bytes = encodePng(out);
    const full = writeFile(outPath(a, path, suffix, ".png"), bytes, { overwrite: a.overwrite === true, inputs: [path] });
    return `Saved ${full} (${out.width} × ${out.height}, ${kb(bytes.length)}).`;
  });
}

const color = (a: Args, key: string, def: string) => {
  const c = typeof a[key] === "string" && a[key] ? String(a[key]) : def;
  try { I.parseHex(c); } catch { throw new ToolError(`"${key}" must be a hex colour like #ffffff.`); }
  if (!/^#?[0-9a-f]{3,8}$/i.test(c)) throw new ToolError(`"${key}" must be a hex colour like #ffffff.`);
  return c.startsWith("#") ? c : `#${c}`;
};

export function imageTools(): Tool[] {
  return [
    make("image-info", "Image information", "Format, pixel size (stored and as displayed), orientation, DPI, bit depth, transparency, animation, and the metadata inside: camera, dates, GPS location, XMP, colour profile. Works on JPEG, PNG, GIF, WebP, AVIF, HEIC, BMP, TIFF, SVG and ICO. Also says what any file really is from its bytes.",
      { file: FILE }, ["file"], (a) => {
        const path = str(a, "file");
        const b = readFile(path);
        const k = I.sniff(b);
        const lines = [`File: ${path} (${kb(b.length)})`, `Type from its bytes: ${k.label} (${k.mime})`];
        if (I.extensionMismatch(path, k)) lines.push(`Warning: the extension .${I.extensionOf(path)} doesn't match; usual: ${k.extensions.map((e) => "." + e).join(", ")}`);
        if (!k.image) return lines.join("\n");
        const info = I.readImageInfo(b);
        if (!info) return [...lines, "The image header couldn't be read; it may be damaged."].join("\n");
        lines.push(`Pixels: ${info.width} × ${info.height}${info.displayWidth !== info.width || info.displayHeight !== info.height ? ` (shown as ${info.displayWidth} × ${info.displayHeight})` : ""}`);
        lines.push(`Orientation: ${info.orientation}${info.orientation === 1 ? " (upright)" : ""}`);
        lines.push(`DPI: ${info.dpi ? `${info.dpi.x} × ${info.dpi.y} (from ${info.dpi.source})` : "not set"}`);
        if (info.bitDepth) lines.push(`Bit depth: ${info.bitDepth}`);
        if (info.hasAlpha !== null) lines.push(`Transparency: ${info.hasAlpha ? "yes" : "no"}`);
        if (info.animated) lines.push(`Animated: yes${info.frames ? `, ${info.frames} frames` : ""}`);
        if (info.progressive) lines.push("Progressive: yes");
        lines.push(`Metadata: ${info.metadata.join(", ") || "none"}`);
        if (info.exif?.gps) lines.push(`GPS location: ${info.exif.gps.latitude.toFixed(6)}, ${info.exif.gps.longitude.toFixed(6)} (this reveals where the photo was taken)`);
        if (info.exif) for (const [t, v] of Object.entries(info.exif.tags)) if (!/^GPS|^(XMP|ICCProfile)$/.test(t)) lines.push(`  ${t}: ${Array.isArray(v) ? v.join(", ") : String(v).slice(0, 200)}`);
        for (const n of info.notes) lines.push(`Note: ${n}`);
        return lines.join("\n");
      }, true),

    make("image-remove-metadata", "Remove image metadata", "Remove EXIF (camera, dates, GPS location), XMP, comments and text chunks without re-encoding: the pixels stay exactly the same. JPEG, PNG, WebP, and more.",
      { file: FILE, keep_color_profile: { type: "boolean", default: true, description: "Keep the ICC colour profile (it describes colours, not people)." }, keep_orientation: { type: "boolean", default: true, description: "Keep only the orientation, so the photo stays upright." }, output: OUTPUT, overwrite: OVERWRITE }, ["file"], (a) => {
        const path = str(a, "file");
        const r = I.stripMetadata(readFile(path), { keepColorProfile: bool(a, "keep_color_profile", true), keepOrientation: bool(a, "keep_orientation", true) });
        if (!r) throw new ToolError(`${path}: this format can't be cleaned losslessly here (supported: JPEG, PNG, WebP and some others).`);
        const full = writeFile(outPath(a, path, "clean"), r.bytes, { overwrite: a.overwrite === true, inputs: [path] });
        return `Saved ${full} (${kb(r.bytes.length)}).\nRemoved: ${r.removed.join(", ") || "nothing (no metadata found)"}\nKept: ${r.kept.join(", ") || "nothing"}`;
      }),

    make("image-set-dpi", "Change image DPI", "Set the DPI (print resolution) stored in a JPEG, PNG, BMP or TIFF without touching the pixels, e.g. 300 DPI for a form that asks for it.",
      { file: FILE, dpi: { type: "integer", minimum: 1, maximum: 10000, description: "Dots per inch, e.g. 300." }, output: OUTPUT, overwrite: OVERWRITE }, ["file", "dpi"], (a) => {
        const path = str(a, "file");
        const dpi = num(a, "dpi", 300, 1, 10000);
        const out = I.setDpi(readFile(path), dpi);
        if (!out) throw new ToolError(`${path}: DPI can only be set on ${I.DPI_FORMATS.join(", ")} files.`);
        const full = writeFile(outPath(a, path, `${dpi}dpi`), out, { overwrite: a.overwrite === true, inputs: [path] });
        return `Saved ${full} at ${dpi} DPI (${kb(out.length)}).`;
      }),

    make("image-colors", "Image colour palette", "The main colours of a PNG image, with hex codes and share of the picture.",
      { file: { type: "string", description: "Path of the PNG image." }, count: { type: "integer", default: 6, minimum: 1, maximum: 16 } }, ["file"], (a) => {
        const img = decodePng(readFile(str(a, "file")));
        return I.palette(img, num(a, "count", 6, 1, 16)).map((p) => `${p.hex}  ${(p.share * 100).toFixed(1)}%`).join("\n");
      }, true),

    effect("image-grayscale", "Black and white", "Turn the image grey (or pure black and white with threshold).",
      { threshold: { type: "integer", minimum: 1, maximum: 254, description: "Optional: make pixels pure black or white at this brightness (1–254)." } },
      (img, a) => (a.threshold === undefined ? I.grayscale(img) : I.threshold(img, num(a, "threshold", 128, 1, 254))), "bw"),
    effect("image-invert", "Invert colours", "Make a negative: every colour reversed.", {}, (img) => I.invert(img), "inverted"),
    effect("image-sepia", "Sepia", "An old-photo brown tone.", { amount: { type: "number", default: 1, minimum: 0, maximum: 1 } }, (img, a) => I.sepia(img, num(a, "amount", 1, 0, 1)), "sepia"),
    effect("image-adjust", "Brightness, contrast, saturation", "Adjust brightness, contrast and saturation. 0 leaves each unchanged.",
      { brightness: { type: "number", default: 0, minimum: -100, maximum: 100 }, contrast: { type: "number", default: 0, minimum: -100, maximum: 100 }, saturation: { type: "number", default: 0, minimum: -100, maximum: 100 } },
      (img, a) => I.adjust(img, { brightness: num(a, "brightness", 0, -100, 100), contrast: num(a, "contrast", 0, -100, 100), saturation: num(a, "saturation", 0, -100, 100) }), "adjusted"),
    effect("image-blur", "Blur", "Soften the whole image.", { radius: { type: "number", default: 4, minimum: 1, maximum: 50, description: "Pixels." } }, (img, a) => I.blur(img, num(a, "radius", 4, 1, 50)), "blurred"),
    effect("image-sharpen", "Sharpen", "Make edges crisper.", { amount: { type: "number", default: 1, minimum: 0.1, maximum: 5 } }, (img, a) => I.sharpen(img, num(a, "amount", 1, 0.1, 5)), "sharp"),
    effect("image-pixelate", "Pixelate", "Turn the image (or one area of it, e.g. a face or a number plate) into large blocks. Pixelation can sometimes be partly reversed; for secrets, cover the area with a solid box instead.",
      { size: { type: "integer", default: 12, minimum: 2, maximum: 200, description: "Block size in pixels." }, x: { type: "integer", minimum: 0 }, y: { type: "integer", minimum: 0 }, width: { type: "integer", minimum: 1 }, height: { type: "integer", minimum: 1 } },
      (img, a) => {
        const area = [a.x, a.y, a.width, a.height];
        const region = area.every((v) => v === undefined) ? undefined : area.every((v) => v !== undefined) ? { x: num(a, "x", 0, 0), y: num(a, "y", 0, 0), width: num(a, "width", 1, 1), height: num(a, "height", 1, 1) } : (() => { throw new ToolError("For an area, give x, y, width and height together."); })();
        return I.pixelate(img, num(a, "size", 12, 2, 200), region);
      }, "pixelated"),
    effect("image-add-border", "Add a border", "Add a coloured border (or padding) around the image.",
      { size: { type: "integer", default: 20, minimum: 1, maximum: 2000, description: "Width of the border on every side, in pixels." }, color: { type: "string", default: "#ffffff", description: "Hex colour; #00000000 is transparent." } },
      (img, a) => { const s = num(a, "size", 20, 1, 2000); return I.pad(img, { top: s, right: s, bottom: s, left: s, color: color(a, "color", "#ffffff") }); }, "border"),
    effect("image-square", "Make square", "Pad the image to a square (for profile pictures and shop listings) without cropping.",
      { color: { type: "string", default: "#ffffff", description: "Padding colour; #00000000 is transparent." } },
      (img, a) => I.pad(img, { ...I.squarePadding(img.width, img.height), color: color(a, "color", "#ffffff") }), "square"),
    effect("image-round-corners", "Round corners", "Round the corners (transparent outside).", { radius: { type: "integer", default: 24, minimum: 1, maximum: 5000 } }, (img, a) => I.roundCorners(img, num(a, "radius", 24, 1, 5000)), "rounded"),
    effect("image-remove-color", "Remove a background colour", "Make one colour (e.g. a white or green background) transparent.",
      { color: { type: "string", default: "#ffffff" }, tolerance: { type: "number", default: 30, minimum: 0, maximum: 441, description: "How far a colour may be from the one given (0 = exact, 441 = everything)." } },
      (img, a) => I.colorToAlpha(img, color(a, "color", "#ffffff"), num(a, "tolerance", 30, 0, 441)), "transparent"),
    effect("image-crop", "Crop", "Cut out a rectangle, in pixels from the top-left corner.",
      { x: { type: "integer", minimum: 0 }, y: { type: "integer", minimum: 0 }, width: { type: "integer", minimum: 1 }, height: { type: "integer", minimum: 1 } },
      (img, a) => {
        const x = num(a, "x", 0, 0), y = num(a, "y", 0, 0), w = num(a, "width", img.width, 1), h = num(a, "height", img.height, 1);
        if (x + w > img.width || y + h > img.height) throw new ToolError(`That area goes outside the ${img.width} × ${img.height} image.`);
        return I.crop(img, x, y, w, h);
      }, "cropped"),
  ];
}
