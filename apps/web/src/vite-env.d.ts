/// <reference types="vite/client" />

declare module "virtual:tool-limitations" {
  const limitations: Record<string, string[]>;
  export default limitations;
}
declare module "virtual:tool-keywords" {
  /** Search words by tool id, left out of the first download. */
  const keywords: Record<string, string[]>;
  export default keywords;
}
