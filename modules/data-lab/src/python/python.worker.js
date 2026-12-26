// Served as its own file: its response carries a policy that allows WebAssembly and the runtime's
// scripts from this site, but no connections of any kind (vite.config.ts). The page passes in the
// runtime's data files, so Python code never has a way to send anything.
let python;
const lines = [];
let input = [];
let size = 0, timer;
const LIMIT = 400_000;

function flush() {
  clearTimeout(timer);
  timer = undefined;
  if (lines.length) self.postMessage({ type: "out", lines: lines.splice(0) });
}
function write(kind, text) {
  if (size > LIMIT) return;
  size += text.length + 1;
  lines.push([kind, text.slice(0, 20_000)]);
  // A tight loop never returns to the event loop, so send from here as well.
  if (size > LIMIT) { flush(); self.postMessage({ type: "limit" }); }
  else if (lines.length >= 200) flush();
  else timer ??= setTimeout(flush, 30);
}

// Drop Pyodide's own frames; the reader's code starts at their file.
function clean(message) {
  const rows = String(message).split("\n");
  const at = rows.findIndex(r => r.includes('File "main.py"') || r.includes('File "<exec>"'));
  return (at > 0 && rows[0].startsWith("Traceback") ? [rows[0], ...rows.slice(at)] : rows).join("\n")
    .replace(/\nThe module '[^']+' is included in the Pyodide distribution[\s\S]*$/, "\nOnly Python's standard library is available here.")
    .replace(/\nSee https:\/\/pyodide\.org\S* for more details\./, "").trimEnd();
}

async function start({ base, files }) {
  // Emscripten can translate Python sockets into WebSockets. Fail locally before
  // it asks the browser to open one. The worker still enforces connect-src 'none'.
  Object.defineProperty(self, "WebSocket", { value: undefined, writable: false, configurable: false });
  self.fetch = async url => {
    const name = String(url?.url ?? url).split("/").pop();
    const body = Object.hasOwn(files, name) ? files[name] : undefined;
    if (!body) return new Response(null, { status: 404 });
    delete files[name];
    return new Response(body, { headers: { "Content-Type": name.endsWith(".wasm") ? "application/wasm" : "application/octet-stream" } });
  };
  const { loadPyodide } = await import(/* @vite-ignore */ base + "pyodide.mjs");
  python = await loadPyodide({
    indexURL: base,
    // "import js" sees an empty object instead of this worker's storage and messaging.
    jsglobals: { Object },
    stdout: s => write("out", s),
    stderr: s => write("err", s),
    env: { HOME: "/home/user", PYTHONHASHSEED: "0" },
  });
  python.setStdin({
    stdin: () => {
      if (!input.length) return undefined;
      const line = input.shift();
      return line + "\n";
    },
  });
}

async function run(code) {
  size = 0;
  // Each run starts with fresh variables, like running a file.
  const globals = python.toPy({ __name__: "__main__" });
  try {
    await python.runPythonAsync(code, { globals, filename: "main.py" });
    python.runPython("import sys; sys.stdout.flush(); sys.stderr.flush()");
    flush();
    self.postMessage({ type: "done" });
  } catch (e) {
    flush();
    if (e.type === "SystemExit") self.postMessage({ type: "done" });
    else self.postMessage({ type: "error", text: clean(e.message) });
  } finally { globals.destroy(); }
}

self.onmessage = async ({ data }) => {
  if (data.type === "start") {
    try { await start(data); self.postMessage({ type: "ready" }); }
    catch (e) { self.postMessage({ type: "failed", text: String(e?.message ?? e) }); }
  } else if (data.type === "run") {
    input = data.input;
    await run(data.code);
  }
};
