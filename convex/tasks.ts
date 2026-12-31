import { ConvexError, v } from "convex/values";
import { internalMutation, internalQuery, mutation, query } from "./_generated/server";
import type { MutationCtx, QueryCtx } from "./_generated/server";
import type { Doc, Id } from "./_generated/dataModel";
import { CODA_OWNED_UNTIL, codaKey } from "../lib/coda";
import { PRESETS, buildView, findByName, type TaskKind, type TaskView } from "../lib/tasks";
import { ownedBy } from "./coda";
import { isGuest } from "./completions";
import { requireUser } from "./lib/auth";
import { vTaskKind, vTaskStep } from "./lib/validators";

const MAX_TASKS = 50;
const MAX_STEPS = 60;

const vElement = v.union(
  v.literal("Impact"),
  v.literal("Heat"),
  v.literal("Cold"),
  v.literal("Electricity"),
  v.literal("Toxin"),
  v.literal("Magnetic"),
  v.literal("Radiation"),
);

const vView = v.object({
  id: v.id("tasks"),
  kind: vTaskKind,
  title: v.string(),
  steps: v.array(
    v.object({
      name: v.string(),
      want: v.number(),
      group: v.optional(v.string()),
      item: v.optional(v.string()),
      elements: v.optional(v.array(vElement)),
      have: v.number(),
      synced: v.boolean(),
    }),
  ),
  stock: v.array(v.object({ name: v.string(), have: v.number(), need: v.number() })),
  done: v.number(),
  total: v.number(),
});

type StoredView = TaskView & { id: Id<"tasks"> };
type Step = { name: string; want: number };

async function tasksOf(ctx: QueryCtx, userId: Id<"users">): Promise<Doc<"tasks">[]> {
  return await ctx.db
    .query("tasks")
    .withIndex("by_user", (q) => q.eq("userId", userId))
    .collect();
}

// The ids the player has leveled, when they synced their account on the Mastery page.
async function leveled(ctx: QueryCtx, userId: Id<"users">): Promise<Set<string>> {
  const profile = await ctx.db
    .query("profiles")
    .withIndex("by_user", (q) => q.eq("userId", userId))
    .first();
  const playerId = profile?.masteryPlayerId;
  if (!playerId) return new Set();
  const cache = await ctx.db
    .query("profileCache")
    .withIndex("by_player", (q) => q.eq("playerId", playerId))
    .unique();
  return new Set(cache?.xpByItem.filter((row) => row.xp > 0).map((row) => row.uniqueName));
}

export async function viewsFor(ctx: QueryCtx, userId: Id<"users">): Promise<StoredView[]> {
  const tasks = await tasksOf(ctx, userId);
  const has = (...kinds: TaskKind[]) => tasks.some((task) => kinds.includes(task.kind));
  const synced = has("kuva", "tenet", "incarnon") ? await leveled(ctx, userId) : new Set<string>();
  // The Coda box and this list must never disagree, so both read the same ticks.
  const coda = has("coda") ? await ownedBy(ctx, userId) : new Map<string, number | undefined>();
  return tasks.map((task) => {
    const have =
      task.kind === "coda"
        ? new Map([...coda.keys()].map((name) => [name, 1]))
        : new Map(task.counts.map((count) => [count.name, count.have]));
    return { id: task._id, ...buildView(task, have, synced) };
  });
}

function cleanSteps(title: string, steps: Step[]): Step[] {
  // A task with no steps is one box to tick, named after itself.
  const source = steps.length > 0 ? steps : [{ name: title, want: 1 }];
  const byName = new Map<string, Step>();
  for (const step of source) {
    const name = step.name.trim().slice(0, 80);
    if (name === "") continue;
    const want = Number.isFinite(step.want) ? Math.max(1, Math.round(step.want)) : 1;
    byName.set(name.toLowerCase(), { name, want });
  }
  return [...byName.values()].slice(0, MAX_STEPS);
}

async function addTask(
  ctx: MutationCtx,
  userId: Id<"users">,
  input: { kind: TaskKind; title?: string; steps?: Step[] },
): Promise<Id<"tasks">> {
  if (await isGuest(ctx, userId)) throw new ConvexError("Sign in to save this");
  const { kind } = input;
  const tasks = await tasksOf(ctx, userId);
  const title = kind === "custom" ? (input.title ?? "").trim().slice(0, 80) : PRESETS[kind].title;
  if (title === "") throw new ConvexError("Name the task first");

  const same = tasks.find((task) => task.kind === kind && task.title.toLowerCase() === title.toLowerCase());
  if (same) {
    // Asking for the same list again adds what is new to it and never resets a count.
    if (kind === "custom" && input.steps?.length) {
      const old = same.steps ?? [];
      const known = new Set(old.map((step) => step.name.toLowerCase()));
      const fresh = cleanSteps(title, input.steps).filter((step) => !known.has(step.name.toLowerCase()));
      await ctx.db.patch(same._id, { steps: [...old, ...fresh].slice(0, MAX_STEPS) });
    }
    return same._id;
  }
  if (tasks.length >= MAX_TASKS) throw new ConvexError("That is a lot of tasks, finish or remove one first");
  return await ctx.db.insert("tasks", {
    userId,
    kind,
    title,
    ...(kind === "custom" ? { steps: cleanSteps(title, input.steps ?? []) } : {}),
    counts: [],
    createdAt: Date.now(),
  });
}

