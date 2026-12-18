# Update 45: Tau

Shipped on PC 2026-12-09. Probed live on 2026-12-11.

## What the feed showed

Fissures on four new nodes, `TauNode104`, `TauNode124`, `TauNode155` and `TauNode156`, all Omnia (`VoidT6`), Normal and Steel Path. One new mission id, `MT_CONVOY_DEFENSE`. One new syndicate tag, `TauFornaxSyndicate`, with no jobs and the same 150 minute window as Hex. No new top level keys we could tell apart from the old set.

Neither name upstream knew any of it. WFCD `warframe-worldstate-data` had no Tau keys and no open issue, the browse.wf export mirror had no Tau regions, and warframestat passed the raw ids through (`node` and `enemy` both `TauNode156`, mission `Convoy_defense`).

## What changed

1. `scripts/de-names-overlay.json` is a hand written gap filler for `build-de-names.mjs`: the twelve Tau nodes, Convoy, and Fornax Alliance. Upstream wins per key, so the overlay goes quiet on its own once WFCD catches up. Node names come from DE's `ExportRegions_en.json`; the export prints Fornax nodes in capitals, the wiki writes them as `Survival (Fornax)`, which is what we use.
2. A mission id no table knows reads as words, `MT_SOME_NEW_MODE` becomes `Some New Mode`, so the next update does not print ids either.
3. The warframestat fallback translates raw node ids and the `Convoy_defense` shape through the same table.
4. The fissure row drops the `·` when the enemy is unknown.
5. The rule form offers Convoy as a mission type.

## Assumptions

- Region 26 is Fornax and 27 is Perita in the world state. The export numbers them 25 and 26. Nothing reads `Region` today.
- Fornax Drowners and Sump Dazannah are written straight into the node rows because their `FC_` ids are not known yet.
- Coral runs Harvest in game but the feed says `MT_DEFENSE`, so a Coral fissure reads Defense, same as the game's fissure list.
- Fornax Alliance is a fixed board, like Hex: the world state ships it with no jobs. DE's drop table page has a `tauRewards` section the WFCD mirror had not scraped, so `build-static-bounties.mjs` reads a section straight from DE's page when the mirror lacks it.
- DE lists three Fornax boards, Docks, Junkyard and Casino, four bands each (55 to 90). Each band also repeats at 55 to 60 twice with a lone 270000 chips row; we keep the first, real pool and drop the repeats.
- Docks is Manifold 90-BF (Ikkilyst), Junkyard is Elder Rustgarden (Mantanimax per the wiki), Casino is Lastbloom Lounge (Larynde). The 45.0.0 patch notes give each hub's pool, Brysko Systems and Universal Amniotika, Chassis and Hydraulystic Fluid, Neuroptics and Lastbloom Signet, and they match DE's tables one to one.
- Nobody publishes which mode a Fornax bounty runs this rotation. The game rolls it client side from the shared `SyndicateMissions` seed, browse.wf's oracle (calamity-inc/wf.browse.oracle, `bounty-cycle.pluto`) does that for Zariman, Cavia and Hex from job manifests out of the game files, and has no Fornax manifest yet. Until it does, each row lists the four modes its hub can roll, from the patch notes. `TauFornaxSyndicate` is already mapped in `bountyCycle.ts`, so the modes appear the day the oracle lists them, as long as it lists all twelve.
- Fixed boards print their job title in the row now, so the three hubs read apart.
- Manifold 90-BF and Lastbloom Lounge now name their mode per rotation. `fornaxCycle.ts` runs the game's seeded shuffle (the same one browse.wf ported for Hex) over each hub's four modes with the current `TauFornaxSyndicate` seed. The pre shuffle order was solved from the board on seed 386 and then predicted seed 27399 tier for tier before anyone looked, on both hubs.
- Elder Rustgarden fits no shuffle from the seed's first draw. Shuffling Racket, Spy, Assassination, Void Cascade 30 draws further along fits all four boards read in game, and was called before the fourth was read, so Elder now names its modes too. The search behind it tried other offsets, so a wrong Elder row means the offset needs another look.
- A bounty rule's level counts within a hub on Fornax, so "top" means each hub's last row and not only Lastbloom's.
