import { v } from "convex/values";

// Convex mirror of lib/contracts/rule.ts. Change one, change both.

export const vPlatform = v.literal("pc");
export const vChannel = v.union(v.literal("email"), v.literal("imessage"));
export const vDeliveryMode = v.union(v.literal("instant"), v.literal("digest"));

// Which upstream answered, warframestat or DE's own feed.
export const vSource = v.union(v.literal("warframestat"), v.literal("de"));

export const vFissureTier = v.union(
  v.literal("Lith"),
  v.literal("Meso"),
  v.literal("Neo"),
  v.literal("Axi"),
  v.literal("Requiem"),
  v.literal("Omnia"),
);

export const vCycleWorld = v.union(
  v.literal("cetus"),
  v.literal("vallis"),
  v.literal("cambion"),
  v.literal("earth"),
  v.literal("duviri"),
  v.literal("zariman"),
);

export const vRuleFilter = v.union(
  v.object({
    kind: v.literal("fissure"),
    tiers: v.union(v.array(vFissureTier), v.null()),
    missionTypes: v.union(v.array(v.string()), v.null()),
    steelPath: v.union(v.boolean(), v.null()),
    storm: v.union(v.boolean(), v.null()),
  }),
  v.object({ kind: v.literal("invasion"), rewards: v.union(v.array(v.string()), v.null()) }),
  v.object({ kind: v.literal("alert"), rewards: v.union(v.array(v.string()), v.null()) }),
  v.object({ kind: v.literal("baro"), items: v.union(v.array(v.string()), v.null()) }),
  v.object({
    kind: v.literal("sortie"),
    boss: v.union(v.array(v.string()), v.null()),
    missionTypes: v.union(v.array(v.string()), v.null()),
    // Optional so rules stored before modifiers existed still read back.
    modifiers: v.optional(v.union(v.array(v.string()), v.null())),
  }),
  v.object({ kind: v.literal("archonHunt"), boss: v.union(v.array(v.string()), v.null()) }),
  v.object({
    kind: v.literal("cycle"),
    world: vCycleWorld,
    state: v.string(),
    // Optional so rules stored before lead minutes existed still read back.
    leadMinutes: v.optional(v.union(v.number(), v.null())),
  }),
  v.object({ kind: v.literal("nightwave") }),
  v.object({
    kind: v.literal("bounty"),
    syndicates: v.union(v.array(v.string()), v.null()),
    level: v.union(v.number(), v.literal("top"), v.null()),
    missionTypes: v.union(v.array(v.string()), v.null()),
  }),
  v.object({
    kind: v.literal("archimedea"),
    variant: v.union(v.literal("deep"), v.literal("temporal"), v.null()),
    deviations: v.union(v.array(v.string()), v.null()),
    risks: v.union(v.array(v.string()), v.null()),
  }),
  v.object({
    kind: v.literal("arbitration"),
    missionTypes: v.union(v.array(v.string()), v.null()),
    // Arbitration Goons tiers, S down to F.
    tiers: v.union(v.array(v.string()), v.null()),
  }),
  v.object({ kind: v.literal("reset"), period: v.union(v.literal("daily"), v.literal("weekly")) }),
  v.object({
    kind: v.literal("weeklyBrief"),
    circuit: v.boolean(),
    teshin: v.boolean(),
    archimedea: v.boolean(),
  }),
  v.object({ kind: v.literal("coda") }),
  v.object({ kind: v.literal("tasks") }),
);

// Convex mirror of TaskKind in lib/tasks.ts.
export const vTaskKind = v.union(
  v.literal("coda"),
  v.literal("kuva"),
  v.literal("tenet"),
  v.literal("incarnon"),
  v.literal("tauron"),
  v.literal("tauArcanes"),
  v.literal("custom"),
);
export const vTaskStep = v.object({ name: v.string(), want: v.number() });

// What rules.create takes and what the AI rule builder drafts.
export const vRuleInput = v.object({
  name: v.string(),
  filter: vRuleFilter,
  mode: vDeliveryMode,
  channels: v.array(vChannel),
});
