import { convexTest } from "convex-test";
import { describe, expect, it } from "vitest";

import { CODA_BATCH_MS } from "../lib/coda";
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
