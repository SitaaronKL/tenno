import { convexTest } from "convex-test";
import rateLimiter from "@convex-dev/rate-limiter/test";
import { describe, expect, it } from "vitest";
import { api, internal } from "./_generated/api";
import schema from "./schema";
import { CODA_ANCHOR, CODA_BATCH_MS } from "../lib/coda";
import { acrithisWeek } from "../lib/acrithis";
import { PRESETS } from "../lib/tasks";

const modules = import.meta.glob("./**/*.ts");

async function setup(anonymous = false) {
  const t = convexTest(schema, modules);
  rateLimiter.register(t);
  const userId = await t.run((ctx) =>
    ctx.db.insert("users", anonymous ? { isAnonymous: true } : { email: "tenno@example.com" }),
  );
  return { t, userId, as: t.withIdentity({ subject: userId }) };
}

describe("the Tasks list", () => {
  it("adds a ready made list once and keeps its counts", async () => {
    const { as } = await setup();
    const id = await as.mutation(api.tasks.add, { kind: "tenet" });
    await as.mutation(api.tasks.setHave, { id, name: "Tenet Cycron", have: 1 });
    expect(await as.mutation(api.tasks.add, { kind: "tenet" })).toBe(id);
    expect(await as.query(api.tasks.list, {})).toMatchObject([{ title: "Tenet weapons", done: 1, total: 16 }]);
  });

  it("reads and writes the same ticks as the Coda box", async () => {
    const { as } = await setup();
    await as.mutation(api.coda.setPercent, { weapon: "Coda Mire", percent: 40 });
    const id = await as.mutation(api.tasks.add, { kind: "coda" });
    expect((await as.query(api.tasks.list, {}))[0].done).toBe(1);
    // Saying you have it again must not cost the bonus already written down.
    await as.mutation(api.tasks.setHave, { id, name: "Coda Mire", have: 1 });
    expect(await as.query(api.coda.myPercents, {})).toEqual([{ weapon: "Coda Mire", percent: 40 }]);
    await as.mutation(api.tasks.setHave, { id, name: "Coda Pox", have: 1 });
    expect(await as.query(api.completions.list, {})).toContain("coda:Coda Pox");
    await as.mutation(api.tasks.setHave, { id, name: "Coda Pox", have: 0 });
    expect(await as.query(api.completions.list, {})).not.toContain("coda:Coda Pox");
  });

  it("ticks weapons from a synced Mastery profile", async () => {
    const { t, userId, as } = await setup();
    const nukor = PRESETS.kuva.steps.find((step) => step.name === "Kuva Nukor")!.item!;
    await t.run(async (ctx) => {
      const playerId = "a".repeat(24);
      await ctx.db.insert("profiles", {
        userId,
        email: "",
        timezone: "UTC",
        digestHour: 9,
        platform: "pc",
        masteryPlayerId: playerId,
      });
      await ctx.db.insert("profileCache", {
        playerId,
        fetchedAt: 0,
        displayName: "Tenno",
        masteryRank: 1,
        nodesCompleted: 0,
        xpByItem: [{ uniqueName: nukor, xp: 5 }],
      });
    });
    await as.mutation(api.tasks.add, { kind: "kuva" });
    expect((await as.query(api.tasks.list, {}))[0].done).toBe(1);
  });

  it("refuses a guest, a stranger, a blank name and an item that is not on the task", async () => {
    const guest = await setup(true);
    await expect(guest.as.mutation(api.tasks.add, { kind: "kuva" })).rejects.toThrow(/Sign in/);

    const { t, as } = await setup();
    await expect(as.mutation(api.tasks.add, { kind: "custom", title: "  " })).rejects.toThrow(/Name the task/);
    const id = await as.mutation(api.tasks.add, { kind: "kuva" });
    await expect(as.mutation(api.tasks.setHave, { id, name: "Boar", have: 1 })).rejects.toThrow(/not on this task/);
    const other = await t.run((ctx) => ctx.db.insert("users", { email: "other@example.com" }));
    const stranger = t.withIdentity({ subject: other });
    await expect(stranger.mutation(api.tasks.remove, { id })).rejects.toThrow(/No such task/);
    expect(await stranger.query(api.tasks.list, {})).toEqual([]);
  });
});

