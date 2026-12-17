import type { Bounty } from "../../lib/contracts/worldstate";

// DE sends the Fornax board as a bare seed. The game shuffles each hub's four modes with it, the
// same seeded Fisher Yates browse.wf ported for Hex (bounty-cycle.pluto, sst and sri).
const MASK = (BigInt(1) << BigInt(64)) - BigInt(1);
const MUL = BigInt("0x5851F42D4C957F2D");
const INC = BigInt("0x14057B7EF767814F");
const LOW30 = BigInt(0x3fffffff);
const HIGH = BigInt(32);

export function seededShuffle<T>(items: T[], seed: number): T[] {
  let state = BigInt(seed);
  const between = (min: number, max: number) => {
    if (max === min) return min;
    state = (MUL * state + INC) & MASK;
    return min + Number(((state >> HIGH) & LOW30) % BigInt(max - min + 1));
  };
  const out = [...items];
  for (let size = out.length; size >= 2; size--) {
    const pick = between(1, size);
    [out[pick - 1], out[size - 1]] = [out[size - 1], out[pick - 1]];
  }
  return out;
}

// Each hub's list before the shuffle, solved from the board on seed 386 and confirmed tier for
// tier on seed 27399. Elder Rustgarden fits no plain shuffle yet, so it keeps its mode pool.
export const HUB_ORDER: Record<string, string[]> = {
  "Manifold 90-BF": ["Mayhem", "Spy", "Survival", "Racket"],
  "Lastbloom Lounge": ["Assassination", "Void Cascade", "Mayhem", "Survival"],
};

// Jobs run in hub order and level order within a hub, so a hub's nth job is the shuffle's nth mode.
export function withFornaxModes(boards: Bounty[], seed: number | undefined): Bounty[] {
  if (seed === undefined) return boards;
  return boards.map((board) => {
    if (board.syndicate !== "Fornax Alliance") return board;
    const modes: Record<string, string[]> = {};
    for (const [hub, order] of Object.entries(HUB_ORDER)) modes[hub] = seededShuffle(order, seed);
    const seen: Record<string, number> = {};
    const jobs = board.jobs.map((job) => {
      const hub = job.title ?? "";
      const tier = seen[hub] ?? 0;
      seen[hub] = tier + 1;
      const mode = modes[hub]?.[tier];
      // The mode takes the row's headline, so the hub moves to the node column.
      return mode ? { ...job, missionType: mode, node: job.node ?? hub } : job;
    });
    return { ...board, jobs };
  });
}
