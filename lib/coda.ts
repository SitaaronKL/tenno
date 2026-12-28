// Eleanor sells Coda weapons in two batches that swap every 4 days at 0:00 UTC.
// The anchor is the one the wiki's countdown and WarframeTR both use: Batch A from March 18, 2025.
export const CODA_ANCHOR = Date.UTC(2025, 2, 18);
export const CODA_BATCH_MS = 4 * 86_400_000;

export type CodaBatch = "A" | "B";
export type CodaSlot = "Primary" | "Secondary" | "Melee";
export type CodaOffer = { weapon: string; damage: string; percent: number };

// Which weapon sits in which batch, from the wiki. DE ships no list of it.
export const CODA_WEAPONS: Record<CodaBatch, { weapon: string; slot: CodaSlot }[]> = {
  A: [
    { weapon: "Coda Hema", slot: "Primary" },
    { weapon: "Coda Sporothrix", slot: "Primary" },
    { weapon: "Coda Catabolyst", slot: "Secondary" },
    { weapon: "Coda Pox", slot: "Secondary" },
    { weapon: "Dual Coda Torxica", slot: "Secondary" },
    { weapon: "Coda Mire", slot: "Melee" },
    { weapon: "Coda Motovore", slot: "Melee" },
  ],
  B: [
    { weapon: "Coda Bassocyst", slot: "Primary" },
    { weapon: "Coda Bubonico", slot: "Primary" },
    { weapon: "Coda Synapse", slot: "Primary" },
    { weapon: "Coda Tysis", slot: "Secondary" },
    { weapon: "Coda Caustacyst", slot: "Melee" },
    { weapon: "Coda Hirudo", slot: "Melee" },
    { weapon: "Coda Pathocyst", slot: "Melee" },
  ],
};

// Owning a weapon has no reset, so its tick sits in the completions table with an end that never comes.
export const CODA_OWNED_UNTIL = Date.UTC(9999, 0, 1);
export const codaKey = (weapon: string) => `coda:${weapon}`;

export function codaCycle(now: number): { batch: CodaBatch; start: number; end: number } {
  const index = Math.floor((now - CODA_ANCHOR) / CODA_BATCH_MS);
  const start = CODA_ANCHOR + index * CODA_BATCH_MS;
  return { batch: index % 2 === 0 ? "A" : "B", start, end: start + CODA_BATCH_MS };
}

// Bonuses roll between 25% and 60%. Past 50% is worth buying even without fusing.
export const STRONG_BONUS = 50;
export const MIN_BONUS = 25;
export const MAX_BONUS = 60;
// Live Heartcells per weapon at Eleanor.
export const CODA_COST = 10;

// Valence Fusion takes the better bonus times 1.1, rounded down to a tenth, and 58% or more snaps to 60%.
// Worked in whole tenths, since 30 * 1.1 is not 33 in floating point.
export function fuse(a: number, b: number): number {
  const tenths = Math.floor((Math.round(Math.max(a, b) * 10) * 11) / 10);
  return tenths >= 580 ? MAX_BONUS : tenths / 10;
}

// What a player owns: every ticked weapon, with its bonus when they wrote it down.
export type CodaOwned = ReadonlyMap<string, number | undefined>;

// The rolls to act on: this copy finishes a weapon you own, or starts you one copy away from 60%.
export function worthBuying(offers: CodaOffer[], owned: CodaOwned): CodaOffer[] {
  return offers.filter(({ weapon, percent }) => {
    const mine = owned.get(weapon) ?? 0;
    return mine < MAX_BONUS && fuse(mine, percent) === MAX_BONUS;
  });
}

export const damageName = (damage: string) => damage.charAt(0).toUpperCase() + damage.slice(1);

// The text of the alert, one weapon per line.
export function buyLines(offers: CodaOffer[], owned: CodaOwned): string {
  return offers
    .map(({ weapon, damage, percent }) => {
      const why = owned.has(weapon) ? "fuses yours to 60%" : "you don't have it, one more copy makes 60%";
      return `Buy the ${weapon}: ${damageName(damage)} ${percent.toFixed(1)}%, ${why}`;
    })
    .join("\n");
}