describe("the agent's edits", () => {
  it("takes names as people say them, adds on top, and hands back what it cannot place", async () => {
    const { t, userId, as } = await setup();
    await t.mutation(internal.tasks.addForUser, { userId, kind: "tauron" });
    const result = await t.mutation(internal.tasks.updateForUser, {
      userId,
      task: "tauron strikes",
      updates: [
        { name: "lyroic bridge", have: 40 },
        { name: "Lyroic Bridge", add: 12 },
        { name: "lorak", have: 1 },
      ],
    });
    expect(result.changed).toEqual(["Lyroic Bridge: 40", "Lyroic Bridge: 52"]);
    expect(result.unclear).toEqual([
      { said: "lorak", options: ["Lorak strike (Zenurik)", "Lorak nodes maxed (Zenurik)"] },
    ]);
    expect((await as.query(api.tasks.list, {}))[0].stock[0]).toEqual({ name: "Lyroic Bridge", have: 52, need: 864 });
  });

  it("merges new items into a custom task, and says which tasks exist when it finds none", async () => {
    const { t, userId, as } = await setup();
    const input = { userId, kind: "custom" as const, title: "Shards" };
    await t.mutation(internal.tasks.addForUser, { ...input, steps: [{ name: "Violet Archon Shard", want: 2 }] });
    await t.mutation(internal.tasks.addForUser, { ...input, steps: [{ name: "Topaz Archon Shard", want: 1 }] });
    expect((await as.query(api.tasks.list, {}))[0].total).toBe(2);
    expect(await t.mutation(internal.tasks.removeForUser, { userId, task: "tenet" })).toContain("Shards");
    expect(await t.mutation(internal.tasks.removeForUser, { userId, task: "shards" })).toBe("Removed Shards");
    expect(await as.query(api.tasks.list, {})).toEqual([]);
  });
});

describe("the tasks alert", () => {
  async function withRule() {
    const env = await setup();
    await env.t.run((ctx) =>
      ctx.db.insert("rules", {
        userId: env.userId,
        name: "Tasks",
        filter: { kind: "tasks" },
        // Digest, so nothing is handed to a provider here.
        mode: "digest",
        channels: ["email"],
        enabled: true,
        source: "manual",
        createdAt: 0,
      }),
    );
    const sent = async () => {
      await env.t.finishAllScheduledFunctions(() => {});
      return (await env.t.run((ctx) => ctx.db.query("notifications").collect())).map((row) => row.line);
    };
    return { ...env, sent };
  }

  it("speaks once per swap, and only for weapons still missing", async () => {
    const { t, as, sent } = await withRule();
    const id = await as.mutation(api.tasks.add, { kind: "coda" });
    for (const { name } of PRESETS.coda.steps) {
      if (name !== "Coda Tysis") await as.mutation(api.tasks.setHave, { id, name, have: 1 });
    }
    const batchB = CODA_ANCHOR + CODA_BATCH_MS;
    expect(await t.mutation(internal.coda.announceSwap, { now: batchB - 1 })).toBe(false);
    expect(await t.mutation(internal.coda.announceSwap, { now: batchB + 60_000 })).toBe(true);
    expect(await t.mutation(internal.coda.announceSwap, { now: batchB + 3_660_000 })).toBe(false);
    expect(await sent()).toEqual(["Eleanor has Coda weapons you're missing: Coda Tysis. 10 Live Heartcells"]);
    // Batch A holds nothing this player needs.
    await t.mutation(internal.coda.announceSwap, { now: batchB + CODA_BATCH_MS });
    expect(await sent()).toHaveLength(1);
  });

  it("speaks when a weekly vendor has something on the list, not for her usual stock", async () => {
    const { t, as, sent } = await withRule();
    for (const title of ["Umbra Forma", "Kuva"]) await as.mutation(api.tasks.add, { kind: "custom", title });
    const costs = [{ resource: "Chips", amount: 1 }];
    const report = {
      week: acrithisWeek(Date.now()),
      offers: ["Umbra Forma", "Kuva"].map((item) => ({ item, costs })),
    };
    await t.mutation(internal.natahgasa.record, report);
    await t.mutation(internal.natahgasa.record, report);
    expect(await sent()).toEqual(["Umbra Forma: Natahgasa this week"]);
  });
});
