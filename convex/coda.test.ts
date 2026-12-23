import { describe, expect, it } from "vitest";

import { isCarryOver, parseTracker } from "./coda";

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

describe("isCarryOver", () => {
  const offers = [{ weapon: "Coda Mire", damage: "toxin", percent: 57.9 }];

  it("spots last cycle's roll still sitting in the tracker", () => {
    expect(isCarryOver(offers, [{ ...offers[0] }])).toBe(true);
  });

  it("takes a new roll, or any roll with nothing to compare", () => {
    expect(isCarryOver(offers, [{ ...offers[0], percent: 30 }])).toBe(false);
    expect(isCarryOver(offers, undefined)).toBe(false);
  });
});
