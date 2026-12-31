import { ConvexError, v } from "convex/values";
import { internalAction, internalMutation, mutation, query } from "./_generated/server";
import type { QueryCtx } from "./_generated/server";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import {
  CODA_BATCH_MS,
  CODA_OWNED_UNTIL,
  CODA_WEAPONS,
  MAX_BONUS,
  MIN_BONUS,
  codaCycle,
  codaKey,
  type CodaBatch,
  type CodaOffer,
  type CodaOwned,
} from "../lib/coda";
import { isGuest } from "./completions";
import { requireUser } from "./lib/auth";

// DE keeps the rolls server side, so these are player reports. WarframeTR collects them and
// fills both batches, the wiki carries the same table by hand.
const TRACKER = "https://warframetr.com/api/warframe/coda";

export const vCodaOffer = v.object({ weapon: v.string(), damage: v.string(), percent: v.number() });

// Keeps only the batch on sale, in the wiki's order, and drops anything malformed.
export function parseTracker(body: unknown, batch: CodaBatch): CodaOffer[] {
  const raw = (body as { batches?: Record<string, Record<string, unknown>> })?.batches?.[batch];
  if (!raw) return [];
  const offers: CodaOffer[] = [];
  for (const { weapon } of CODA_WEAPONS[batch]) {
    const entry = raw[weapon] as { damage?: unknown; percent?: unknown } | undefined;
    if (typeof entry?.damage !== "string" || typeof entry.percent !== "number") continue;
    if (entry.percent < 25 || entry.percent > 60) continue;
    offers.push({ weapon, damage: entry.damage.toLowerCase(), percent: entry.percent });
  }
  return offers;
}

// Right after a swap the tracker still holds this batch's rolls from 8 days ago, and it moves
// one weapon at a time. A roll identical to last cycle's is the old one, so it never counts,
// and a weapon the tracker has nothing new on keeps what we already stored.
export function freshOffers(
  batch: CodaBatch,
  incoming: CodaOffer[],
  stored: CodaOffer[] = [],
  previous: CodaOffer[] = [],
): CodaOffer[] {
  return CODA_WEAPONS[batch].flatMap(({ weapon }) => {
    const old = previous.find((offer) => offer.weapon === weapon);
    const isNew = (offer: CodaOffer) =>
      offer.weapon === weapon && (offer.damage !== old?.damage || offer.percent !== old.percent);
    return incoming.find(isNew) ?? stored.find(isNew) ?? [];
  });
}

export const refresh = internalAction({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    const now = Date.now();
    const cycle = codaCycle(now);
    let body: unknown;
    try {
      const response = await fetch(TRACKER, { headers: { accept: "application/json" } });
      if (!response.ok) throw new Error(`${response.status} ${response.statusText}`);
      body = await response.json();
    } catch (error) {
      // One tracker, run by one person. Missing it leaves the panel on "not reported yet".
      console.warn(`coda tracker unavailable: ${error}`);
      return null;
    }
    const offers = parseTracker(body, cycle.batch);
    if (offers.length === 0) return null;
    await ctx.runMutation(internal.coda.record, { cycleStart: cycle.start, batch: cycle.batch, offers, now });
    return null;
  },
});

export const record = internalMutation({
  args: {
    cycleStart: v.number(),
    batch: v.union(v.literal("A"), v.literal("B")),
    offers: v.array(vCodaOffer),
    now: v.number(),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const previous = await ctx.db
      .query("codaOffers")
      .withIndex("by_cycle", (q) => q.eq("cycleStart", args.cycleStart - 2 * CODA_BATCH_MS))
      .unique();
    const row = await ctx.db
      .query("codaOffers")
      .withIndex("by_cycle", (q) => q.eq("cycleStart", args.cycleStart))
      .unique();
    const offers = freshOffers(args.batch, args.offers, row?.offers, previous?.offers);
    if (!row) {
      if (offers.length === 0) return null;
      await ctx.db.insert("codaOffers", {
        cycleStart: args.cycleStart,
        batch: args.batch,
        offers,
        reportedAt: args.now,
      });
    } else if (JSON.stringify(row.offers) !== JSON.stringify(offers)) {
      // Players correct a misread now and then, the latest report wins.
      await ctx.db.patch(row._id, { offers, reportedAt: args.now });
    }

    // A roll nobody had seen yet is news, and a corrected one is too. An old cycle never is.
    const known = new Set(row?.offers.map((offer) => JSON.stringify(offer)));
    const news = offers.filter((offer) => !known.has(JSON.stringify(offer)));
    const end = args.cycleStart + CODA_BATCH_MS;
    if (news.length > 0 && args.now < end) {
      const eventId = await ctx.db.insert("worldEvents", {
        platform: "pc",
        kind: "coda",
        key: `coda:${args.cycleStart}:${args.now}`,
        startsAt: args.cycleStart,
        expiresAt: end,
        seenAt: args.now,
        payload: { offers: news },
      });
      await ctx.scheduler.runAfter(0, internal.rules.evaluate, { eventIds: [eventId] });
    }

    // Three cycles is enough to spot a carry over, older ones are history nobody reads.
    const old = await ctx.db
      .query("codaOffers")
      .withIndex("by_cycle", (q) => q.lt("cycleStart", args.cycleStart - 3 * CODA_BATCH_MS))
      .collect();
    for (const doc of old) await ctx.db.delete(doc._id);
    return null;
  },
});

