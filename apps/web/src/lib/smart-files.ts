import { extensionMismatch, sniff } from "@platform/image-tools/engine";

export type FileGroup = "pdf" | "image" | "video" | "audio" | "text" | "office" | "archive" | "unknown";
export interface SmartFile { file: File; group: FileGroup; format: string; mismatch: boolean; dataFormat?: "json" | "json-array" | "csv"; issue?: "empty" | "large" | "unreadable" }
export const MAX_DISCOVERY_FILES = 50;
const OOXML = "application/vnd.openxmlformats-officedocument.";
const OFFICE: Record<string, [label: string, type: string] | undefined> = { docx: ["Word", OOXML + "wordprocessingml.document"], xlsx: ["Excel", OOXML + "spreadsheetml.sheet"], epub: ["EPUB", "application/epub+zip"] };
const MAX_BYTES = 1_000_000_000;

/** Header detection only. Processing tools still validate full contents and their own limits. */
export async function identifyFile(file: File): Promise<SmartFile> {
  if (!file.size || file.size > MAX_BYTES) return { file, group: "unknown", format: "", mismatch: false, issue: file.size ? "large" : "empty" };
  try {
    const head = new Uint8Array(await file.slice(0, 4100).arrayBuffer());
    const info = sniff(head);
    const isAudioContainer = ["mp4", "webm"].includes(info.kind) && (file.type.startsWith("audio/") || /\.(m4a|m4b|weba)$/i.test(file.name));
    const group: FileGroup = info.image && info.kind !== "ico" ? "image" : info.kind === "pdf" ? "pdf" : isAudioContainer || ["mp3", "wav", "ogg", "flac"].includes(info.kind) ? "audio" : ["mp4", "mov", "webm"].includes(info.kind) ? "video" : info.kind === "text" ? "text" : ["zip", "gzip", "7z", "rar"].includes(info.kind) ? "archive" : "unknown";
    // A forged binary extension is not enough to turn plain text into a PDF/image/media file.
    const mismatch = extensionMismatch(file.name, info);
    const mime = isAudioContainer ? info.kind === "mp4" ? "audio/mp4" : "audio/webm" : info.mime;
    let dataFormat: SmartFile["dataFormat"];
    if (group === "text" && file.size <= 5_000_000) {
      const text = await file.text();
      const first = text.trimStart()[0];
      if (first === "{" || first === "[") {
        try { dataFormat = Array.isArray(JSON.parse(text.replace(/^\uFEFF/, ""))) ? "json-array" : "json"; } catch { /* Plain text remains available; do not suggest a JSON conversion. */ }
      } else if (/\.(csv|tsv)$/i.test(file.name)) {
        const { detectDelimiter, parseCsv } = await import("@platform/dev-tools/engine");
        try { const rows = parseCsv(text, detectDelimiter(text)); if (rows.length > 1 && rows[0]!.length > 1 && rows.every(r => r.length === rows[0]!.length)) dataFormat = "csv"; } catch { /* Keep generic text actions for malformed tables. */ }
      }
    }
    // Word, Excel and EPUB files are ZIPs inside. Their tools check the contents again.
    const office = info.kind === "zip" ? OFFICE[/\.(docx|xlsx|epub)$/i.exec(file.name)?.[1]?.toLowerCase() ?? ""] : undefined;
    if (office) return { file: new File([file], file.name, { type: office[1], lastModified: file.lastModified }), group: "office", format: office[0], mismatch: false };
    return { file: new File([file], file.name, { type: mime, lastModified: file.lastModified }), group, format: dataFormat === "csv" ? "CSV" : dataFormat ? "JSON" : info.kind.toUpperCase(), mismatch, ...(dataFormat ? { dataFormat } : {}) };
  } catch { return { file, group: "unknown", format: "", mismatch: false, issue: "unreadable" }; }
}

/** A single-file action is never allowed to silently discard the rest of a selection. */
export function groupFiles(files: SmartFile[]): [FileGroup, SmartFile[]][] {
  const grouped = new Map<FileGroup, SmartFile[]>();
  for (const file of files) grouped.set(file.group, [...(grouped.get(file.group) ?? []), file]);
  return [...grouped.entries()];
}
