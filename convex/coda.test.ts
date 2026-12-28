import rateLimiter from "@convex-dev/rate-limiter/test";
import { convexTest } from "convex-test";
import { describe, expect, it } from "vitest";

import { CODA_BATCH_MS, CODA_OWNED_UNTIL } from "../lib/coda";
import { api, internal } from "./_generated/api";
import { freshOffers, parseTracker } from "./coda";
import schema from "./schema";

const modules = import.meta.glob("./**/*.ts");

// Trimmed from WarframeTR's answer on Dec 23 2026.
const body = {
  batches: {
    A: { "Coda Mire": { percent: 57.9, damage: "toxin" } },
    B: {
      "Coda Bassocyst": { percent: 31.7, damage: "toxin" },
      "Coda Bubonico": { percent: 56.4, damage: "Impact" },
      "Coda Tysis": { percent: 99, damage: "magnetic" },
      "Coda Hirudo": { percent: "30.7", damage: "toxin" },
      "Not A Coda": { percent: 40, damage: "heat" },
    },
  },
};

describe("parseTracker", () => {
  it("reads the batch on sale in the wiki's order and drops what cannot be a roll", () => {
    expect(parseTracker(body, "B")).toEqual([
      { weapon: "Coda Bassocyst", damage: "toxin", percent: 31.7 },
      { weapon: "Coda Bubonico", damage: "impact", percent: 56.4 },
    ]);
  });

  it("answers nothing for a body it does not know", () => {
    expect(parseTracker({ error: "nope" }, "A")).toEqual([]);
    expect(parseTracker(null, "A")).toEqual([]);
  });
});

describe("freshOffers", () => {
  const mire = { weapon: "Coda Mire", damage: "toxin", percent: 57.9 };
  const pox = { weapon: "Coda Pox", damage: "radiation", percent: 31.9 };
  const newPox = { weapon: "Coda Pox", damage: "impact", percent: 25.2 };

  it("drops last cycle's rolls still sitting in the tracker, one weapon at a time", () => {
    expect(freshOffers("A", [pox, mire], [], [pox, mire])).toEqual([]);
    expect(freshOffers("A", [newPox, mire], [], [pox, mire])).toEqual([newPox]);
  });

  it("keeps a stored roll the tracker has not caught up with", () => {
    expect(freshOffers("A", [pox, mire], [newPox], [pox, mire])).toEqual([newPox]);
  });

  it("clears a stored roll that turns out to be last cycle's", () => {
    expect(freshOffers("A", [newPox], [pox, mire], [pox, mire])).toEqual([newPox]);
  });

  it("takes any roll with nothing to compare", () => {
    expect(freshOffers("A", [mire])).toEqual([mire]);
  });
});

describe("record", () => {
  it("never lets a lagging tracker put the old rolls back", async () => {
    const t = convexTest(schema, modules);
    const start = Date.UTC(2026, 11, 26);
    const old = [{ weapon: "Coda Mire", damage: "toxin", percent: 57.9 }];
    const seen = [{ weapon: "Coda Mire", damage: "heat", percent: 25.1 }];
    const record = (cycleStart: number, offers: typeof old) =>
      t.mutation(internal.coda.record, { cycleStart, batch: "A", offers, now: start });

    await record(start - 2 * CODA_BATCH_MS, old);
    await record(start, old);
    expect((await t.query(api.coda.recent, {})).map((r) => r.cycleStart)).toEqual([start - 2 * CODA_BATCH_MS]);
    await record(start, seen);
    await record(start, old);
    expect((await t.query(api.coda.recent, {}))[0]).toMatchObject({ cycleStart: start, offers: seen });
  });
});

