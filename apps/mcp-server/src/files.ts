/** Reading and writing the files an agent names. Paths are taken as given (relative to the working directory). */
import { mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { ToolError, type Args } from "./types";

export const MAX_INPUT_BYTES = 200 * 1024 * 1024;

export function str(args: Args, key: string, required = true): string {
  const v = args[key];
  if (v === undefined || v === null || v === "") {
    if (required) throw new ToolError(`"${key}" is required.`);
    return "";
  }
  if (typeof v !== "string") throw new ToolError(`"${key}" must be a string.`);
  return v;
}

export function num(args: Args, key: string, def: number, min = -Infinity, max = Infinity): number {
  const v = args[key];
  if (v === undefined || v === null || v === "") return def;
  const n = typeof v === "number" ? v : Number(v);
  if (!Number.isFinite(n)) throw new ToolError(`"${key}" must be a number.`);
  if (n < min || n > max) throw new ToolError(`"${key}" must be between ${min} and ${max}.`);
  return n;
}

export function bool(args: Args, key: string, def: boolean): boolean {
  const v = args[key];
  if (v === undefined || v === null) return def;
  if (typeof v === "boolean") return v;
  if (v === "true") return true;
  if (v === "false") return false;
  throw new ToolError(`"${key}" must be true or false.`);
}

export function readFile(path: string): Uint8Array {
  const full = resolve(path);
  let size: number;
  try {
    const st = statSync(full);
    if (!st.isFile()) throw new ToolError(`${path} is not a file.`);
    size = st.size;
  } catch (e) {
    if (e instanceof ToolError) throw e;
    throw new ToolError(`Can't read ${path}: ${(e as NodeJS.ErrnoException).code ?? (e as Error).message}.`);
  }
  if (size > MAX_INPUT_BYTES) throw new ToolError(`${path} is larger than 200 MB, the most these tools read.`);
  return new Uint8Array(readFileSync(full));
}

/** Writes a result file. Refuses to overwrite the input it was made from, and other files unless asked. */
export function writeFile(path: string, bytes: Uint8Array | string, opts: { overwrite?: boolean; inputs?: string[] } = {}): string {
  const full = resolve(path);
  if (opts.inputs?.some((i) => resolve(i) === full)) throw new ToolError(`The output ${path} is also an input; choose another output path.`);
  let exists = false;
  try { exists = statSync(full).isFile(); } catch { /* new file */ }
  if (exists && !opts.overwrite) throw new ToolError(`${path} already exists. Pass "overwrite": true to replace it, or choose another path.`);
  mkdirSync(dirname(full), { recursive: true });
  writeFileSync(full, bytes);
  return full;
}

export const kb = (n: number) => (n < 1024 ? `${n} B` : n < 1024 * 1024 ? `${(n / 1024).toFixed(1)} KB` : `${(n / 1024 / 1024).toFixed(2)} MB`);
