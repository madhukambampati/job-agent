/** Runs SQLite (sql.js) away from the page. The database lives in memory until the page closes. */
import initSqlJs, { type SqlDatabase } from "sql.js/dist/sql-wasm-browser.js";
import wasmUrl from "sql.js/dist/sql-wasm-browser.wasm?url&no-inline";
import type { SqlResult } from "./engine";

const MAX_ROWS = 1000;
let SQL: Awaited<ReturnType<typeof initSqlJs>> | undefined, db: SqlDatabase;
const changes = () => Number(db.exec("SELECT total_changes()")[0]!.values[0]![0]);

function run(sql: string): { results: SqlResult[]; changed: number; error?: string } {
  const results: SqlResult[] = [];
  const before = changes();
  let error: string | undefined;
  try {
    for (const st of db.iterateStatements(sql)) {
      const columns: string[] = st.getColumnNames();
      const rows: SqlResult["rows"] = [];
      let total = 0;
      while (st.step()) {
        total++;
        if (rows.length < MAX_ROWS && columns.length) {
          // Read SQLite INTEGERs before conversion to doubles can round an ID.
          // Use decimal text outside JS's safe range in both the grid and CSV.
          rows.push(st.get(null, { useBigInt: true }).map(v => {
            if (typeof v === "bigint") return Number.isSafeInteger(Number(v)) ? Number(v) : String(v);
            return v instanceof Uint8Array ? `(${v.length} bytes)` : v;
          }));
        }
      }
      if (columns.length) results.push({ sql: st.getSQL().trim(), columns, rows, total });
    }
  } catch (e) { error = (e as Error).message; }
  return { results, changed: changes() - before, ...(error ? { error } : {}) };
}

function tables() {
  const names = (db.exec("SELECT name, type FROM sqlite_schema WHERE type IN ('table','view') AND name NOT LIKE 'sqlite_%' ORDER BY name")[0]?.values ?? []) as [string, string][];
  return names.map(([name, type]) => ({ name, type, columns: (db.exec(`SELECT name, type FROM pragma_table_info('${name.replace(/'/g, "''")}')`)[0]?.values ?? []) as [string, string][] }));
}

self.onmessage = async ({ data }: MessageEvent<{ id: number; type: "open" | "run" | "export"; sql?: string; bytes?: ArrayBuffer }>) => {
  try {
    SQL ??= await initSqlJs({ locateFile: () => wasmUrl });
    if (data.type === "open") {
      const next: SqlDatabase = data.bytes ? new SQL.Database(new Uint8Array(data.bytes)) : new SQL.Database();
      try { next.exec("SELECT count(*) FROM sqlite_schema"); } catch (e) { next.close(); throw e; }
      db?.close();
      db = next;
      db.run("PRAGMA foreign_keys = ON");
      if (data.sql) db.exec(data.sql);
      self.postMessage({ id: data.id, tables: tables() });
    } else if (data.type === "run") self.postMessage({ id: data.id, ...run(data.sql!), tables: tables() });
    else {
      const bytes = db.export();
      db.run("PRAGMA foreign_keys = ON"); // export() reopens the database
      self.postMessage({ id: data.id, bytes }, { transfer: [bytes.buffer] });
    }
  } catch (e) { self.postMessage({ id: data.id, failed: (e as Error).message }); }
};
