/// <reference types="vite/client" />

declare module "virtual:tool-limitations" {
  const limitations: Record<string, string[]>;
  export default limitations;
}
