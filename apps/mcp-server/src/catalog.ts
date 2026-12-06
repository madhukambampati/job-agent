import { devTools } from "./dev";
import { extraTools } from "./extras";
import { imageTools } from "./image";
import { pdfTools } from "./pdf";
import type { Tool } from "./types";

export const GROUPS = ["developer", "data", "text", "security", "everyday", "government", "finance", "student", "pdf", "image"];

export function allTools(groups?: string[] | null): Tool[] {
  const all = [...devTools(), ...extraTools(), ...pdfTools(), ...imageTools()];
  return groups?.length ? all.filter((t) => groups.includes(t.group)) : all;
}
