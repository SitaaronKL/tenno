import { v } from "convex/values";
import { RateLimiter, HOUR } from "@convex-dev/rate-limiter";
import { mutation, query, internalMutation, internalQuery } from "./_generated/server";
import { components, internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import { requireUser } from "./lib/auth";
import { matches } from "./matcher";
import { ownedBy } from "./coda";
import { viewsFor } from "./tasks";
import { TASK_EVENTS, alertLine } from "../lib/tasks";
import { buyLines, worthBuying, type CodaOffer } from "../lib/coda";
import { RuleInput, type RuleFilter } from "../lib/contracts/rule";
import { vRuleFilter, vRuleInput } from "./lib/validators";

// Cap the noise a single rule storm can cause per user.
// Cast because codegen without a deployment types components loosely.
const rateLimiterComponent = components.rateLimiter as unknown as ConstructorParameters<typeof RateLimiter>[0];
const rateLimiter = new RateLimiter(rateLimiterComponent, {
  notifications: { kind: "fixed window", rate: 30, period: HOUR },
});

// The rule document as every caller reads it, so a renamed field fails at the boundary.
export const vRuleDoc = v.object({
  _id: v.id("rules"),
  _creationTime: v.number(),
  userId: v.id("users"),
  name: v.string(),
  filter: vRuleFilter,
  mode: v.union(v.literal("instant"), v.literal("digest")),
  channels: v.array(v.union(v.literal("email"), v.literal("imessage"))),
  enabled: v.boolean(),
  source: v.union(v.literal("manual"), v.literal("ai")),
  createdAt: v.number(),
});

const ruleInputArgs = {
  name: v.string(),
  filter: vRuleFilter,
  mode: v.union(v.literal("instant"), v.literal("digest")),
  channels: v.array(v.union(v.literal("email"), v.literal("imessage"))),
};

export const list = query({
  args: {},
  returns: v.array(vRuleDoc),
  handler: async (ctx) => {
    const { userId } = await requireUser(ctx);
    return await ctx.db
      .query("rules")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .collect();
  },
});

// The iMessage agent has no session, it acts for the user its verified phone belongs to.
export const listForUser = internalQuery({
  args: { userId: v.id("users") },
  returns: v.array(vRuleDoc),
  handler: async (ctx, { userId }) => {
    return await ctx.db
      .query("rules")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .collect();
  },
});

export const createForUser = internalMutation({
  args: { userId: v.id("users"), input: vRuleInput, source: v.optional(v.union(v.literal("manual"), v.literal("ai"))) },
  returns: v.id("rules"),
  handler: async (ctx, { userId, input, source }) => {
    const parsed = RuleInput.parse(input);
    return await ctx.db.insert("rules", {
      userId,
      name: parsed.name,
      filter: parsed.filter,
      mode: parsed.mode,
      channels: parsed.channels,
      enabled: true,
      source: source ?? "ai",
      createdAt: Date.now(),
    });
  },
});

export const create = mutation({
  args: ruleInputArgs,
  returns: v.id("rules"),
  handler: async (ctx, args) => {
    const { userId } = await requireUser(ctx);
    const input = RuleInput.parse(args);
    return await ctx.db.insert("rules", {
      userId,
      name: input.name,
      filter: input.filter,
      mode: input.mode,
      channels: input.channels,
      enabled: true,
      source: "manual",
      createdAt: Date.now(),
    });
  },
});

export const update = mutation({
  args: {
    id: v.id("rules"),
    name: v.optional(v.string()),
    filter: v.optional(vRuleFilter),
    mode: v.optional(v.union(v.literal("instant"), v.literal("digest"))),
    channels: v.optional(v.array(v.union(v.literal("email"), v.literal("imessage")))),
    enabled: v.optional(v.boolean()),
  },
  returns: v.null(),
  handler: async (ctx, { id, ...patch }) => {
    const { userId } = await requireUser(ctx);
    const rule = await ctx.db.get("rules", id);
    if (!rule || rule.userId !== userId) throw new Error("Rule not found");
    // Validate the merged rule so a partial edit can never store an invalid filter.
    const merged = RuleInput.parse({
      name: patch.name ?? rule.name,
      filter: patch.filter ?? rule.filter,
      mode: patch.mode ?? rule.mode,
      channels: patch.channels ?? rule.channels,
    });
    await ctx.db.patch("rules", id, {
      ...merged,
      enabled: patch.enabled ?? rule.enabled,
    });
    return null;
  },
});

export const remove = mutation({
  args: { id: v.id("rules") },
  returns: v.null(),
  handler: async (ctx, { id }) => {
    const { userId } = await requireUser(ctx);
    const rule = await ctx.db.get("rules", id);
    if (!rule || rule.userId !== userId) throw new Error("Rule not found");
    await ctx.db.delete("rules", id);
    return null;
  },
});

// A lead rule wants the warning before the phase starts, so it is scheduled, not sent now.
function leadSendAt(filter: RuleFilter, startsAt: number): number | null {
  if (filter.kind !== "cycle") return null;
  const lead = filter.leadMinutes ?? null;
  return lead === null ? null : startsAt - lead * 60_000;
}

export const evaluate = internalMutation({
  args: { eventIds: v.array(v.id("worldEvents")) },
  returns: v.null(),
  handler: async (ctx, { eventIds }) => {
    for (const eventId of eventIds) {
      const event = await ctx.db.get("worldEvents", eventId);
      if (!event) continue;
      // The weekly brief has no event of its own, it listens to the circuit rotation.
      const kinds: RuleFilter["kind"][] =
        event.kind === "circuit" ? ["weeklyBrief"] : [event.kind as RuleFilter["kind"]];
      if (TASK_EVENTS.includes(event.kind)) kinds.push("tasks");
      const rules = (
        await Promise.all(
          kinds.map((kind) =>
            ctx.db
              .query("rules")
              .withIndex("by_kind", (q) => q.eq("filter.kind", kind).eq("enabled", true))
              .collect(),
          ),
        )
      ).flat();

      for (const rule of rules as Doc<"rules">[]) {
        if (!matches(rule.filter as RuleFilter, { kind: event.kind, payload: event.payload })) continue;

        const already = await ctx.db
          .query("notifications")
          .withIndex("by_rule_event", (q) => q.eq("ruleId", rule._id).eq("eventId", eventId))
          .first();
        if (already) continue;

        const sendAt = leadSendAt(rule.filter as RuleFilter, event.startsAt);
        // The warning window is gone, so there is nothing worth writing down.
        if (sendAt !== null && sendAt <= Date.now()) continue;

        let line: string | undefined;
        if (rule.filter.kind === "coda") {
          const owned = await ownedBy(ctx, rule.userId);
          const offers = worthBuying((event.payload as { offers: CodaOffer[] }).offers, owned);
          if (offers.length === 0) continue;
          line = buyLines(offers, owned);
        }
        if (rule.filter.kind === "tasks") {
          const found = alertLine(await viewsFor(ctx, rule.userId), event);
          if (found === null) continue;
          line = found;
        }

        for (const channel of rule.channels) {
          // One unit per delivery, and an over limit match is written down so the user can see it.
          const { ok } = await rateLimiter.limit(ctx, "notifications", { key: rule.userId });
          const notificationId: Id<"notifications"> = await ctx.db.insert("notifications", {
            userId: rule.userId,
            ruleId: rule._id,
            eventId,
            channel,
            mode: rule.mode,
            line,
            status: ok ? "pending" : "skipped",
            error: ok ? undefined : "rate limited",
            createdAt: Date.now(),
          });
          if (ok && rule.mode === "instant") {
            if (sendAt === null) await ctx.scheduler.runAfter(0, internal.notify.send, { notificationId });
            else await ctx.scheduler.runAt(sendAt, internal.notify.send, { notificationId });
          }
        }
      }
    }
    return null;
  },
});
