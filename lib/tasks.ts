import { CODA_COST, CODA_WEAPONS, codaCycle } from "./coda";
import type { WorldState } from "./contracts/worldstate";
import { ELEMENTS, PROGENITORS, type Element } from "./elements";
import { CIRCUIT_WEEKS, circuitWeek, weeksUntil } from "./incarnon";

// The long grinds a player works through over weeks. Pure logic, shared by the page, the agent and the alerts.
export const PRESET_KINDS = ["coda", "kuva", "tenet", "incarnon", "tauron", "tauArcanes"] as const;
export type PresetKind = (typeof PRESET_KINDS)[number];
export type TaskKind = PresetKind | "custom";

// item is DE's id, so a synced mastery profile can tick a weapon on its own.
export type Step = { name: string; want: number; group?: string; item?: string; elements?: Element[] };
export type StepView = Step & { have: number; synced: boolean };
// Something you hand in rather than finish, so what it needs shrinks as other steps get done.
export type Stock = { name: string; have: number; need: number };
export type TaskView = {
  kind: TaskKind;
  title: string;
  steps: StepView[];
  stock: Stock[];
  done: number;
  total: number;
};

const weapon = (name: string, item: string, group?: string): Step => ({
  name,
  want: 1,
  item,
  elements: ELEMENTS[name],
  ...(group ? { group } : {}),
});

const G = "/Lotus/Weapons/Grineer/";
const L = `${G}KuvaLich/`;
const KUVA: Step[] = [
  weapon("Kuva Ayanga", `${G}HeavyWeapons/GrnHeavyGrenadeLauncher`),
  weapon("Kuva Brakk", `${L}Secondaries/Brakk/KuvaBrakk`),
  weapon("Kuva Bramma", `${G}Bows/GrnBow/GrnBowWeapon`),
  weapon("Kuva Chakkhurr", `${G}LongGuns/GrnKuvaLichRifle/GrnKuvaLichRifleWeapon`),
  weapon("Kuva Drakgoon", `${L}LongGuns/Drakgoon/KuvaDrakgoon`),
  weapon("Kuva Ghoulsaw", `${L}Melee/Ghoulsaw/KuvaGhoulSaw`),
  weapon("Kuva Grattler", `${L}HeavyWeapons/Grattler/KuvaGrattler`),
  weapon("Kuva Hek", `${L}LongGuns/Hek/KuvaHekWeapon`),
  weapon("Kuva Hind", `${L}LongGuns/Hind/KuvaHind`),
  weapon("Kuva Karak", `${L}LongGuns/Karak/KuvaKarak`),
  weapon("Kuva Kohm", `${L}LongGuns/Kohm/KuvaKohm`),
  weapon("Kuva Kraken", `${L}Secondaries/Kraken/KuvaKraken`),
  weapon("Kuva Nukor", `${L}Secondaries/Nukor/KuvaNukor`),
  weapon("Kuva Ogris", `${L}LongGuns/Ogris/KuvaOgris`),
  weapon("Kuva Quartakk", `${L}LongGuns/Quartakk/KuvaQuartakk`),
  weapon("Kuva Seer", `${L}Secondaries/Seer/KuvaSeer`),
  weapon("Kuva Shildeg", `${G}Melee/GrnKuvaLichScythe/GrnKuvaLichScytheWeapon`),
  weapon("Kuva Sobek", `${L}LongGuns/Sobek/KuvaSobek`),
  weapon("Kuva Tonkor", `${L}LongGuns/Tonkor/KuvaTonkor`),
  weapon("Kuva Twin Stubbas", `${L}Secondaries/Stubba/KuvaStubba`),
  weapon("Kuva Zarr", `${L}LongGuns/Zarr/KuvaZarr`),
];

