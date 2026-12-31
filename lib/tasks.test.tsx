import { describe, expect, it } from "vitest";
import items from "@/convex/gamedata/items.json";
import { CODA_ANCHOR, CODA_BATCH_MS } from "./coda";
import { ELEMENTS } from "./elements";
import {
  PRESETS,
  alertLine,
  buildView,
  codaOnSale,
  findByName,
  framesToWear,
  hits,
  leftOf,
  nextUp,
  offersNow,
  type PresetKind,
} from "./tasks";

const view = (kind: PresetKind, have: Record<string, number> = {}, synced: string[] = []) =>
  buildView({ kind, title: "" }, new Map(Object.entries(have)), new Set(synced));
const custom = (name: string, want = 1) => buildView({ kind: "custom", title: name, steps: [{ name, want }] }, new Map());

// CODA_ANCHOR opens Batch A.
const BATCH_A = CODA_ANCHOR;
const BATCH_B = CODA_ANCHOR + CODA_BATCH_MS;

describe("the ready made lists", () => {
  it("hold every Kuva and Tenet weapon in the game data, under DE's own id", () => {
    const roster = (Array.isArray(items) ? items : Object.values(items)) as { name: string; uniqueName: string }[];
    for (const [kind, prefix] of [["kuva", "Kuva "], ["tenet", "Tenet "]] as const) {
      const expected = roster.filter((row) => row.name.startsWith(prefix)).map((row) => [row.name, row.uniqueName]);
      expect(PRESETS[kind].steps.map((step) => [step.name, step.item]).sort()).toEqual(expected.sort());
    }
  });

  it("never repeat a name, a count is saved by name", () => {
    for (const { steps } of Object.values(PRESETS)) expect(new Set(steps.map((s) => s.name)).size).toBe(steps.length);
  });

  it("recommend an element for every Coda, Kuva and Tenet weapon", () => {
    const steps = [PRESETS.coda, PRESETS.kuva, PRESETS.tenet].flatMap((preset) => preset.steps);
    expect(steps.filter((step) => !step.elements?.length)).toEqual([]);
    expect(steps.map((step) => step.name).sort()).toEqual(Object.keys(ELEMENTS).sort());
  });

  it("adds up to the wiki's totals for all five Tauron Strikes, and shrinks as they get done", () => {
    expect(view("tauron").stock.map((s) => s.need)).toEqual([864, 912, 839]);
    const after = view("tauron", { "Lorak strike (Zenurik)": 1, "Lorak nodes maxed (Zenurik)": 1 });
    expect(after.stock.map((s) => s.need)).toEqual([864 - 198, 912 - 159, 839 - 166]);
  });
});

describe("a view", () => {
  it("counts a step done at its full count only", () => {
    const arcanes = view("tauArcanes", { "Magus Phase": 21, "Melee Scourge": 20 });
    expect([arcanes.done, arcanes.total]).toEqual([1, 13]);
    expect(leftOf(arcanes).map((s) => s.name)).toContain("Melee Scourge");
  });

  it("ticks a weapon the synced profile has leveled", () => {
    const nukor = PRESETS.kuva.steps.find((s) => s.name === "Kuva Nukor")!;
    const kuva = view("kuva", {}, [nukor.item!]);
    expect(kuva.done).toBe(1);
    expect(kuva.steps.find((s) => s.name === "Kuva Nukor")).toMatchObject({ have: 1, synced: true });
  });
});

