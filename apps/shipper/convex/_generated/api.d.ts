/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as actions from "../actions.js";
import type * as ai from "../ai.js";
import type * as auth from "../auth.js";
import type * as automations from "../automations.js";
import type * as commerce from "../commerce.js";
import type * as http from "../http.js";
import type * as jobsFeed from "../jobsFeed.js";
import type * as shipperEmailVerification from "../shipperEmailVerification.js";
import type * as shipperPasswordRecovery from "../shipperPasswordRecovery.js";
import type * as workspace from "../workspace.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  actions: typeof actions;
  ai: typeof ai;
  auth: typeof auth;
  automations: typeof automations;
  commerce: typeof commerce;
  http: typeof http;
  jobsFeed: typeof jobsFeed;
  shipperEmailVerification: typeof shipperEmailVerification;
  shipperPasswordRecovery: typeof shipperPasswordRecovery;
  workspace: typeof workspace;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {
  betterAuth: import("../betterAuth/_generated/component.js").ComponentApi<"betterAuth">;
};
