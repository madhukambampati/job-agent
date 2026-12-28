import { useToolText } from "@platform/ui";
import { useEffect, useState } from "react";
import { Field, inputClass } from "@platform/ui";
import { FORMAT_LABEL, LOSSY, NO_ALPHA, supportedOutputs, type OutputFormat } from "../browser/render";

export function useSupportedOutputs() {
  const [formats, setFormats] = useState<OutputFormat[]>(["image/jpeg", "image/png", "image/webp"]);
  useEffect(() => {
    let live = true;
    void supportedOutputs().then((f) => live && setFormats(f));
    return () => {
      live = false;
    };
  }, []);
  return formats;
}

export interface OutputSettings {
  format: OutputFormat;
  quality: number;
  background: string;
  keepDpi: boolean;
}

export const defaultOutput = (format: OutputFormat = "image/jpeg", quality = 0.9): OutputSettings => ({ format, quality, background: "#ffffff", keepDpi: true });

/** Format, quality, background and DPI controls shared by the converter, resizer, cropper and rotator. */
export function OutputOptions({ value, onChange, formats, sameAsInput, allowSame, compact }: {
  value: OutputSettings & { same?: boolean };
  onChange: (v: OutputSettings & { same?: boolean }) => void;
  formats: OutputFormat[];
  /** Label for the "keep the input format" choice, when offered. */
  sameAsInput?: string;
  allowSame?: boolean;
  /** Single column, for narrow side panels. */
  compact?: boolean;
}) {
  const tx = useToolText();
  const set = (patch: Partial<OutputSettings & { same?: boolean }>) => onChange({ ...value, ...patch });
  const showQuality = value.same || LOSSY.includes(value.format);
  const showBackground = value.same || NO_ALPHA.includes(value.format);
  return (
    <div className={compact ? "grid gap-3" : "grid gap-3 sm:grid-cols-2 lg:grid-cols-4"}>
      <Field label={tx("Output format")}>
        {(p) => (
          <select {...p} className={inputClass} value={value.same ? "same" : value.format} onChange={(e) => (e.target.value === "same" ? set({ same: true }) : set({ same: false, format: e.target.value as OutputFormat }))}>
            {allowSame && <option value="same">{sameAsInput ?? tx("Same as original")}</option>}
            {formats.map((f) => <option key={f} value={f}>{FORMAT_LABEL[f]}</option>)}
          </select>
        )}
      </Field>
      {showQuality && (
        <Field label={tx("Quality: {quality}", { quality: Math.round(value.quality * 100) })} hint={tx("Lower means smaller files. 80–90 is usually indistinguishable from the original.")}>
          {(p) => <input {...p} type="range" min={10} max={100} step={1} value={Math.round(value.quality * 100)} onChange={(e) => set({ quality: Number(e.target.value) / 100 })} className="w-full accent-[var(--primary)]" />}
        </Field>
      )}
      {showBackground && (
        <Field label={tx("Background for transparent areas")} hint={tx("JPG and BMP have no transparency.")}>
          {(p) => <input {...p} type="color" value={value.background} onChange={(e) => set({ background: e.target.value })} className="h-10 w-full cursor-pointer rounded-lg border bg-background p-1" />}
        </Field>
      )}
      <label className="flex items-start gap-2 self-center text-sm">
        <input type="checkbox" className="mt-0.5 accent-[var(--primary)]" checked={value.keepDpi} onChange={(e) => set({ keepDpi: e.target.checked })} />
        <span>{tx("Keep the original DPI")}<span className="block text-xs text-muted-foreground">{tx("Written into JPG, PNG, BMP and TIFF output.")}</span></span>
      </label>
    </div>
  );
}

/** The format to write for one file when "same as original" is chosen. */
export function sameFormat(kind: string, formats: OutputFormat[]): OutputFormat {
  const map: Record<string, OutputFormat> = { jpeg: "image/jpeg", png: "image/png", webp: "image/webp", avif: "image/avif", bmp: "image/bmp", tiff: "image/tiff" };
  const f = map[kind];
  if (f && formats.includes(f)) return f;
  // HEIC, GIF, SVG and icons can't be written: photos become JPG, the rest PNG (keeps transparency).
  return kind === "heic" || kind === "heif" ? "image/jpeg" : "image/png";
}