describe("what to do next", () => {
  const allA = Object.fromEntries(
    ["Coda Hema", "Coda Sporothrix", "Coda Catabolyst", "Coda Pox", "Dual Coda Torxica", "Coda Mire", "Coda Motovore"].map(
      (name) => [name, 1],
    ),
  );

  it("names the missing Coda weapons while they are on sale, and farms Heartcells otherwise", () => {
    const coda = view("coda", { ...allA, "Coda Bubonico": 1, "Coda Bassocyst": 1 });
    expect(nextUp(coda, BATCH_B)).toBe(
      "Buy from Eleanor: Coda Synapse, Coda Tysis, Coda Caustacyst, Coda Hirudo, Coda Pathocyst. 50 Live Heartcells",
    );
    expect(codaOnSale(coda, BATCH_A)).toEqual([]);
    expect(nextUp(coda, BATCH_A)).toMatch(/^Hunt Technocyte Codas for 50/);
  });

  it("sends you to the boss for whatever Tauron resource is shortest", () => {
    expect(nextUp(view("tauron", { "Ren Hypercore": 900 }), 0)).toBe(
      "Run The Perita Rebellion, Hunhullus boss: 864 more Lyroic Bridge",
    );
  });

  it("goes to the Tau arcane source with the most copies missing", () => {
    expect(nextUp(view("tauArcanes"), 0)).toMatch(/Hokra Brother.*105 copies/);
  });

  it("switches from Sisters to Holokeys when only Ergo Glast's weapons are left", () => {
    const sisters = PRESETS.tenet.steps.filter((s) => s.group === "From Sisters of Parvos").map((s) => [s.name, 1]);
    expect(nextUp(view("tenet"), 0)).toBe("Hunt a Sister of Parvos, 11 weapons to go");
    expect(nextUp(view("tenet", Object.fromEntries(sisters)), 0)).toMatch(/200 Corrupted Holokeys/);
  });
});

describe("which Warframe to wear", () => {
  const all = (kind: PresetKind, but: string) =>
    Object.fromEntries(PRESETS[kind].steps.filter((s) => s.name !== but).map((s) => [s.name, 1]));

  it("lists the frames for the elements still wanted, and none for shop weapons", () => {
    const hek = framesToWear(view("kuva", all("kuva", "Kuva Hek")));
    expect(hek.map((row) => row.element)).toEqual(["Heat", "Cold"]);
    expect(hek[1].frames).toContain("Frost");
    expect(framesToWear(view("tenet", all("tenet", "Tenet Livia")))).toEqual([]);
    expect(framesToWear(view("coda"))).toEqual([]);
  });
});

describe("live offers", () => {
  it("matches whole words, so a short name does not match inside another", () => {
    const offer = (item: string) => [{ from: "Natahgasa this week", items: [item] }];
    expect(hits(custom("Umbra Forma"), offer("Umbra Forma"))).toEqual(["Umbra Forma: Natahgasa this week"]);
    expect(hits(custom("Forma"), offer("Forma Blueprint"))).toHaveLength(1);
    expect(hits(custom("Ash"), offer("Distilled Lashali"))).toEqual([]);
  });

  it("skips a finished task, a Baro who has not landed and an alert that ended", () => {
    const state = {
      invasions: [],
      alerts: [{ node: "Mot", rewards: [{ item: "Umbra Forma" }], startsAt: 0, expiresAt: 5 }],
      baro: { location: "Larunda", inventory: [{ item: "Umbra Forma" }], startsAt: 20, expiresAt: 30 },
    } as never;
    expect(offersNow(state, [], 10)).toEqual([]);
    expect(hits(custom("Umbra Forma"), offersNow(state, [], 25))).toEqual(["Umbra Forma: Baro at Larunda"]);
    const done = buildView(
      { kind: "custom", title: "x", steps: [{ name: "Umbra Forma", want: 1 }] },
      new Map([["Umbra Forma", 1]]),
    );
    expect(hits(done, offersNow(state, [], 25))).toEqual([]);
  });

  it("writes the text for a Coda swap, and nothing when none are missing", () => {
    const swap = { kind: "codaSwap", startsAt: BATCH_B, payload: {} };
    expect(alertLine([view("coda", allBut("Coda Tysis"))], swap)).toBe(
      "Eleanor has Coda weapons you're missing: Coda Tysis. 10 Live Heartcells",
    );
    expect(alertLine([view("coda", allBut("Coda Mire"))], swap)).toBeNull();
    expect(alertLine([], swap)).toBeNull();
  });
});

const allBut = (missing: string) =>
  Object.fromEntries(PRESETS.coda.steps.filter((s) => s.name !== missing).map((s) => [s.name, 1]));

describe("names as players say them", () => {
  const names = PRESETS.tauron.steps.map((s) => s.name);
  it("takes a short name when it fits one thing, and offers every fit when it does not", () => {
    expect(findByName(PRESETS.kuva.steps.map((s) => s.name), "nukor")).toEqual(["Kuva Nukor"]);
    expect(findByName(names, "lorak")).toHaveLength(2);
    expect(findByName(names, "boar")).toEqual([]);
  });
});
