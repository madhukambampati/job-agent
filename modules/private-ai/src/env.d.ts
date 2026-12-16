declare module "*.css";
declare module "*?url" {
  const url: string;
  export default url;
}
declare module "*?url&no-inline" {
  const url: string;
  export default url;
}

interface ImportMeta {
  readonly env: { readonly BASE_URL: string };
}
