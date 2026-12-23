import { describe, expect, it } from "vitest";

import { CODA_WEAPONS, codaCycle } from "./coda";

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
