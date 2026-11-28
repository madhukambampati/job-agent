/**
 * Convex Database Schema
 * Better Auth tables are managed by the @convex-dev/better-auth component.
 * Shipper-managed auth analytics live in the authStats table below.
 * Leave that table intact and add your custom application tables below it.
 * @see https://convex-better-auth.netlify.app/
 */
import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export default defineSchema({
  // Better Auth tables (user, session, account, verification) are
  // automatically managed by the @convex-dev/better-auth component.
  // You don't need to define them here.

  // ============================================================================
  // AUTH STATS - Signup tracking for Shipper analytics dashboard
  // Platform-managed table. Leave this intact.
  // ============================================================================
  authStats: defineTable({
    date: v.string(),        // ISO date string "2024-01-15"
    provider: v.string(),    // "email", "google", "anonymous"
    signups: v.number(),     // Count of signups
    lastUpdated: v.number(), // Timestamp
  })
    .index("date_provider", ["date", "provider"])
    .index("date", ["date"]),

   // Automations - Trigger → Action workflows

  // Automations - Trigger → Action workflows
  automations: defineTable({
    name: v.string(),
    description: v.optional(v.string()),
    enabled: v.boolean(),
    archived: v.optional(v.boolean()),

    triggerType: v.union(
      v.literal("scheduled"),
      v.literal("data_event")
    ),

    schedule: v.optional(v.object({
      type: v.union(v.literal("interval"), v.literal("cron"), v.literal("once")),
      intervalMinutes: v.optional(v.number()),
      cronExpression: v.optional(v.string()),
      runAt: v.optional(v.number()),
      timezone: v.optional(v.string()),
    })),

    dataEvent: v.optional(v.object({
      tableName: v.string(),
      event: v.union(
        v.literal("create"),
        v.literal("update"),
        v.literal("delete")
      ),
      filter: v.optional(v.string()),
    })),

    actionPath: v.string(),
    actionArgs: v.optional(v.string()),
    type: v.optional(v.union(v.literal("email"), v.literal("general"))),

    lastRunAt: v.optional(v.number()),
    lastRunStatus: v.optional(v.union(v.literal("success"), v.literal("failure"))),
    nextScheduledRunId: v.optional(v.string()),

    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_enabled", ["enabled"])
    .index("by_trigger_type", ["triggerType", "enabled"]),

  automation_runs: defineTable({
    automationId: v.id("automations"),
    status: v.union(v.literal("running"), v.literal("success"), v.literal("failure")),
    startedAt: v.number(),
    completedAt: v.optional(v.number()),
    durationMs: v.optional(v.number()),
    output: v.optional(v.string()),
    triggeredBy: v.union(
      v.literal("schedule"),
      v.literal("data_event"),
      v.literal("manual")
    ),
    eventPayload: v.optional(v.string()),
  })
    .index("by_automation", ["automationId", "startedAt"])
    .index("by_status", ["status", "startedAt"]),


  // Commerce Kit - single-merchant product catalog (Shipper-managed)

  // Commerce Kit - single-merchant product catalog
  products: defineTable({
    name: v.string(),
    // Price in minor units (e.g. cents) to avoid floating point drift.
    price: v.number(),
    description: v.optional(v.string()),
    category: v.optional(v.string()),
    imageUrl: v.optional(v.string()),
    status: v.union(v.literal("active"), v.literal("draft")),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_status", ["status", "createdAt"])
    .index("by_created", ["createdAt"]),

  // Commerce Kit - single-row store configuration
  storeSettings: defineTable({
    storeName: v.optional(v.string()),
    category: v.optional(v.string()),
    currency: v.optional(v.string()),
    paymentProvider: v.optional(v.string()),
    paymentConnected: v.optional(v.boolean()),
    // Where new-order notifications go (overrides the project owner's account email).
    notificationEmail: v.optional(v.string()),
    // Ask for a delivery address + phone at checkout (default ON; digital
    // stores can turn it off in the Store manager).
    collectShippingAddress: v.optional(v.boolean()),
    // Flat shipping fee in minor units (cents); 0/unset = free shipping.
    shippingFee: v.optional(v.number()),
    // Subtotal (minor units) at/above which shipping becomes free.
    freeShippingThreshold: v.optional(v.number()),
    // Per-location zones (label + fee in minor units). When set, the customer
    // picks their zone on Stripe's page and zones override the flat fee.
    shippingZones: v.optional(
      v.array(v.object({ label: v.string(), fee: v.number() })),
    ),
    updatedAt: v.number(),
  }),

  // Commerce Kit - checkout orders (Stripe)
  orders: defineTable({
    stripeSessionId: v.string(),
    items: v.array(
      v.object({
        productId: v.string(),
        name: v.string(),
        price: v.number(), // minor units (cents)
        quantity: v.number(),
      }),
    ),
    amountTotal: v.number(), // minor units (cents)
    currency: v.string(),
    status: v.string(), // payment status: "pending" | "paid"
    // Fulfillment status, managed by the merchant in the Store manager.
    fulfillmentStatus: v.optional(v.string()), // "unfulfilled" | "fulfilled" | "shipped"
    customerEmail: v.optional(v.string()),
    // Delivery details collected on Stripe's hosted checkout page.
    customerName: v.optional(v.string()),
    customerPhone: v.optional(v.string()),
    // Shipping actually charged on this order (minor units).
    shippingFee: v.optional(v.number()),
    // Zone the customer selected at checkout (when the store uses zones).
    shippingZone: v.optional(v.string()),
    shippingAddress: v.optional(
      v.object({
        line1: v.optional(v.string()),
        line2: v.optional(v.string()),
        city: v.optional(v.string()),
        state: v.optional(v.string()),
        postalCode: v.optional(v.string()),
        country: v.optional(v.string()),
      }),
    ),
    createdAt: v.number(),
  })
    .index("by_session", ["stripeSessionId"])
    .index("by_created", ["createdAt"]),


  // Job Agent - one synced workspace per signed-in user (résumé, prefs, drafts, applications)
  workspaces: defineTable({
    userId: v.string(),
    data: v.string(),
    updatedAt: v.number(),
  }).index("by_user", ["userId"]),

  // Add your custom tables below:
  // Example: User-scoped table
  // todos: defineTable({
  //   userId: v.string(), // References user._id from getAuthUser()
  //   title: v.string(),
  //   completed: v.boolean(),
  //   createdAt: v.number(),
  // }).index("by_user", ["userId"]), // Required for user-scoped queries
});
