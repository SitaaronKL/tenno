import { describe, expect, test } from "vitest";
import { normalizeDe } from "./de";
import { seededShuffle } from "./fornaxCycle";

const date = (n: number) => ({ $date: { $numberLong: String(n) } });

// Boards read off the game on 2026-12-16 and 17, lowest level first.
const SEEN: Record<number, Record<string, string[]>> = {
  386: {
    "Manifold 90-BF": ["Racket", "Survival", "Spy", "Mayhem"],
    "Elder Rustgarden": ["Assassination", "Racket", "Void Cascade", "Spy"],
    "Lastbloom Lounge": ["Survival", "Mayhem", "Void Cascade", "Assassination"],
  },
  27399: {
    "Manifold 90-BF": ["Spy", "Mayhem", "Racket", "Survival"],
    "Elder Rustgarden": ["Void Cascade", "Spy", "Racket", "Assassination"],
    "Lastbloom Lounge": ["Void Cascade", "Assassination", "Survival", "Mayhem"],
  },
  59014: {
    "Elder Rustgarden": ["Racket", "Assassination", "Void Cascade", "Spy"],
    "Lastbloom Lounge": ["Void Cascade", "Assassination", "Mayhem", "Survival"],
  },
  99782: {
    "Elder Rustgarden": ["Racket", "Assassination", "Void Cascade", "Spy"],
  },
  81363: {
    "Elder Rustgarden": ["Assassination", "Spy", "Racket", "Void Cascade"],
  },
};

function board(seed: number) {
  const state = normalizeDe(
    {
      Time: 1797480000,
      SyndicateMissions: [
        { Tag: "TauFornaxSyndicate", Seed: seed, Expiry: date(1797490947000), Nodes: [] },
        { Tag: "TauFornaxSyndicate", Seed: 1, Expiry: date(1797499947000), Nodes: [] },
      ],
    },
    1797480000000,
  );
  return state.bounties!.find((b) => b.syndicate === "Fornax Alliance")!;
}

describe("seededShuffle", () => {
  test("matches browse.wf's Hex order for the same seed", () => {
    const hex = ["SolNode850", "SolNode851", "SolNode852", "SolNode853", "SolNode854", "SolNode856", "SolNode858"];
    expect(seededShuffle(hex, 79).slice(0, 3)).toEqual(["SolNode856", "SolNode850", "SolNode858"]);
  });
});

describe("withFornaxModes", () => {
  for (const [seed, hubs] of Object.entries(SEEN)) {
    test(`seed ${seed} gives the modes the game showed`, () => {
      const jobs = board(Number(seed)).jobs;
      for (const [hub, modes] of Object.entries(hubs)) {
        const rows = jobs.filter((j) => j.title === hub);
        expect(rows.map((j) => j.missionType)).toEqual(modes);
        expect(rows.every((j) => j.node === hub)).toBe(true);
      }
    });
  }

  test("the seed is the current rotation's, not the next one DE lists beside it", () => {
    expect(board(386).jobs[0].missionType).toBe("Racket");
  });
});
