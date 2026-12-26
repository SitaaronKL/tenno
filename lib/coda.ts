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

export const CODA_TOTAL = CODA_WEAPONS.A.length + CODA_WEAPONS.B.length;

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
