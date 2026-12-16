// The Vite client gets literals at build time. The static page generator and Playwright
// read the same switches in Node. Never use URL parameters or browser preferences here.
export function productFlags(env: Record<string, string | undefined>, development = false) {
  function live(value: string | undefined) {
    return value === undefined ? development : value === "1";
  }
  return {
    careerKitLive: live(env.TOOLKIT_CAREERKIT_LIVE),
    techVisualLive: live(env.TOOLKIT_TECHVISUAL_LIVE),
  };
}

declare const __TOOLKIT_PRODUCTS__: ReturnType<typeof productFlags>;
const flags = typeof __TOOLKIT_PRODUCTS__ !== "undefined" ? __TOOLKIT_PRODUCTS__ : productFlags(process.env);
export const { careerKitLive, techVisualLive } = flags;
