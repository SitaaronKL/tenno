import { internal } from "../_generated/api";
import type { MutationCtx } from "../_generated/server";

const WEEK_MS = 604_800_000;

// A weekly vendor's stock, the first time anyone reports it, is an event a tasks rule can match on.
export async function announceWares(ctx: MutationCtx, vendor: string, week: number, items: string[]): Promise<void> {
  const now = Date.now();
  if (items.length === 0 || now >= week + WEEK_MS) return;
  const eventId = await ctx.db.insert("worldEvents", {
    platform: "pc",
    kind: "vendor",
    key: `vendor:${vendor}:${week}`,
    startsAt: week,
    expiresAt: week + WEEK_MS,
    seenAt: now,
    payload: { from: `${vendor} this week`, items },
  });
  await ctx.scheduler.runAfter(0, internal.rules.evaluate, { eventIds: [eventId] });
}
