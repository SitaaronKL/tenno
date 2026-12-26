import { v } from "convex/values";
import { internalAction, internalMutation, query } from "./_generated/server";
import { internal } from "./_generated/api";
import { CODA_BATCH_MS, CODA_WEAPONS, codaCycle, type CodaBatch, type CodaOffer } from "../lib/coda";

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

    // Three cycles is enough to spot a carry over, older ones are history nobody reads.
    const old = await ctx.db
      .query("codaOffers")
      .withIndex("by_cycle", (q) => q.lt("cycleStart", args.cycleStart - 3 * CODA_BATCH_MS))
      .collect();
    for (const doc of old) await ctx.db.delete(doc._id);
    return null;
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