async function setCount(ctx: MutationCtx, userId: Id<"users">, view: StoredView, name: string, have: number) {
  if (![...view.steps, ...view.stock].some((step) => step.name === name)) {
    throw new ConvexError("That is not on this task");
  }
  if (!Number.isFinite(have)) throw new ConvexError("That is not a number");
  const next = Math.max(0, Math.round(have));
  if (view.kind === "coda") {
    const row = await ctx.db
      .query("completions")
      .withIndex("by_user_key", (q) => q.eq("userId", userId).eq("key", codaKey(name)))
      .unique();
    if (row && next === 0) await ctx.db.delete(row._id);
    if (!row && next > 0) {
      await ctx.db.insert("completions", {
        userId,
        key: codaKey(name),
        expiresAt: CODA_OWNED_UNTIL,
        doneAt: Date.now(),
      });
    }
    return;
  }
  // Read again, one call from the agent can write several counts.
  const task = await ctx.db.get(view.id);
  if (!task) return;
  const rest = task.counts.filter((count) => count.name !== name);
  await ctx.db.patch(view.id, { counts: next > 0 ? [...rest, { name, have: next }] : rest });
}

async function ownView(ctx: MutationCtx, userId: Id<"users">, id: Id<"tasks">): Promise<StoredView> {
  const view = (await viewsFor(ctx, userId)).find((task) => task.id === id);
  // The same answer for a missing task and for somebody else's.
  if (!view) throw new ConvexError("No such task");
  return view;
}

export const list = query({
  args: {},
  returns: v.array(vView),
  handler: async (ctx) => {
    const { userId } = await requireUser(ctx);
    return await viewsFor(ctx, userId);
  },
});

export const add = mutation({
  args: { kind: vTaskKind, title: v.optional(v.string()), steps: v.optional(v.array(vTaskStep)) },
  returns: v.id("tasks"),
  handler: async (ctx, args) => {
    const { userId } = await requireUser(ctx);
    return await addTask(ctx, userId, args);
  },
});

export const setHave = mutation({
  args: { id: v.id("tasks"), name: v.string(), have: v.number() },
  returns: v.null(),
  handler: async (ctx, { id, name, have }) => {
    const { userId } = await requireUser(ctx);
    await setCount(ctx, userId, await ownView(ctx, userId, id), name, have);
    return null;
  },
});

export const remove = mutation({
  args: { id: v.id("tasks") },
  returns: v.null(),
  handler: async (ctx, { id }) => {
    const { userId } = await requireUser(ctx);
    await ctx.db.delete((await ownView(ctx, userId, id)).id);
    return null;
  },
});

// The agent has no session, its thread says which user it acts for. Same rules as above.
export const listForUser = internalQuery({
  args: { userId: v.id("users") },
  returns: v.array(vView),
  handler: async (ctx, { userId }) => await viewsFor(ctx, userId),
});

export const addForUser = internalMutation({
  args: {
    userId: v.id("users"),
    kind: vTaskKind,
    title: v.optional(v.string()),
    steps: v.optional(v.array(vTaskStep)),
  },
  returns: v.id("tasks"),
  handler: async (ctx, { userId, ...input }) => await addTask(ctx, userId, input),
});

function findTask(views: StoredView[], said: string): StoredView | null {
  const byKind = views.find((view) => view.kind === said && view.kind !== "custom");
  if (byKind) return byKind;
  const titles = findByName(views.map((view) => view.title), said);
  return titles.length === 1 ? (views.find((view) => view.title === titles[0]) ?? null) : null;
}

const noTask = (views: StoredView[]) =>
  views.length === 0 ? "No tasks yet" : `No single task by that name. The tasks are: ${views.map((view) => view.title).join(", ")}`;

export const updateForUser = internalMutation({
  args: {
    userId: v.id("users"),
    task: v.string(),
    updates: v.array(v.object({ name: v.string(), have: v.optional(v.number()), add: v.optional(v.number()) })),
  },
  returns: v.object({
    error: v.optional(v.string()),
    changed: v.array(v.string()),
    // A name that fits nothing, or more than one thing, is handed back rather than guessed.
    unclear: v.array(v.object({ said: v.string(), options: v.array(v.string()) })),
  }),
  handler: async (ctx, { userId, task, updates }) => {
    const views = await viewsFor(ctx, userId);
    const view = findTask(views, task);
    if (!view) return { error: noTask(views), changed: [], unclear: [] };
    const have = new Map([...view.steps, ...view.stock].map((step) => [step.name, step.have]));
    const changed: string[] = [];
    const unclear: { said: string; options: string[] }[] = [];
    for (const update of updates) {
      const options = findByName([...have.keys()], update.name);
      if (options.length !== 1 || (update.have === undefined && update.add === undefined)) {
        unclear.push({ said: update.name, options });
        continue;
      }
      const [name] = options;
      const next = Math.max(0, update.have ?? (have.get(name) ?? 0) + (update.add ?? 0));
      await setCount(ctx, userId, view, name, next);
      have.set(name, next);
      changed.push(`${name}: ${next}`);
    }
    return { changed, unclear };
  },
});

export const removeForUser = internalMutation({
  args: { userId: v.id("users"), task: v.string() },
  returns: v.string(),
  handler: async (ctx, { userId, task }) => {
    const views = await viewsFor(ctx, userId);
    const view = findTask(views, task);
    if (!view) return noTask(views);
    await ctx.db.delete(view.id);
    return `Removed ${view.title}`;
  },
});
