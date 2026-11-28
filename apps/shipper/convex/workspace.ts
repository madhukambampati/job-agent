import { query, mutation, type QueryCtx } from "./_generated/server";
import { v } from "convex/values";
import { authComponent } from "./auth";

async function currentUserId(ctx: QueryCtx): Promise<string | null> {
  try {
    const user = (await authComponent.getAuthUser(ctx)) as { _id?: string; id?: string } | null;
    if (!user) return null;
    return String(user._id ?? user.id);
  } catch {
    return null;
  }
}

export const get = query({
  args: {},
  handler: async (ctx) => {
    const userId = await currentUserId(ctx);
    if (!userId) return null;
    const row = await ctx.db
      .query("workspaces")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .first();
    return row ? { data: row.data as string | null, updatedAt: row.updatedAt } : { data: null as string | null, updatedAt: 0 };
  },
});

export const save = mutation({
  args: { data: v.string() },
  handler: async (ctx, { data }) => {
    const userId = await currentUserId(ctx);
    if (!userId) throw new Error("Sign in to save your workspace.");
    if (data.length > 900_000) throw new Error("Workspace is too large to save. Remove some old applications or live listings.");
    const row = await ctx.db
      .query("workspaces")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .first();
    const updatedAt = Date.now();
    if (row) await ctx.db.patch(row._id, { data, updatedAt });
    else await ctx.db.insert("workspaces", { userId, data, updatedAt });
    return updatedAt;
  },
});

export const clear = mutation({
  args: {},
  handler: async (ctx) => {
    const userId = await currentUserId(ctx);
    if (!userId) throw new Error("Sign in first.");
    const row = await ctx.db
      .query("workspaces")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .first();
    if (row) await ctx.db.delete(row._id);
  },
});
