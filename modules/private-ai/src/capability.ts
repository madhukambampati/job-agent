/** What this browser can do, checked before any model is offered or run. */
export interface Capabilities {
  wasm: boolean;
  /** WebAssembly SIMD: the faster engine build. */
  simd: boolean;
  workers: boolean;
  /** Cache Storage (needs a secure context: https or localhost). */
  storage: boolean;
  /** Approximate device memory in GB, when the browser says (Chromium only). */
  memoryGb: number | null;
}

// The smallest module using a SIMD instruction (v128.const + i8x16.popcnt), as used by wasm-feature-detect.
const SIMD_PROBE = new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11]);

export function detect(g: typeof globalThis = globalThis): Capabilities {
  const wasm = typeof g.WebAssembly === "object" && typeof g.WebAssembly.validate === "function";
  let simd = false;
  try { simd = wasm && g.WebAssembly.validate(SIMD_PROBE); } catch { simd = false; }
  const nav = (g as { navigator?: Navigator & { deviceMemory?: number } }).navigator;
  return {
    wasm,
    simd,
    workers: typeof (g as { Worker?: unknown }).Worker === "function",
    storage: typeof (g as { caches?: unknown }).caches === "object" && (g as { isSecureContext?: boolean }).isSecureContext !== false,
    memoryGb: typeof nav?.deviceMemory === "number" ? nav.deviceMemory : null,
  };
}

/** Why the Private AI tools can't run here, or null when they can. */
export function unsupportedReason(c: Capabilities): string | null {
  if (!c.wasm) return "This browser can't run WebAssembly, which the on-device engine needs. Try a current Chrome, Edge, Firefox or Safari.";
  if (!c.workers) return "This browser can't run background workers, which the on-device engine needs.";
  if (!c.storage) return "This browser can't store downloaded models here (private browsing, or the page isn't on https). The tool needs to keep the model on this device.";
  return null;
}

/** A warning for low-memory devices, or null. */
export function memoryWarning(c: Capabilities, neededGb: number): string | null {
  return c.memoryGb !== null && c.memoryGb < neededGb
    ? `This device reports about ${c.memoryGb} GB of memory. Recognition may be slow or stop on large images; try one page at a time.`
    : null;
}
