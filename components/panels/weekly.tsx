"use client";

import { useState } from "react";

import { CheckIcon } from "@/components/icons/check";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { ACRITHIS_HUSK_KUVA, ACRITHIS_POOL, acrithisWeek } from "@/lib/acrithis";
import type { Circuit } from "@/lib/contracts/worldstate";
import { NATAHGASA_ALWAYS, natahgasaCost, natahgasaItem } from "@/lib/natahgasa";
import type { NatahgasaOffer } from "@/lib/natahgasa";
import { PALLADINO_WARES, wareLabel } from "@/lib/palladino";
import { teshinOffering } from "@/lib/teshin";
import { cn } from "@/lib/utils";
import { Checkoff, CheckoffRow, doneRow, remaining, useCheckoffs, weeklyKey } from "./checkoffs";
import { Countdown } from "./countdown";
import { nextWeeklyReset } from "./cycles";
import { Panel } from "./panel";
import { useNow } from "./use-now";

const CLASS = "md:col-span-2 lg:col-span-3";

// Five Netracells a week, the vault opens that many times.
const NETRACELL_RUNS = [1, 2, 3, 4, 5];
// Three Cryobells form on Yuvan Peak each week. Unrung ones stack to six, the tick tracks this week.
const CRYOBELL_RUNS = [1, 2, 3];

function Lines({ label, value }: { label: string; value: string }) {
  return (
    <>
      <p className="truncate text-xs text-muted-foreground">{label}</p>
      <p className="truncate">{value}</p>
    </>
  );
}

function Chevron({ open }: { open: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="14"
      height="14"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={cn(
        "shrink-0 text-muted-foreground transition-transform duration-150 ease-out motion-reduce:transition-none",
        open ? "rotate-0" : "-rotate-90",
      )}
    >
      <path d="m6 9 6 6 6-6" />
    </svg>
  );
}

// Netracells and the Icebind are several runs a week, not one chore, so the row keeps a box per run.
// CheckoffRow carries a single tick, so the boxes are laid out here rather than in the shared file.
function Runs({ name, reset, keys }: { name: string; reset: number; keys: string[] }) {
  const { done } = useCheckoffs();
  const left = remaining(keys, done);
  return (
    <li className={cn("flex items-center gap-2 py-2", left === 0 && doneRow)}>
      <div className="min-w-0 flex-1">
        <p className="truncate text-xs text-muted-foreground">{name}</p>
        <p className="truncate">{keys.length - left} of {keys.length} done</p>
      </div>
      <div className="flex shrink-0 items-center gap-1.5">
        {keys.map((key, i) => (
          <Checkoff
            key={key}
            id={key}
            expiresAt={reset}
            label={`${name}, run ${i + 1} of ${keys.length}`}
          />
        ))}
      </div>
    </li>
  );
}

type Ware = { id: string; item: string; cost: string; label: string };

// A vendor sells several things a week, one tick each, so the row holds a list that opens.
function Vendor({ name, summary, wares, reset }: { name: string; summary: string; wares: Ware[]; reset: number }) {
  const [open, setOpen] = useState(false);
  return (
    <li>
      <Collapsible open={open} onOpenChange={setOpen}>
        <CollapsibleTrigger className="flex w-full items-center gap-2 py-2 text-left transition-colors duration-150 ease-out hover:text-foreground">
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs text-muted-foreground">{name}</p>
            <p className="truncate">{summary}</p>
          </div>
          <Chevron open={open} />
        </CollapsibleTrigger>
        <CollapsibleContent>
          <ul className="divide-y divide-border border-t border-border pl-3">
            {wares.map((ware) => (
              <CheckoffRow key={ware.id} id={ware.id} expiresAt={reset} label={ware.label}>
                {/* Natahgasa charges two resources, a price that does not fit drops to its own line. */}
                <div className="flex flex-wrap items-baseline justify-between gap-x-2">
                  <span className="min-w-0 truncate text-sm">{ware.item}</span>
                  <span className="shrink-0 font-mono text-xs tabular-nums text-muted-foreground">
                    {ware.cost}
                  </span>
                </div>
              </CheckoffRow>
            ))}
          </ul>
        </CollapsibleContent>
      </Collapsible>
    </li>
  );
}

