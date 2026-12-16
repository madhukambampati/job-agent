import { expect, it } from "vitest";
import { productFlags } from "./products";

it("keeps both products pending unless explicitly released, with separate development defaults", () => {
  expect(productFlags({})).toEqual({ careerKitLive: false, techVisualLive: false });
  expect(productFlags({}, true)).toEqual({ careerKitLive: true, techVisualLive: true });
  expect(productFlags({ TOOLKIT_CAREERKIT_LIVE: "1" })).toEqual({ careerKitLive: true, techVisualLive: false });
  expect(productFlags({ TOOLKIT_TECHVISUAL_LIVE: "1" })).toEqual({ careerKitLive: false, techVisualLive: true });
  expect(productFlags({ TOOLKIT_TECHVISUAL_LIVE: "0" }, true)).toEqual({ careerKitLive: true, techVisualLive: false });
  expect(productFlags({ TOOLKIT_CAREERKIT_LIVE: "yes", TOOLKIT_TECHVISUAL_LIVE: "true" })).toEqual({ careerKitLive: false, techVisualLive: false });
});
