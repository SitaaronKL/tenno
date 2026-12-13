// Regenerates convex/ingest/staticBounties.json from the WFCD drop table mirror.
// Run it after a game update: node scripts/build-static-bounties.mjs
//
// DE's world state lists the Zariman, Entrati Lab, Vox Solaris and Höllvania boards with zero jobs,
// so the only place their bounties are written down is DE's own drop table page, which WFCD scrapes.
import { writeFileSync } from "node:fs";

const ALL = "https://drops.warframestat.us/data/all.json";
const INFO = "https://drops.warframestat.us/data/info.json";

// Each board is one drop table section, narrowed to the rows that belong to the syndicate.
const BOARDS = [
  { syndicate: "The Holdfasts", node: "Chrysalith (Zariman)", section: "zarimanRewards", rows: /Zariman Bounty$/i },
  { syndicate: "Cavia", node: "Sanctum Anatomica (Deimos)", section: "entratiLabRewards", rows: /Entrati Lab Bounty$/i },
  { syndicate: "Vox Solaris", node: "Fortuna (Venus)", section: "solarisBountyRewards", rows: /PROFIT-TAKER/i },
  { syndicate: "The Hex", node: "Höllvania Central Mall (Höllvania)", section: "hexRewards", rows: /WF1999 Bounty$/i },
  // Three hubs share one syndicate, so each job is titled by its hub. DE's table says Docks, Junkyard
  // and Casino; the 45.0.0 patch notes give each hub's reward pool, which matches them one to one.
  { syndicate: "Fornax Alliance", node: "Fornax (Tau)", section: "tauRewards", rows: /Tau Fornax \w+ Bounty$/i, hub: /^Tau Fornax (\w+) Bounty$/i },
];

// The hub each Fornax table belongs to and the modes its giver can hand out, from the 45.0.0 patch notes.
const FORNAX_HUBS = {
  Docks: { name: "Manifold 90-BF", pool: ["Spy", "Racket", "Mayhem", "Survival"] },
  Junkyard: { name: "Elder Rustgarden", pool: ["Spy", "Racket", "Assassination", "Void Cascade"] },
  Casino: { name: "Lastbloom Lounge", pool: ["Void Cascade", "Mayhem", "Survival", "Assassination"] },
};

// The mirror trails a new board by days, DE's own page has it the day it ships.
const DE_PAGE = "https://www.warframe.com/droptables";

// DE writes a board as one table: a level header row, a stage header, then item and chance rows.
function deSection(html, id) {
  const start = html.indexOf(`<h3 id="${id}"`);
  if (start < 0) return null;
  const end = html.indexOf("<h3", start + 4);
  const rows = [];
  let current = null;
  for (const tr of html.slice(start, end < 0 ? undefined : end).split("<tr>").slice(1)) {
    const level = tr.match(/<th colspan="3">([^<]*)<\/th>/);
    if (level) {
      current = { bountyLevel: level[1], rewards: [] };
      rows.push(current);
      continue;
    }
    // Each item row opens with an empty padding cell.
    const cells = [...tr.matchAll(/<td>([^<]*)<\/td>/g)].map((m) => m[1]).filter(Boolean);
    const chance = cells[1]?.match(/\(([\d.]+)%\)/);
    if (current && cells[0] && chance) current.rewards.push({ itemName: cells[0], chance: Number(chance[1]) });
  }
  return rows;
}

const ROTATIONS = ["A", "B", "C"];

async function load(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: ${response.status}`);
  return response.json();
}

// "Level  50 - 55 Zariman Bounty" with a double space on some sections, the rest is the job name.
function parseLevel(bountyLevel) {
  const text = String(bountyLevel).replace(/\s+/g, " ").trim();
  const match = text.match(/^Level (\d+) - (\d+) (.*)$/i);
  if (!match) throw new Error(`unreadable bounty level: ${text}`);
  return { minLevel: Number(match[1]), maxLevel: Number(match[2]), name: match[3] };
}

// "PROFIT-TAKER - PHASE 1" is shouted and hyphenated, the board prints it as words.
function title(name) {
  return name
    .replace(/-/g, " ")
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => word[0].toUpperCase() + word.slice(1).toLowerCase())
    .join(" ");
}

const [all, info] = await Promise.all([load(ALL), load(INFO)]);
let dePage = null;

async function sectionOf(board) {
  if (Array.isArray(all[board.section])) return all[board.section];
  dePage ??= await (await fetch(DE_PAGE)).text();
  return deSection(dePage, board.section);
}

const sections = await Promise.all(BOARDS.map(sectionOf));

const boards = BOARDS.map((board, index) => {
  const section = sections[index];
  if (!Array.isArray(section)) throw new Error(`${board.section} is not a list, the mirror changed shape`);
  const rows = section.filter((row) => board.rows.test(String(row.bountyLevel).replace(/\s+/g, " ").trim()));
  if (rows.length === 0) throw new Error(`${board.section}: no rows matched ${board.rows}`);

  const jobs = rows.map((row) => {
    const { minLevel, maxLevel, name } = parseLevel(row.bountyLevel);
    const pools = Array.isArray(row.rewards) ? { A: row.rewards } : (row.rewards ?? {});
    const rewardTable = [];
    for (const rotation of ROTATIONS) {
      const drops = pools[rotation] ?? [];
      if (drops.length === 0) continue;
      // One line per item, the scrape repeats an item once per stage it can drop from.
      const byItem = new Map();
      for (const drop of drops) {
        const chance = Number(drop.chance) || 0;
        const seen = byItem.get(drop.itemName) ?? 0;
        if (chance > seen) byItem.set(drop.itemName, chance);
      }
      rewardTable.push({
        rotation,
        rewards: [...byItem].map(([item, chance]) => ({ item, chance: Math.round(chance * 100) / 100 })),
      });
    }
    return { level: `${minLevel} - ${maxLevel}`, minLevel, maxLevel, name, rewardTable };
  });

  if (board.hub) {
    // DE repeats the lowest band per hub with a lone chips row after the real pool, the first one is the board.
    const seen = new Set();
    const firsts = jobs.filter((j) => {
      const key = `${j.name}|${j.level}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
    return {
      syndicate: board.syndicate,
      node: board.node,
      jobs: firsts.map(({ name, ...job }) => {
        const hub = FORNAX_HUBS[name.match(board.hub)?.[1] ?? ""];
        if (!hub) throw new Error(`${name}: no hub mapped, check FORNAX_HUBS`);
        return { ...job, title: hub.name, missionPool: hub.pool };
      }),
    };
  }

  // Profit Taker runs four phases at the same level, so those jobs need their name to tell them apart.
  const bands = new Set(jobs.map((j) => j.level));
  return {
    syndicate: board.syndicate,
    node: board.node,
    jobs: jobs.map(({ name, ...job }) => (bands.size === jobs.length ? job : { ...job, title: title(name) })),
  };
});

const out = {
  source: ALL,
  hash: info.hash,
  // When DE last regenerated the drop table page, in ms.
  modified: info.modified,
  modifiedIso: new Date(info.modified).toISOString(),
  boards,
};

const path = "convex/ingest/staticBounties.json";
writeFileSync(path, JSON.stringify(out));
console.log(
  path,
  Math.round(JSON.stringify(out).length / 1024) + " KB",
  "modified", out.modifiedIso,
);
for (const board of boards) {
  console.log(" ", board.syndicate, board.jobs.length, "jobs,",
    board.jobs.reduce((n, j) => n + j.rewardTable.reduce((m, r) => m + r.rewards.length, 0), 0), "rewards");
}
