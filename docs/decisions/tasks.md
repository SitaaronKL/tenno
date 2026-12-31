# Tasks

A list of long grinds at `/tasks`, which the Cephalon can read and edit from chat or iMessage.

## Shape

- `lib/tasks.ts` holds the ready made lists and all the logic: what is left, the next step, live matches and the alert text. The page, the agent and the alerts share it.
- A `tasks` row stores counts by step name. A preset's steps live in code, so a new weapon shows up without a migration. A custom task stores its own steps.
- Coda is the exception. Its counts are the `coda:` ticks in `completions`, so the Coda box and the task never disagree.
- Kuva and Tenet tick themselves from a synced Mastery profile. That means leveled at some point, not still owned.

## Alerts

The `tasks` rule kind has no fields. It listens to invasions, alerts, Baro, and three timed events:

- `codaSwap`, written by `coda.announceSwap` within a day of each four day swap.
- `circuit`, the weekly Circuit rotation, for the Incarnon list only.
- `vendor`, written the first time a week's stock is reported for Natahgasa or Acrithis. Natahgasa's permanent wares are left out.

Kuva, Tenet, Tauron and the Tau arcanes have no timed source we can see, so they never alert today.

## Incarnon weapons

53 of them: 45 adapters from the Steel Path Circuit and 8 weapons that start as Incarnons. `lib/incarnon.ts` holds the nine week rotation from the wiki, checked against DE's live offering on 2026-12-31 (week 9, Vectis).

- The live world state says which week is on, and the rest are counted from there. DE has restarted the cycle before, so it is never worked out from the date.
- A tick on an adapter means you own the adapter. Nothing public says so, so those are by hand. The other 8 tick from Mastery.
- This list only listens to the Circuit, and nothing else does. Otherwise a Latron Wraith part from an invasion would read as the Latron adapter.

## Recommended elements

`lib/elements.ts` has one or two elements per weapon, from two lists that each cover all 51:

- First pick: [Best Progenitors for Every Coda / Kuva / Tenet Weapon v3.1.1](https://forums.warframe.com/topic/1448294-best-progenitors-for-every-coda-kuva-tenet-weapon-v311/), last edited April 2026, which gives a reason for each.
- Second pick: Brozime's public Lich Weapons notes, undated, shown only when they do not include the first pick. If they name several, the one the forum list ranks highest is used.

They agree on 24 weapons. Most of the rest are Magnetic against Heat, which is a build choice: Magnetic leaves room for any mods, Heat scales on its own. These are opinions, so expect them to age with each update.

The Warframes per element are from the wiki's Progenitor page. An Elemental Vice changes a weapon's element at rank 40, so a wrong roll is not a wasted weapon.

## Sources, read 2026-12-30

- Weapon lists: DE's export, checked against the wiki. `lib/tasks.test.tsx` fails when the export gains a Kuva or Tenet weapon the list lacks.
- Tau arcanes: 45.0.0 patch notes for the 13 names and their three sources, DE's drop tables for the Hokra Brothers and Perita. 21 copies each for rank 5.
- Tauron: wiki pages for Lyroic Bridge, Ren Hypercore, Ascaris Prime and Focus. 150 of each per strike, plus the node costs, adds up to the wiki's 864, 912 and 839.

## Assumptions

- Resource needs drop when a strike or its nodes are ticked, not per node, so a half upgraded school reads a little high.
- Items match on whole words, so a task named "Forma" also matches "Umbra Forma".