const C = "/Lotus/Weapons/Corpus/";
const SISTERS = "From Sisters of Parvos";
const GLAST = "Sold by Ergo Glast";
export const HOLOKEY_COST = 40;
const TENET: Step[] = [
  weapon("Tenet Arca Plasmor", `${C}BoardExec/Primary/CrpBEArcaPlasmor/CrpBEArcaPlasmor`, SISTERS),
  weapon("Tenet Cycron", `${C}BoardExec/Secondary/CrpBECycron/CrpBECycron`, SISTERS),
  weapon("Tenet Detron", `${C}BoardExec/Secondary/CrpBEDetron/CrpBEDetron`, SISTERS),
  weapon("Tenet Diplos", `${C}Pistols/CrpBriefcaseAkimbo/CrpBriefcaseAkimboPistol`, SISTERS),
  weapon("Tenet Envoy", `${C}LongGuns/CrpBriefcaseLauncher/CrpBriefcaseLauncher`, SISTERS),
  weapon("Tenet Flux Rifle", `${C}BoardExec/Primary/CrpBEFluxRifle/CrpBEFluxRifle`, SISTERS),
  weapon("Tenet Glaxion", `${C}BoardExec/Primary/CrpBEGlaxion/CrpBEGlaxion`, SISTERS),
  weapon("Tenet Plinx", `${C}BoardExec/Secondary/CrpBEPlinx/CrpBEPlinxWeapon`, SISTERS),
  weapon("Tenet Quanta", `${C}BoardExec/Primary/CrpBEQuanta/CrpBEQuanta`, SISTERS),
  weapon("Tenet Spirex", `${C}Pistols/CrpIgniterPistol/CrpIgniterPistol`, SISTERS),
  weapon("Tenet Tetra", `${C}BoardExec/Primary/CrpBETetra/CrpBETetra`, SISTERS),
  weapon("Tenet Agendus", `${C}Melee/ShieldAndSword/CrpHammerShield/CrpHammerShield`, GLAST),
  weapon("Tenet Exec", "/Lotus/Weapons/Tenno/Melee/Swords/CrpBigSlash/CrpBigSlash", GLAST),
  weapon("Tenet Ferrox", `${C}BoardExec/Primary/CrpBEFerrox/CrpBEFerrox`, GLAST),
  weapon("Tenet Grigori", `${C}Melee/CrpBriefcaseScythe/CrpBriefcaseScythe`, GLAST),
  weapon("Tenet Livia", `${C}Melee/CrpBriefcase2HKatana/CrpBriefcase2HKatana`, GLAST),
];

// Weapons born as Incarnons tick from Mastery. Adapters cannot, a leveled Boar says nothing about owning its adapter.
const circuitGroup = (week: number) => `Circuit week ${week + 1}`;
const CAVALERO = "Zariman, blueprint from Cavalero";
const LOID = "Deimos, Armatus Disruption or 360 Vessel Capillaries at Loid";
const HUSKS = "Duviri, 96 Scuttler Husks from Isleweaver";
const Z = "/Lotus/Weapons/Tenno/Zariman/";
const native = (name: string, item: string, group: string): Step => ({ name, want: 1, item, group });
const INCARNON: Step[] = [
  ...CIRCUIT_WEEKS.flatMap((week, i) => week.map((name) => ({ name, want: 1, group: circuitGroup(i) }))),
  native("Laetum", `${Z}Pistols/HeavyPistol/ZarimanHeavyPistol`, CAVALERO),
  native("Innodem", `${Z}Melee/Dagger/ZarimanDaggerWeapon`, CAVALERO),
  native("Phenmor", `${Z}LongGuns/SemiAutoRifle/ZarimanSemiAutoRifle`, CAVALERO),
  native("Felarx", `${Z}LongGuns/PumpShotgun/ZarimanPumpShotgun`, CAVALERO),
  native("Praedos", `${Z}Melee/Tonfas/ZarimanTonfaWeapon`, CAVALERO),
  native("Onos", "/Lotus/Weapons/Thanotech/EntratiWristGun/EntratiWristGunWeapon", LOID),
  native("Ruvox", "/Lotus/Weapons/Thanotech/EntFistIncarnon/EntFistIncarnon", LOID),
  native("Thalys", `${Z}Melee/HeavyScythe/ZarimanHeavyScythe/ZarimanHeavyScytheWeapon`, HUSKS),
];

// Which Perita Rebellion boss pays each resource, and what each school's nodes cost, from the wiki.
const TAURON_RESOURCES = [
  { name: "Lyroic Bridge", boss: "Hunhullus" },
  { name: "Ren Hypercore", boss: "Dactolyst" },
  { name: "Ascaris Prime", boss: "Prime Vanguard" },
] as const;
const STRIKE_COST = 150;
const SCHOOLS = [
  { school: "Zenurik", strike: "Lorak", nodes: [48, 9, 16] },
  { school: "Naramon", strike: "Vexoric", nodes: [16, 48, 9] },
  { school: "Madurai", strike: "Thara", nodes: [9, 48, 16] },
  { school: "Vazarin", strike: "Nidri", nodes: [32, 9, 32] },
  { school: "Unairu", strike: "Cogron", nodes: [9, 48, 16] },
] as const;
const strikeStep = (s: (typeof SCHOOLS)[number]) => `${s.strike} strike (${s.school})`;
const nodesStep = (s: (typeof SCHOOLS)[number]) => `${s.strike} nodes maxed (${s.school})`;
const TAURON: Step[] = [
  ...SCHOOLS.map((s) => ({ name: strikeStep(s), want: 1, group: "Unlock the strikes" })),
  ...SCHOOLS.map((s) => ({ name: nodesStep(s), want: 1, group: "Max the strike nodes, 5,005,000 Focus each" })),
  ...SCHOOLS.map((s) => ({
    name: `${s.school} school maxed`,
    want: 1,
    group: "Max the rest of each school, 10,500,000 Focus with both waybounds",
  })),
];