describe("your own bonuses", () => {
  it("saves one on the tick, ticks a weapon that was not, and dies with the tick", async () => {
    const t = convexTest(schema, modules);
    const userId = await t.run((ctx) => ctx.db.insert("users", { email: "tenno@example.com" }));
    const as = t.withIdentity({ subject: userId });
    const weapon = "Coda Mire";

    await as.mutation(api.coda.setPercent, { weapon, percent: 40.04 });
    expect(await as.query(api.completions.list, {})).toEqual(["coda:Coda Mire"]);
    expect(await as.query(api.coda.myPercents, {})).toEqual([{ weapon, percent: 40 }]);

    await as.mutation(api.coda.setPercent, { weapon, percent: null });
    expect(await as.query(api.completions.list, {})).toEqual(["coda:Coda Mire"]);
    expect(await as.query(api.coda.myPercents, {})).toEqual([]);

    await as.mutation(api.coda.setPercent, { weapon, percent: 40 });
    await as.mutation(api.completions.toggle, { key: "coda:Coda Mire", expiresAt: CODA_OWNED_UNTIL });
    expect(await as.query(api.coda.myPercents, {})).toEqual([]);
  });

  it("refuses a guest, a bonus out of range and a weapon that is not a Coda", async () => {
    const t = convexTest(schema, modules);
    const [guest, user] = await t.run(async (ctx) => [
      await ctx.db.insert("users", { isAnonymous: true }),
      await ctx.db.insert("users", { email: "tenno@example.com" }),
    ]);
    const as = t.withIdentity({ subject: user });
    await expect(
      t.withIdentity({ subject: guest }).mutation(api.coda.setPercent, { weapon: "Coda Mire", percent: 40 }),
    ).rejects.toThrow(/Sign in/);
    await expect(as.mutation(api.coda.setPercent, { weapon: "Coda Mire", percent: 61 })).rejects.toThrow(/between/);
    await expect(as.mutation(api.coda.setPercent, { weapon: "Coda Mire", percent: NaN })).rejects.toThrow();
    await expect(as.mutation(api.coda.setPercent, { weapon: "Boar", percent: 40 })).rejects.toThrow(/not a Coda/);
  });
});

describe("the Coda alert", () => {
  const start = Date.UTC(2026, 11, 26);

  async function setup(percent: number) {
    const t = convexTest(schema, modules);
    rateLimiter.register(t);
    await t.run(async (ctx) => {
      const userId = await ctx.db.insert("users", { email: "tenno@example.com" });
      await ctx.db.insert("rules", {
        userId,
        name: "Coda",
        filter: { kind: "coda" },
        // Digest, so nothing is handed to a provider here.
        mode: "digest",
        channels: ["email"],
        enabled: true,
        source: "manual",
        createdAt: start,
      });
      await ctx.db.insert("completions", {
        userId,
        key: "coda:Coda Mire",
        expiresAt: CODA_OWNED_UNTIL,
        doneAt: start,
        percent,
      });
    });
    const record = async (offers: { weapon: string; damage: string; percent: number }[], now = start + 1) => {
      await t.mutation(internal.coda.record, { cycleStart: start, batch: "A", offers, now });
      await t.finishAllScheduledFunctions(() => {});
      return await t.run((ctx) => ctx.db.query("notifications").collect());
    };
    return { t, record };
  }

  const mire = { weapon: "Coda Mire", damage: "heat", percent: 25.1 };
  const pox = { weapon: "Coda Pox", damage: "impact", percent: 25.2 };

  it("speaks once per roll, however often the tracker is read", async () => {
    const { t, record } = await setup(53);
    const [first, ...rest] = await record([mire]);
    expect(rest).toEqual([]);
    expect(first.line).toBe("Buy the Coda Mire: Heat 25.1%, fuses yours to 60%");
    const delivery = await t.query(internal.notify.loadDelivery, { notificationId: first._id });
    expect(delivery?.line).toBe(first.line);

    expect(await record([mire], start + 2)).toHaveLength(1);
    // A new weapon turning up later does not bring the first one along again.
    expect(await record([mire, pox], start + 3)).toHaveLength(1);
  });

  it("stays quiet when no roll gets there, and when the batch is already gone", async () => {
    expect(await (await setup(40)).record([mire, pox])).toEqual([]);
    expect(await (await setup(53)).record([mire], start + CODA_BATCH_MS)).toEqual([]);
  });
});
