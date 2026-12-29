// Natahgasa opens at rank 5 with the Fornax Alliance and restocks Monday 00:00 UTC. What she sells
// and what she charges both change every week, from wiki.warframe.com/w/Natahgasa.
export type NatahgasaCost = { resource: string; amount: number };
export type NatahgasaOffer = { item: string; costs: NatahgasaCost[] };

const SHARDS = ["Crimson", "Amber", "Azure", "Emerald", "Topaz", "Violet"];

// By wiki name. Only 15 rotating wares have been seen so far, the rest finish each family she draws from.
export const NATAHGASA_POOL: ReadonlySet<string> = new Set([
  "Veiled Riven Cipher",
  "Riven Splicer",
  "Omni Forma",
  "Umbra Forma",
  ...["Affinity", "Credit", "Mod Drop Chance", "Resource", "Resource Drop Chance"].map((name) => `3 Day ${name} Booster`),
  "Exilus Warframe Adapter",
  "Exilus Weapon Adapter",
  ...["Primary", "Secondary", "Melee", "Archgun"].map((name) => `${name} Arcane Adapter`),
  ...SHARDS.flatMap((color) => [`${color} Archon Shard`, `Tauforged ${color} Archon Shard`]),
  "Vosfor Cache",
  "Kuva",
]);

// The short names keep two prices on one line.
export const NATAHGASA_RESOURCES: ReadonlyMap<string, string> = new Map([
  ["Chips", "Chips"],
  ["Hive-Drowned Core", "Cores"],
  ["Sentient Vitalizer", "Vitalizers"],
  ["Distilled Lashali", "Lashali"],
  ["Hydraulystic Fluid", "Fluid"],
  ["Lastbloom Signet", "Signets"],
  ["Universal Amniotika", "Amniotika"],
  ["Chimeric Distillate", "Distillate"],
]);

// On sale every week, so they can be ticked before anyone reports the prices.
export const NATAHGASA_ALWAYS = ["Veiled Riven Cipher", "Vosfor Cache", "Kuva"];

// One purchase is the whole bundle: five caches, or five lots of 20,000 Kuva.
const BUNDLES: ReadonlyMap<string, string> = new Map([
  ["Vosfor Cache", "5 Vosfor Caches"],
  ["Kuva", "100,000 Kuva"],
]);

export function natahgasaItem(item: string): string {
  return BUNDLES.get(item) ?? item;
}

export function natahgasaCost(costs: NatahgasaCost[]): string {
  return costs
    .map(({ resource, amount }) => `${amount.toLocaleString("en-US")} ${NATAHGASA_RESOURCES.get(resource) ?? resource}`)
    .join(" + ");
}
