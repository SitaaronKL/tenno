// Acrithis sells five special offers a week for Pathos Clamps, picked from this pool, reset
// Monday 00:00 UTC. The pool and the prices are from wiki.warframe.com/w/Acrithis.
export type AcrithisWare = { key: string; item: string; cost: string };

const clamps = (key: string, item: string, count: number): AcrithisWare => ({
  key,
  item,
  cost: `${count} clamps`,
});

// Keyed by the exact name the wiki's report page asks players to use.
export const ACRITHIS_POOL: Record<string, AcrithisWare> = {
  "Orokin Reactor": clamps("reactor", "Orokin Reactor Blueprint", 20),
  "Orokin Catalyst": clamps("catalyst", "Orokin Catalyst Blueprint", 20),
  "Exilus Warframe Adapter": clamps("exilus-warframe", "Exilus Warframe Adapter", 20),
  "Exilus Weapon Adapter": clamps("exilus-weapon", "Exilus Weapon Adapter", 20),
  "Primary Arcane Adapter": clamps("arcane-primary", "Primary Arcane Adapter", 25),
  "Secondary Arcane Adapter": clamps("arcane-secondary", "Secondary Arcane Adapter", 25),
  Forma: clamps("forma", "Forma Blueprint", 10),
  "Melee Riven Mod": clamps("riven-melee", "Melee Riven Mod", 15),
  "Pistol Riven Mod": clamps("riven-pistol", "Pistol Riven Mod", 15),
  "Rifle Riven Mod": clamps("riven-rifle", "Rifle Riven Mod", 15),
  "Kitgun Riven Mod": clamps("riven-kitgun", "Kitgun Riven Mod", 15),
  "Zaw Riven Mod": clamps("riven-zaw", "Zaw Riven Mod", 15),
  "Shotgun Riven Mod": clamps("riven-shotgun", "Shotgun Riven Mod", 15),
  "Companion Weapon Riven Mod": clamps("riven-companion", "Companion Weapon Riven Mod", 20),
  "10,000 Kuva": clamps("kuva", "10,000 Kuva", 10),
};

// On sale every week, three purchases at most, so it shows even before the five are reported.
export const ACRITHIS_HUSK_KUVA: AcrithisWare = {
  key: "husk-kuva",
  item: "3 x 14,000 Kuva",
  cost: "25 husks each",
};

const WEEK_MS = 604_800_000;
// Any Monday 00:00 UTC works as the anchor.
const MONDAY = Date.UTC(2025, 0, 6);

export function acrithisWeek(at: number): number {
  return MONDAY + Math.floor((at - MONDAY) / WEEK_MS) * WEEK_MS;
}
