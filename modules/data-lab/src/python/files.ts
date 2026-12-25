/** Python runtime files, served unmodified from the pyodide npm package under this path (vite.config.ts). */
export const PYODIDE_VERSION = "314.0.8";
export const PYTHON_VERSION = "3.14";
export const PYODIDE_PATH = `python/${PYODIDE_VERSION}/`;
/** Read by the page and handed to the worker, which has no network access of its own. */
export const DATA_FILES = ["pyodide.asm.wasm", "python_stdlib.zip", "pyodide-lock.json"] as const;
/** Imported by the worker as scripts from this site. */
export const SCRIPT_FILES = ["pyodide.mjs", "pyodide.asm.mjs"] as const;
export const DOWNLOAD_MB = 14;