// Rank 5 takes 21 copies of an arcane.
export const ARCANE_COPIES = 21;
const FORNAX = "Steel Path bounties on Fornax";
const PERITA = "Perita missions";
const HOKRA = "Hokra Brothers, Tau Steel Path";
const arcanes = (group: string, names: string[]): Step[] =>
  names.map((name) => ({ name, want: ARCANE_COPIES, group }));
const TAU_ARCANES: Step[] = [
  ...arcanes(FORNAX, ["Arcane Transposition", "Melee Scourge", "Secondary Dauntless", "Shotgun Chipflip"]),
  ...arcanes(PERITA, ["Arcane Excision", "Arcane Glacier", "Arcane Rapport", "Primary Darkshot"]),
  ...arcanes(HOKRA, [
    "Arcane Barricade",
    "Arcane Investment",
    "Arcane Thermodynamic",
    "Magus Phase",
    "Secondary Targe",
  ]),
];

export const PRESETS: Record<PresetKind, { title: string; steps: Step[] }> = {
  coda: {
    title: "Coda weapons",
    steps: [...CODA_WEAPONS.A, ...CODA_WEAPONS.B].map((w) => ({
      name: w.weapon,
      want: 1,
      elements: ELEMENTS[w.weapon],
    })),
  },
  kuva: { title: "Kuva weapons", steps: KUVA },
  tenet: { title: "Tenet weapons", steps: TENET },
  incarnon: { title: "Incarnon weapons", steps: INCARNON },
  tauron: { title: "Tauron Strikes and Focus", steps: TAURON },
  tauArcanes: { title: "Tau arcanes", steps: TAU_ARCANES },
};

const finished = (step: StepView) => step.have >= step.want;

function tauronStock(steps: StepView[], have: ReadonlyMap<string, number>): Stock[] {
  const isDone = new Set(steps.filter(finished).map((step) => step.name));
  return TAURON_RESOURCES.map(({ name }, i) => ({
    name,
    have: have.get(name) ?? 0,
    need: SCHOOLS.reduce(
      (sum, s) =>
        sum + (isDone.has(strikeStep(s)) ? 0 : STRIKE_COST) + (isDone.has(nodesStep(s)) ? 0 : s.nodes[i]),
      0,
    ),
  }));
}

// synced holds the DE ids the player has leveled, from the Mastery page.
export function buildView(
  task: { kind: TaskKind; title: string; steps?: Step[] },
  have: ReadonlyMap<string, number>,
  synced: ReadonlySet<string> = new Set(),
): TaskView {
  const source = task.kind === "custom" ? (task.steps ?? []) : PRESETS[task.kind].steps;
  const steps = source.map((step) => {
    const auto = step.item !== undefined && synced.has(step.item);
    return { ...step, have: auto ? step.want : (have.get(step.name) ?? 0), synced: auto };
  });
  return {
    kind: task.kind,
    title: task.kind === "custom" ? task.title : PRESETS[task.kind].title,
    steps,
    stock: task.kind === "tauron" ? tauronStock(steps, have) : [],
    done: steps.filter(finished).length,
    total: steps.length,
  };
}

export const leftOf = (view: TaskView) => view.steps.filter((step) => !finished(step));

const n = (value: number) => value.toLocaleString("en-US");
const missingCopies = (steps: StepView[]) => steps.reduce((sum, step) => sum + step.want - step.have, 0);
const weapons = (count: number) => `${count} ${count === 1 ? "weapon" : "weapons"} to go`;
const names = (steps: { name: string }[]) => steps.map((step) => step.name).join(", ");

// The Coda weapons still missing that Eleanor sells in this batch.
export function codaOnSale(view: TaskView, now: number): StepView[] {
  if (view.kind !== "coda") return [];
  const batch = new Set(CODA_WEAPONS[codaCycle(now).batch].map((w) => w.weapon));
  return leftOf(view).filter((step) => batch.has(step.name));
}

