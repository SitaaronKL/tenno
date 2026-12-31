import { v } from "convex/values";
import { internalAction, internalMutation, query } from "./_generated/server";
import { internal } from "./_generated/api";
import { ACRITHIS_POOL, acrithisWeek } from "../lib/acrithis";
import { announceWares } from "./lib/vendors";

// DE's feed leaves her stock out. Wiki players post the five offers on this page after each reset.
const PAGE =
  "https://wiki.warframe.com/api.php?action=parse&page=Acrithis/Current_Offerings&prop=wikitext&format=json&formatversion=2";
const OFFERS = 5;

// Reads the date and the five names out of the page. Anyone can edit it, so a name outside
// her pool is dropped rather than shown.
export function parseOfferings(wikitext: string): { week: number; wares: string[] } | null {
  const observed = /#vardefine:AcrithisObserved\|([^}]+)\}\}/.exec(wikitext)?.[1];
  const at = Date.parse(`${observed?.trim()} UTC`);
  if (Number.isNaN(at)) return null;
  const names = [...wikitext.matchAll(/#vardefine:AcrithisItem\d+\|([^}]+)\}\}/g)].map((m) => m[1].trim());
  const wares = [...new Set(names)].filter((name) => Object.keys(ACRITHIS_POOL).includes(name)).slice(0, OFFERS);
  return wares.length > 0 ? { week: acrithisWeek(at), wares } : null;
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
      console.warn(`acrithis offerings unavailable: ${error}`);
      return null;
    }
    const report = typeof wikitext === "string" ? parseOfferings(wikitext) : null;
    // A page still dated last week holds last week's stock.
    if (!report || report.week !== acrithisWeek(Date.now())) return null;
    await ctx.runMutation(internal.acrithis.record, report);
    return null;
  },
});

export const record = internalMutation({
  args: { week: v.number(), wares: v.array(v.string()) },
  returns: v.null(),
  handler: async (ctx, { week, wares }) => {
    const rows = await ctx.db.query("acrithisOffers").collect();
    const current = rows.find((row) => row.week === week);
    if (!current) {
      await ctx.db.insert("acrithisOffers", { week, wares });
      await announceWares(ctx, "Acrithis", week, wares);
    } else if (current.wares.join() !== wares.join()) {
      // Players fix a wrong entry now and then, the latest report wins.
      await ctx.db.patch(current._id, { wares });
    }
    // Only this week's stock is ever shown, so the table stays at one row.
    for (const row of rows) if (row.week < week) await ctx.db.delete(row._id);
    return null;
  },
});

// Public, like world state. No clock in a query, the panel checks the week itself.
export const latest = query({
  args: {},
  returns: v.union(v.object({ week: v.number(), wares: v.array(v.string()) }), v.null()),
  handler: async (ctx) => {
    const row = await ctx.db.query("acrithisOffers").withIndex("by_week").order("desc").first();
    return row ? { week: row.week, wares: row.wares } : null;
  },
});
