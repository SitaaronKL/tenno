import { createTool } from "@convex-dev/agent";
import { z } from "zod";
import { api, internal } from "../_generated/api";
import type { Doc, Id } from "../_generated/dataModel";
import { RuleInput } from "../../lib/contracts/rule";
import type { WorldState } from "../../lib/contracts/worldstate";
import type { SearchResult } from "../wiki";
import type { BuildDraftResult } from "./buildDrafter";
import { acrithisWeek } from "../../lib/acrithis";
import { PRESET_KINDS, framesToWear, hits, leftOf, nextUp, offersNow, sectionsOf, type Offer } from "../../lib/tasks";

// Every execute is annotated, otherwise the tools and the generated api infer through each other.

export const getWorldState = createTool({
  description: "Get the current Warframe world state: fissures, alerts, invasions, sorties, cycles, Baro.",
  inputSchema: z.object({}),
  execute: async (ctx): Promise<WorldState | null> => {
    return (await ctx.runQuery(api.worldstate.get, { platform: "pc" })) as WorldState | null;
  },
});

// The thread carries the user, so the same tools work in the web chat and over iMessage.
function owner(ctx: { userId?: string }): Id<"users"> {
  if (!ctx.userId) throw new Error("This chat is not linked to an account");
  return ctx.userId as Id<"users">;
}

export const listRules = createTool({
  description: "List the notification rules the user already has.",
  inputSchema: z.object({}),
  execute: async (ctx): Promise<Doc<"rules">[]> => {
    return (await ctx.runQuery(internal.rules.listForUser, { userId: owner(ctx) })) as Doc<"rules">[];
  },
});

export const createRule = createTool({
  description:
    "Create a notification rule for the user. Confirm the details with the user before calling this.",
  inputSchema: RuleInput,
  execute: async (ctx, input): Promise<{ id: Id<"rules">; name: string }> => {
    const id: Id<"rules"> = await ctx.runMutation(internal.rules.createForUser, {
      userId: owner(ctx),
      input,
    });
    return { id, name: input.name };
  },
});

export const sendTestNotification = createTool({
  description:
    "Send the user a test notification so they can see one arrive. Offer it right after creating " +
    "a rule. Returns what happened, relay that in your own words.",
  inputSchema: z.object({ channel: z.enum(["email", "imessage"]) }),
  execute: async (ctx, { channel }): Promise<string> => {
    return await ctx.runAction(internal.notify.sendTest, { userId: owner(ctx), channel });
  },
});

export const draftBuild = createTool({
  description:
    "Propose a mod loadout for a warframe or weapon that serves a goal in plain English. Returns a build " +
    "the user can open in the editor, nothing is saved.",
  inputSchema: z.object({
    item: z.string().describe("the warframe or weapon, for example Rhino"),
    goal: z.string().describe("what the build is for, for example survive Steel Path"),
  }),
  execute: async (ctx, { item, goal }): Promise<BuildDraftResult> => {
    return await ctx.runAction(internal.agent.buildDrafter.draftForUser, {
      userId: owner(ctx),
      item,
      goal,
    });
  },
});

type TaskSummary = {
  task: string;
  done: string;
  next: string;
  onOfferNow: string[];
  left: string[];
  resources: string[];
  wear: string[];
};

