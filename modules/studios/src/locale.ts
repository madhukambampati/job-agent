import { useState } from "react";
import { useToolText } from "@platform/ui";
import { StudioError } from "./errors";

export interface StudioNote { source: string; vars?: Record<string, string | number> }
export const studioNote = (source: string, vars?: StudioNote["vars"]): StudioNote => ({ source, vars });
export const studioErrorNote = (error: unknown, fallback: string | StudioNote = "Something went wrong."): StudioNote => error instanceof StudioError ? studioNote(error.source, error.vars) : error instanceof Error ? studioNote(error.message) : typeof fallback === "string" ? studioNote(fallback) : fallback;

/** Keep interface source and variables separate from editable user artwork. */
export function useStudioStatus() {
  const tx = useToolText();
  const [notes, setNotes] = useState<StudioNote[]>([]);
  const set = (source: string | StudioNote | StudioNote[], vars?: StudioNote["vars"]) => setNotes(Array.isArray(source) ? source : [typeof source === "string" ? studioNote(source, vars) : source]);
  return [notes.map(n => tx(n.source, n.vars)).filter(Boolean).join(" "), set] as const;
}
