import { v } from "convex/values";
import { internalAction, internalMutation, query } from "./_generated/server";
import { internal } from "./_generated/api";
import { acrithisWeek } from "../lib/acrithis";
import { NATAHGASA_ALWAYS, NATAHGASA_POOL, NATAHGASA_RESOURCES } from "../lib/natahgasa";
import { announceWares } from "./lib/vendors";
import type { NatahgasaCost, NatahgasaOffer } from "../lib/natahgasa";

// DE's feed leaves her stock out. Her Current Offerings subpage has no prices and skipped a week,
// so this reads the main page, which players update right after each reset.
const PAGE =
  "https://wiki.warframe.com/api.php?action=parse&page=Natahgasa&prop=wikitext&format=json&formatversion=2";
const DAY_MS = 86_400_000;

const offer = v.object({
  item: v.string(),
  costs: v.array(v.object({ resource: v.string(), amount: v.number() })),
});

// The heading gives a month and a day but no year, so a date still ahead belongs to last year.
function reportedAt(heading: string, now: number): number | null {
  const [, month, day] = /Updated\s+([A-Za-z]+),?\s+(\d{1,2})/.exec(heading) ?? [];
  if (!month) return null;
  const year = new Date(now).getUTCFullYear();
  const at = Date.parse(`${month} ${day}, ${year} UTC`);
  if (Number.isNaN(at)) return null;
  return at > now + DAY_MS ? Date.parse(`${month} ${day}, ${year - 1} UTC`) : at;
}

// {{OfferingsBox|picture|link|name|currency|cost|currency2=...|cost2=...}}, the link is the plain item name.
function parseBox(body: string): NatahgasaOffer | null {
  const parts = body.split("|").map((part) => part.trim());
  const named = new Map(parts.filter((part) => part.includes("=")).map((part) => part.split("=", 2) as [string, string]));
  const [, item, , resource, amount] = parts.filter((part) => !part.includes("="));
  const pairs = [[resource, amount]];
  if (named.has("currency2")) pairs.push([named.get("currency2")!, named.get("cost2") ?? ""]);
  const costs: NatahgasaCost[] = pairs.map(([name, count]) => ({
    resource: name ?? "",
    amount: Number((count ?? "").replaceAll(",", "")),
  }));
  // Anyone can edit the page, so a ware or a price that makes no sense is dropped rather than shown.
  const sound = costs.every((cost) => NATAHGASA_RESOURCES.has(cost.resource) && Number.isInteger(cost.amount) && cost.amount > 0);
  if (!NATAHGASA_POOL.has(item ?? "") || !sound) {
    console.warn(`natahgasa ware skipped: ${body}`);
    return null;
  }
  return { item, costs };
}

export function parseWares(wikitext: string, now: number): { week: number; offers: NatahgasaOffer[] } | null {
  const text = wikitext.replace(/<!--[\s\S]*?-->/g, "");
  const [, heading, rest] = /Weekly Rotation([^\n]*)\n([\s\S]*)/.exec(text) ?? [];
  const at = reportedAt(heading ?? "", now);
  if (at === null) return null;
  // Everything after this heading is stock from earlier weeks.
  const current = rest.split("Previously-Offered")[0];
  const offers = new Map<string, NatahgasaOffer>();
  for (const [, body] of current.matchAll(/\{\{OfferingsBox\|([^{}]+)\}\}/g)) {
    const found = parseBox(body);
    if (found && !offers.has(found.item)) offers.set(found.item, found);
  }
  return offers.size > 0 ? { week: acrithisWeek(at), offers: [...offers.values()] } : null;
}

export const refresh = internalAction({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    let wikitext: unknown;
    try {
      const response = await fetch(PAGE, { headers: { accept: "application/json" } });
      if (!response.ok) throw new Error(`${response.status} ${response.statusText}`);
      wikitext = ((await response.json()) as { parse?: { wikitext?: unknown } }).parse?.wikitext;
    } catch (error) {
      // Missing the wiki leaves the row on "not reported yet", which is true.
      console.warn(`natahgasa wares unavailable: ${error}`);
      return null;
    }
    const now = Date.now();
    const report = typeof wikitext === "string" ? parseWares(wikitext, now) : null;
    // A page still dated last week holds last week's stock.
    if (!report || report.week !== acrithisWeek(now)) return null;
    await ctx.runMutation(internal.natahgasa.record, report);
    return null;
  },
});

export const record = internalMutation({
  args: { week: v.number(), offers: v.array(offer) },
  returns: v.null(),
  handler: async (ctx, { week, offers }) => {
    const rows = await ctx.db.query("natahgasaOffers").collect();
    const current = rows.find((row) => row.week === week);
    if (!current) {
      await ctx.db.insert("natahgasaOffers", { week, offers });
      // What she sells every week is never news.
      const rare = offers.map((ware) => ware.item).filter((item) => !NATAHGASA_ALWAYS.includes(item));
      await announceWares(ctx, "Natahgasa", week, rare);
    } else if (JSON.stringify(current.offers) !== JSON.stringify(offers)) {
      // Players fix a wrong price now and then, the latest report wins.
      await ctx.db.patch(current._id, { offers });
    }
    // Only this week's stock is ever shown, so the table stays at one row.
    for (const row of rows) if (row.week < week) await ctx.db.delete(row._id);
    return null;
  },
});

// Public, like world state. No clock in a query, the panel checks the week itself.
export const latest = query({
  args: {},
  returns: v.union(v.object({ week: v.number(), offers: v.array(offer) }), v.null()),
  handler: async (ctx) => {
    const row = await ctx.db.query("natahgasaOffers").withIndex("by_week").order("desc").first();
    return row ? { week: row.week, offers: row.offers } : null;
  },
});