export const listTasks = createTool({
  description:
    "The user's Tasks list, the long grinds they are working through: what is left on each, the next step, " +
    "and anything on it that is on offer right now. A weapon has its recommended bonus element in brackets, best " +
    "first, and wear is the Warframes that give each element when they spawn the Lich or Sister. Use it for what should I farm, what am I missing, how far am I.",
  inputSchema: z.object({}),
  execute: async (ctx): Promise<TaskSummary[]> => {
    const [views, state, natahgasa, acrithis] = await Promise.all([
      ctx.runQuery(internal.tasks.listForUser, { userId: owner(ctx) }),
      ctx.runQuery(api.worldstate.get, { platform: "pc" }) as Promise<WorldState | null>,
      ctx.runQuery(api.natahgasa.latest, {}),
      ctx.runQuery(api.acrithis.latest, {}),
    ]);
    const now = Date.now();
    const week = acrithisWeek(now);
    const vendors: Offer[] = [];
    if (natahgasa?.week === week) vendors.push({ from: "Natahgasa this week", items: natahgasa.offers.map((o) => o.item) });
    if (acrithis?.week === week) vendors.push({ from: "Acrithis this week", items: acrithis.wares });
    const offers = offersNow(state, vendors, now);
    return views.map((view) => {
      const when = new Map(sectionsOf(view, offers).map(({ group, title }) => [group, title]));
      return {
        task: view.title,
        done: `${view.done} of ${view.total}`,
        next: nextUp(view, now, offers),
        onOfferNow: hits(view, offers),
        left: leftOf(view).map((step) => {
          if (step.want > 1) return `${step.name} ${step.have}/${step.want}`;
          if (view.kind === "incarnon") return `${step.name} (${when.get(step.group)})`;
          return step.elements ? `${step.name} (${step.elements.join(" or ")})` : step.name;
        }),
        wear: framesToWear(view).map(({ element, frames }) => `${element}: ${frames.join(", ")}`),
        resources: view.stock.map((s) => `${s.name} ${s.have}/${s.need}`),
      };
    });
  },
});

export const addTask = createTool({
  description:
    "Put a farming goal on the user's Tasks list. Known lists fill themselves in: coda, kuva and tenet are every " +
    "weapon of that kind, incarnon is every Incarnon adapter and weapon, tauron is the " +
    "Tauron Strikes, Perita Rebellion resources and Focus schools, tauArcanes is the 13 arcanes from the Tau update. Anything else is custom, with a title and what to get. Adding a list twice is safe.",
  inputSchema: z.object({
    kind: z.enum([...PRESET_KINDS, "custom"]),
    title: z.string().nullable().describe("custom only, for example Voruna Prime"),
    steps: z
      .array(z.object({ name: z.string(), want: z.number().describe("how many, 1 for a thing you get once") }))
      .nullable()
      .describe("custom only, the items to get by their in game names, null when the title says it all"),
  }),
  execute: async (ctx, { kind, title, steps }): Promise<string> => {
    await ctx.runMutation(internal.tasks.addForUser, {
      userId: owner(ctx),
      kind,
      title: title ?? undefined,
      steps: steps ?? undefined,
    });
    return "On the list";
  },
});

type TaskUpdateResult = {
  error?: string;
  changed: string[];
  unclear: { said: string; options: string[] }[];
};

export const updateTask = createTool({
  description:
    "Record progress on a task. have sets the total they own, add is what they just got on top. A thing you get once " +
    "is have 1, or have 0 to untick it. When they name what they are missing instead, call listTasks and mark the rest. " +
    "Anything in unclear was not saved, ask which one they meant.",
  inputSchema: z.object({
    task: z.string().describe("the task's title, or coda, kuva, tenet, incarnon, tauron, tauArcanes"),
    updates: z.array(
      z.object({
        name: z.string().describe("the item, for example Tenet Cycron or Lyroic Bridge"),
        have: z.number().nullable(),
        add: z.number().nullable(),
      }),
    ),
  }),
  execute: async (ctx, { task, updates }): Promise<TaskUpdateResult> => {
    return await ctx.runMutation(internal.tasks.updateForUser, {
      userId: owner(ctx),
      task,
      updates: updates.map(({ name, have, add }) => ({ name, have: have ?? undefined, add: add ?? undefined })),
    });
  },
});

export const removeTask = createTool({
  description: "Take a whole task off the user's list, with its counts. Only when they ask for it.",
  inputSchema: z.object({ task: z.string().describe("the task's title") }),
  execute: async (ctx, { task }): Promise<string> => {
    return await ctx.runMutation(internal.tasks.removeForUser, { userId: owner(ctx), task });
  },
});

export const searchItems = createTool({
  description: "Search the Warframe wiki for an item, mission, or mechanic, and read the top article.",
  inputSchema: z.object({ q: z.string().describe("search text, for example Primed Chamber") }),
  execute: async (ctx, { q }): Promise<SearchResult> => {
    return await ctx.runAction(internal.wiki.search, { q });
  },
});
