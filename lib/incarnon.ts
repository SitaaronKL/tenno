// The Steel Path Circuit offers five Incarnon adapters a week and repeats every nine weeks. From the wiki.
export const CIRCUIT_WEEKS = [
  ["Braton", "Lato", "Skana", "Paris", "Kunai"],
  ["Boar", "Gammacor", "Angstrum", "Gorgon", "Anku"],
  ["Bo", "Latron", "Furis", "Furax", "Strun"],
  ["Lex", "Magistar", "Boltor", "Bronco", "Ceramic Dagger"],
  ["Torid", "Dual Toxocyst", "Dual Ichor", "Miter", "Atomos"],
  ["Ack & Brunt", "Soma", "Vasto", "Nami Solo", "Burston"],
  ["Zylok", "Sibear", "Dread", "Despair", "Hate"],
  ["Dera", "Sybaris", "Cestra", "Sicarus", "Okina"],
  ["Vectis", "Stug", "Ballistica", "Destreza", "Obex"],
];

const letters = (name: string) => name.toLowerCase().replace(/[^a-z]/g, "");

// DE restarts the cycle now and then, so the live offering says which week it is, never the clock.
export function circuitWeek(offered: string[]): number | null {
  const live = new Set(offered.map(letters));
  const index = CIRCUIT_WEEKS.findIndex((week) => week.filter((name) => live.has(letters(name))).length >= 3);
  return index === -1 ? null : index;
}

// How long until a week of the rotation comes round, 0 while it is on.
export const weeksUntil = (week: number, current: number) =>
  (week - current + CIRCUIT_WEEKS.length) % CIRCUIT_WEEKS.length;