// The swap follows the clock, so it is an event even before anyone reports a roll. A tasks rule
// reads it to say which missing weapons are back on sale. Late is fine, a day old is not news.
export const announceSwap = internalMutation({
  args: { now: v.optional(v.number()) },
  returns: v.boolean(),
  handler: async (ctx, args) => {
    const now = args.now ?? Date.now();
    const { batch, start, end } = codaCycle(now);
    if (now - start > 86_400_000) return false;
    const key = `codaSwap:${start}`;
    const seen = await ctx.db
      .query("worldEvents")
      .withIndex("by_platform_kind_key", (q) => q.eq("platform", "pc").eq("kind", "codaSwap").eq("key", key))
      .first();
    if (seen) return false;
    const eventId = await ctx.db.insert("worldEvents", {
      platform: "pc",
      kind: "codaSwap",
      key,
      startsAt: start,
      expiresAt: end,
      seenAt: now,
      payload: { batch },
    });
    await ctx.scheduler.runAfter(0, internal.rules.evaluate, { eventIds: [eventId] });
    return true;
  },
});

// Public, like world state. No clock in a query, so it hands back the newest rows and the
// panel picks the one for its own cycle.
export const recent = query({
  args: {},
  returns: v.array(
    v.object({ cycleStart: v.number(), batch: v.string(), offers: v.array(vCodaOffer), reportedAt: v.number() }),
  ),
  handler: async (ctx) => {
    const rows = await ctx.db.query("codaOffers").withIndex("by_cycle").order("desc").take(2);
    return rows.map(({ cycleStart, batch, offers, reportedAt }) => ({ cycleStart, batch, offers, reportedAt }));
  },
});

// The ticked Coda weapons and the bonus on each. ";" is the character after ":", so this reads
// exactly the coda: keys.
export async function ownedBy(ctx: QueryCtx, userId: Id<"users">): Promise<CodaOwned> {
  const rows = await ctx.db
    .query("completions")
    .withIndex("by_user_key", (q) => q.eq("userId", userId).gte("key", "coda:").lt("key", "coda;"))
    .collect();
  return new Map(rows.map((row) => [row.key.slice("coda:".length), row.percent]));
}

export const myPercents = query({
  args: {},
  returns: v.array(v.object({ weapon: v.string(), percent: v.number() })),
  handler: async (ctx) => {
    const { userId } = await requireUser(ctx);
    const owned = await ownedBy(ctx, userId);
    return [...owned].flatMap(([weapon, percent]) => (percent === undefined ? [] : [{ weapon, percent }]));
  },
});

// Writing down a bonus also says you own the weapon. Null forgets the bonus and keeps the tick.
export const setPercent = mutation({
  args: { weapon: v.string(), percent: v.union(v.number(), v.null()) },
  returns: v.null(),
  handler: async (ctx, args) => {
    const { userId } = await requireUser(ctx);
    if (await isGuest(ctx, userId)) throw new ConvexError("Sign in to save this");
    if (![...CODA_WEAPONS.A, ...CODA_WEAPONS.B].some(({ weapon }) => weapon === args.weapon)) {
      throw new ConvexError("That is not a Coda weapon");
    }
    // Written so NaN fails it too.
    if (args.percent !== null && !(args.percent >= MIN_BONUS && args.percent <= MAX_BONUS)) {
      throw new ConvexError(`A Coda bonus is between ${MIN_BONUS}% and ${MAX_BONUS}%`);
    }
    const percent = args.percent === null ? undefined : Math.round(args.percent * 10) / 10;
    const key = codaKey(args.weapon);
    const row = await ctx.db
      .query("completions")
      .withIndex("by_user_key", (q) => q.eq("userId", userId).eq("key", key))
      .unique();
    if (row) await ctx.db.patch(row._id, { percent });
    else {
      await ctx.db.insert("completions", {
        userId,
        key,
        expiresAt: CODA_OWNED_UNTIL,
        doneAt: Date.now(),
        percent,
      });
    }
    return null;
  },
});
