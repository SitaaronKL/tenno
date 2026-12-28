import { describe, expect, it } from "vitest";

import { CODA_WEAPONS, buyLines, codaCycle, fuse, worthBuying } from "./coda";

describe("codaCycle", () => {
  it("opens on Batch A at the anchor", () => {
    const cycle = codaCycle(Date.UTC(2025, 2, 18, 12));
    expect(cycle.batch).toBe("A");
    expect(cycle.end).toBe(Date.UTC(2025, 2, 22));
  });

  // The wiki showed Batch A on Dec 18 2026 and Batch B on Dec 22 2026.
  it("matches the batches the wiki showed in December 2026", () => {
    expect(codaCycle(Date.UTC(2026, 11, 18, 6)).batch).toBe("A");
    const now = codaCycle(Date.UTC(2026, 11, 23, 2));
    expect(now.batch).toBe("B");
    expect(now.start).toBe(Date.UTC(2026, 11, 22));
    expect(now.end).toBe(Date.UTC(2026, 11, 26));
  });

  it("lists seven weapons in each batch", () => {
    expect(CODA_WEAPONS.A).toHaveLength(7);
    expect(CODA_WEAPONS.B).toHaveLength(7);
  });
});

describe("fuse", () => {
  it("multiplies the better bonus by 1.1 and rounds down to a tenth", () => {
    expect(fuse(25, 39.3)).toBe(43.2);
    expect(fuse(30, 25)).toBe(33);
  });

  // The wiki's break points: 52.8 is one fusion from the cap, and 25 is nine.
  it("snaps to 60 from 58, exactly where the wiki says", () => {
    expect(fuse(52.7, 25)).toBe(57.9);
    expect(fuse(52.8, 25)).toBe(60);
    let bonus = 25;
    let copies = 0;
    while (bonus < 60) {
      bonus = fuse(bonus, 25);
      copies += 1;
    }
    expect(copies).toBe(9);
  });
});

describe("worthBuying", () => {
  const roll = (weapon: string, percent: number) => ({ weapon, damage: "toxin", percent });

  it("picks only the rolls that finish a weapon, or start one a copy away", () => {
    const owned = new Map<string, number | undefined>([
      ["Coda Hema", 42.2],
      ["Coda Pox", 53],
      ["Coda Mire", 60],
      ["Coda Motovore", undefined],
    ]);
    const offers = [
      roll("Coda Hema", 45),
      roll("Coda Pox", 25.2),
      roll("Coda Mire", 57.9),
      roll("Coda Motovore", 52.8),
      roll("Coda Catabolyst", 55),
      roll("Dual Coda Torxica", 39.3),
    ];
    const picks = worthBuying(offers, owned);
    expect(picks.map((p) => p.weapon)).toEqual(["Coda Pox", "Coda Motovore", "Coda Catabolyst"]);
    expect(buyLines(picks, owned).split("\n")).toEqual([
      "Buy the Coda Pox: Toxin 25.2%, fuses yours to 60%",
      "Buy the Coda Motovore: Toxin 52.8%, fuses yours to 60%",
      "Buy the Coda Catabolyst: Toxin 55.0%, you don't have it, one more copy makes 60%",
    ]);
  });
});