// Which Warframe to wear for the Liches and Sisters still to hunt. Shop weapons roll their element on their own.
export function framesToWear(view: TaskView): { element: Element; frames: string[] }[] {
  const hunted = leftOf(view).filter((step) => view.kind === "kuva" || step.group === SISTERS);
  const wanted = new Set(hunted.flatMap((step) => step.elements ?? []));
  return (Object.keys(PROGENITORS) as Element[])
    .filter((element) => wanted.has(element))
    .map((element) => ({ element, frames: PROGENITORS[element] }));
}

const circuitOffer = (offers: Offer[]) => offers.find((offer) => offer.only === "incarnon");

// A list's headings in the order to work through them. Circuit weeks start from the one that is on.
export function sectionsOf(view: TaskView, offers: Offer[]): { group?: string; title?: string; wait?: number }[] {
  const groups = [...new Set(view.steps.map((step) => step.group))];
  const current = view.kind === "incarnon" ? circuitWeek(circuitOffer(offers)?.items ?? []) : null;
  if (current === null) return groups.map((group) => ({ group, title: group }));
  const circuit = CIRCUIT_WEEKS.map((_, week) => ({ group: circuitGroup(week), wait: weeksUntil(week, current) }))
    .sort((a, b) => a.wait - b.wait)
    .map(({ group, wait }) => ({
      group,
      wait,
      title: wait === 0 ? "In the Circuit this week, pick two" : wait === 1 ? "Next week" : `In ${wait} weeks`,
    }));
  const known = new Set(circuit.map(({ group }) => group));
  return [...circuit, ...groups.filter((group) => !known.has(group ?? "")).map((group) => ({ group, title: group }))];
}

function nextIncarnon(view: TaskView, offers: Offer[]): string {
  const left = leftOf(view);
  for (const { group, title, wait } of sectionsOf(view, offers)) {
    const found = left.filter((step) => step.group === group);
    if (found.length === 0) continue;
    if (wait === 0) return `Run the Steel Path Circuit this week for ${found.length > 2 ? "two of " : ""}${names(found)}`;
    if (wait === undefined) return `${names(found)}: ${title}`;
    const native = left.find((step) => step.item);
    const meanwhile = native ? `. Until then, ${native.name}: ${native.group}` : "";
    return `Nothing you need in the Circuit until ${wait === 1 ? "next week" : `${wait} weeks from now`}: ${names(found)}${meanwhile}`;
  }
  return "All done";
}

// The one thing to go and do for this task.
export function nextUp(view: TaskView, now: number, offers: Offer[] = []): string {
  const left = leftOf(view);
  if (left.length === 0) return "All done";
  switch (view.kind) {
    case "coda": {
      const sale = codaOnSale(view, now);
      if (sale.length > 0) return `Buy from Eleanor: ${names(sale)}. ${n(sale.length * CODA_COST)} Live Heartcells`;
      return `Hunt Technocyte Codas for ${n(left.length * CODA_COST)} Live Heartcells, yours are on sale after the swap`;
    }
    case "kuva":
      return `Hunt a Kuva Lich, ${weapons(left.length)}`;
    case "tenet": {
      const sisters = left.filter((step) => step.group === SISTERS);
      if (sisters.length > 0) return `Hunt a Sister of Parvos, ${weapons(sisters.length)}`;
      return `Run Void Storms for ${n(left.length * HOLOKEY_COST)} Corrupted Holokeys, then buy from Ergo Glast`;
    }
    case "incarnon":
      return nextIncarnon(view, offers);
    case "tauron": {
      const [short] = [...view.stock].sort((a, b) => b.need - b.have - (a.need - a.have));
      if (short && short.need > short.have) {
        const boss = TAURON_RESOURCES.find((r) => r.name === short.name)?.boss;
        return `Run The Perita Rebellion, ${boss} boss: ${n(short.need - short.have)} more ${short.name}`;
      }
      return "You have the resources, now it is Focus: hit the daily cap";
    }
    case "tauArcanes": {
      const groups = [FORNAX, PERITA, HOKRA].map((group) => ({
        group,
        copies: missingCopies(left.filter((step) => step.group === group)),
      }));
      const [most] = groups.sort((a, b) => b.copies - a.copies);
      const how = {
        [FORNAX]: "Run Steel Path bounties on Fornax, each one gives an arcane",
        [PERITA]: "Run Garnet on Perita, each kill gives an arcane",
        [HOKRA]: "Run Steel Path on Fornax or Perita, each Hokra Brother drops an arcane",
      }[most.group];
      return `${how}. ${n(most.copies)} copies to go there`;
    }
    case "custom": {
      const [step] = left;
      const count = step.want > 1 ? `, ${n(step.want - step.have)} to go` : "";
      return `${step.name}${count}`;
    }
  }
}

