import { AudioLines, Calculator, Camera, Clapperboard, Crop, Film, KeyRound, Mic, MonitorPlay, PenLine, QrCode, Code2, FileText, Files, Image, Images, LayoutGrid, Minimize2, Palette, Receipt, ScanLine, Scissors, Video, type LucideIcon } from "lucide-react";

export const actionIcons: Partial<Record<string, LucideIcon>> = {
  "merge-pdf": Files, "compress-pdf": Minimize2, "image-converter": Images,
  "photo-studio": Camera, "design-studio": Palette, "invoice-generator": Receipt,
  "bill-splitter": Receipt, "emi-calculator": Calculator, "audio-studio": AudioLines,
  "image-resizer": Crop, "image-compressor": Minimize2, "compress-image-to-size": Minimize2,
  "sign-pdf": PenLine, "split-pdf": Scissors, "compress-video": Minimize2, "scan-document": ScanLine,
  "screen-recorder": MonitorPlay, "voice-recorder": Mic, "creator-hub": Clapperboard,
  "video-studio": Film, "password-generator": KeyRound, "qr-code-generator": QrCode,
  "trim-video": Scissors, "collage-maker": LayoutGrid, "csv-to-json": Code2,
  "passport-photo": ScanLine, "image-to-text": ScanLine,
};

export function ActionIcon({ id }: { id: string }) {
  const Icon = actionIcons[id] ?? (id.includes("pdf") ? FileText : id.includes("video") ? Video : id.includes("image") ? Image : LayoutGrid);
  return <Icon aria-hidden className="size-[1.125rem] shrink-0" />;
}
