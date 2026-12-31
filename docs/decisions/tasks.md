# Tasks

A list of long grinds at `/tasks`, which the Cephalon can read and edit from chat or iMessage.

## Shape

- `lib/tasks.ts` holds the ready made lists and all the logic: what is left, the next step, live matches and the alert text. The page, the agent and the alerts share it.
- A `tasks` row stores counts by step name. A preset's steps live in code, so a new weapon shows up without a migration. A custom task stores its own steps.
- Coda is the exception. Its counts are the `coda:` ticks in `completions`, so the Coda box and the task never disagree.
- Kuva and Tenet tick themselves from a synced Mastery profile. That means leveled at some point, not still owned.

## Alerts

The `tasks` rule kind has no fields. It listens to invasions, alerts, Baro, and two new events:

- `codaSwap`, written by `coda.announceSwap` within a day of each four day swap.
- `vendor`, written the first time a week's stock is reported for Natahgasa or Acrithis. Natahgasa's permanent wares are left out.

Kuva, Tenet, Tauron and the Tau arcanes have no timed source we can see, so they never alert today.

## Sources, read 2026-12-30

- Weapon lists: DE's export, checked against the wiki. `lib/tasks.test.tsx` fails when the export gains a Kuva or Tenet weapon the list lacks.
- Tau arcanes: 45.0.0 patch notes for the 13 names and their three sources, DE's drop tables for the Hokra Brothers and Perita. 21 copies each for rank 5.
- Tauron: wiki pages for Lyroic Bridge, Ren Hypercore, Ascaris Prime and Focus. 150 of each per strike, plus the node costs, adds up to the wiki's 864, 912 and 839.

## Assumptions

- Resource needs drop when a strike or its nodes are ticked, not per node, so a half upgraded school reads a little high.
- Items match on whole words, so a task named "Forma" also matches "Umbra Forma".