// Every weekly chore in one box: Teshin's offer, both Circuit pools, the weekly missions,
// the five Netracells, three Cryobells, Palladino's wares, Acrithis's and Natahgasa's. Nothing upstream tracks any of it, the tick is the record.
export function WeeklyPanel({
  circuit,
  acrithis,
  natahgasa,
}: {
  circuit?: Circuit | null;
  acrithis?: { week: number; wares: string[] } | null;
  natahgasa?: { week: number; offers: NatahgasaOffer[] } | null;
}) {
  const now = useNow();
  const { done } = useCheckoffs();
  const reset = nextWeeklyReset(now);
  const teshin = teshinOffering(now);

  const rows = [
    { task: "teshin", label: "Teshin's Steel Path Honors", value: teshin.item },
    ...(circuit
      ? [
          { task: "circuit", label: "The Circuit", value: circuit.normal.join(", ") },
          { task: "circuit-hard", label: "Circuit, Steel Path", value: circuit.steelPath.join(", ") },
        ]
      : []),
    // Nothing upstream tracks these, they are a tick each and the value line says where to go.
    { task: "descendia", label: "Descendia", value: "Höllvania" },
    { task: "kahl", label: "Kahl's Garrison", value: "Break Narmer" },
    { task: "maroo", label: "Maroo's Ayatan hunt", value: "Maroo's Bazaar" },
    { task: "clem", label: "Clem's mission", value: "Help Clem, Darvo" },
  ];
  const keys = rows.map((row) => weeklyKey(row.task, reset));
  const netracellKeys = NETRACELL_RUNS.map((run) => weeklyKey(`netracell:${run}`, reset));
  const cryobellKeys = CRYOBELL_RUNS.map((run) => weeklyKey(`icebind:${run}`, reset));
  const palladino = PALLADINO_WARES.map((ware) => ({
    id: weeklyKey(`ironwake:${ware.key}`, reset),
    item: ware.item,
    cost: `${ware.slivers} slivers`,
    label: wareLabel(ware),
  }));
  // Her five offers are player reports, so last week's never stand in for this week's.
  const offers = acrithis?.week === acrithisWeek(now) ? acrithis.wares.flatMap((name) => ACRITHIS_POOL[name] ?? []) : [];
  const duviri = [...offers, ACRITHIS_HUSK_KUVA].map((ware) => ({
    id: weeklyKey(`acrithis:${ware.key}`, reset),
    item: ware.item,
    cost: ware.cost,
    label: `${ware.item} from Acrithis, ${ware.cost}`,
  }));
  // Her prices change weekly too, so before a report only the wares she always has are listed.
  const tauOffers = natahgasa?.week === acrithisWeek(now) ? natahgasa.offers : null;
  const tau = (tauOffers ?? NATAHGASA_ALWAYS.map((item) => ({ item, costs: [] }))).map(({ item, costs }) => {
    const cost = costs.length > 0 ? natahgasaCost(costs) : "price not reported";
    return {
      id: weeklyKey(`natahgasa:${item.toLowerCase().replaceAll(" ", "-")}`, reset),
      item: natahgasaItem(item),
      cost,
      label: `${natahgasaItem(item)} from Natahgasa, ${cost}`,
    };
  });
  const left = (wares: Ware[]) => `${remaining(wares.map((ware) => ware.id), done)} of ${wares.length} wares left`;
  const all = [...keys, ...netracellKeys, ...cryobellKeys, ...[...palladino, ...duviri, ...tau].map((ware) => ware.id)];

  return (
    <Panel
      title="Weekly"
      icon={CheckIcon}
      className={CLASS}
      count={`${all.length - remaining(all, done)} / ${all.length}`}
      action={<Countdown target={reset} now={now} verb="resets" />}
    >
      <ul className="divide-y divide-border">
        {rows.map((row, i) => (
          <CheckoffRow
            key={row.task}
            id={keys[i]}
            expiresAt={reset}
            label={`${row.label}, ${row.value}`}
          >
            <Lines label={row.label} value={row.value} />
          </CheckoffRow>
        ))}
        <Runs name="Netracells" reset={reset} keys={netracellKeys} />
        <Runs name="The Icebind" reset={reset} keys={cryobellKeys} />
        <Vendor
          name="Palladino's Iron Wake"
          summary={`${left(palladino)}, for Riven Slivers`}
          wares={palladino}
          reset={reset}
        />
        <Vendor
          name="Acrithis in the Dormizone"
          summary={
            offers.length > 0
              ? `${left(duviri)}, for Pathos Clamps`
              : acrithis === undefined
                ? "Loading this week's offers"
                : "This week's five offers not reported yet"
          }
          wares={duviri}
          reset={reset}
        />
        <Vendor
          name="Natahgasa in Tau, Fornax rank 5"
          summary={
            tauOffers
              ? `${left(tau)}, for Tau resources`
              : natahgasa === undefined
                ? "Loading this week's wares"
                : "This week's wares not reported yet"
          }
          wares={tau}
          reset={reset}
        />
      </ul>
    </Panel>
  );
}
