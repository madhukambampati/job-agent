interface ImportMeta { readonly env: { readonly BASE_URL?: string; readonly [k: string]: unknown } }
declare module "*?url&no-inline" { const url: string; export default url; }
declare module "sql.js/dist/sql-wasm-browser.js" {
  export interface SqlStatement { getColumnNames(): string[]; step(): boolean; get(params: null, config: { useBigInt: true }): (string | number | bigint | null | Uint8Array)[]; getSQL(): string }
  export interface SqlDatabase {
    exec(sql: string): { columns: string[]; values: (string | number | null | Uint8Array)[][] }[];
    run(sql: string): void;
    iterateStatements(sql: string): Iterable<SqlStatement>;
    export(): Uint8Array<ArrayBuffer>;
    close(): void;
  }
  const init: (o: { locateFile: (f: string) => string }) => Promise<{ Database: new (bytes?: Uint8Array) => SqlDatabase }>;
  export default init;
}