// Something handing out items for a limited time. only keeps an adapter named Boar away from other lists.
export type Offer = { from: string; items: string[]; only?: "incarnon" };

type Reward = { item: string } | null;
const rewardNames = (rewards: Reward[]) => rewards.flatMap((reward) => (reward ? [reward.item] : []));

// The same shapes come from the live world state and from a stored event, so both paths read them here.
export function offerOf(kind: string, payload: unknown): Offer | null {
  switch (kind) {
    case "invasion": {
      const p = payload as WorldState["invasions"][number];
      return { from: `invasion at ${p.node}`, items: rewardNames([p.attacker.reward, p.defender.reward]) };
    }
    case "alert": {
      const p = payload as WorldState["alerts"][number];
      return { from: `alert at ${p.node}`, items: rewardNames(p.rewards) };
    }
    case "baro": {
      const p = payload as NonNullable<WorldState["baro"]>;
      return { from: `Baro at ${p.location}`, items: p.inventory.map((entry) => entry.item) };
    }
    case "circuit": {
      const p = payload as NonNullable<WorldState["circuit"]>;
      const week = circuitWeek(p.steelPath);
      // DE writes DualToxocyst, the list says Dual Toxocyst.
      const items = week === null ? p.steelPath : CIRCUIT_WEEKS[week];
      return { from: "Steel Path Circuit this week", items, only: "incarnon" };
    }
    case "vendor":
      return payload as Offer;
    default:
      return null;
  }
}

export function offersNow(state: WorldState | null | undefined, vendors: Offer[], now: number): Offer[] {
  const live = <T extends { startsAt: number; expiresAt: number }>(x: T) => x.startsAt <= now && now < x.expiresAt;
  return [
    ...(state?.invasions ?? []).map((invasion) => offerOf("invasion", invasion)),
    ...(state?.alerts ?? []).filter(live).map((alert) => offerOf("alert", alert)),
    ...(state?.baro && live(state.baro) ? [offerOf("baro", state.baro)] : []),
    ...(state?.circuit && now < state.circuit.expiresAt ? [offerOf("circuit", state.circuit)] : []),
    ...vendors,
  ].filter((offer): offer is Offer => offer !== null);
}

const plain = (text: string) => text.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

// Whole words only, so a task for "Forma" finds "Forma Blueprint" and one for "Ash" skips "Lashali".
const mentions = (item: string, name: string) => plain(name) !== "" && ` ${plain(item)} `.includes(` ${plain(name)} `);

export function hits(view: TaskView, offers: Offer[]): string[] {
  const left = leftOf(view);
  return offers.flatMap((offer) => {
    // Baro's Prisma Gorgon is not the Gorgon's adapter, so this list listens to the Circuit alone.
    if ((offer.only === "incarnon") !== (view.kind === "incarnon")) return [];
    const found = left.filter((step) => offer.items.some((item) => mentions(item, step.name)));
    return found.length > 0 ? [`${names(found)}: ${offer.from}`] : [];
  });
}

// The text for a tasks alert, or null when nothing on the list is involved.
export function alertLine(views: TaskView[], event: { kind: string; startsAt: number; payload: unknown }): string | null {
  if (event.kind === "codaSwap") {
    const sale = views.flatMap((view) => codaOnSale(view, event.startsAt));
    if (sale.length === 0) return null;
    return `Eleanor has Coda weapons you're missing: ${names(sale)}. ${n(sale.length * CODA_COST)} Live Heartcells`;
  }
  const offer = offerOf(event.kind, event.payload);
  if (!offer) return null;
  const lines = [...new Set(views.flatMap((view) => hits(view, [offer])))];
  return lines.length > 0 ? lines.join("\n") : null;
}

// Every world event a tasks rule listens to.
export const TASK_EVENTS = ["codaSwap", "circuit", "invasion", "alert", "baro", "vendor"];

// Players say "nukor", the list says "Kuva Nukor". One match is an answer, several are a question.
export function findByName(all: string[], said: string): string[] {
  const exact = all.filter((name) => plain(name) === plain(said));
  return exact.length > 0 ? exact : all.filter((name) => mentions(name, said));
}
