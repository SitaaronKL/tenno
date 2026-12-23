"use client";

import { useQuery } from "convex/react";

import { api } from "@/convex/_generated/api";
import { BoneIcon } from "@/components/icons/bone";
import { CODA_WEAPONS, STRONG_BONUS, codaCycle, type CodaOffer } from "@/lib/coda";
import { cn } from "@/lib/utils";
import { Countdown } from "./countdown";
import { Panel } from "./panel";
import { useNow } from "./use-now";

export type CodaReport = { cycleStart: number; offers: CodaOffer[] };

export function useCodaOffers(): CodaReport[] | undefined {
  return useQuery(api.coda.recent, {});
}

const title = (damage: string) => damage.charAt(0).toUpperCase() + damage.slice(1);

// Eleanor's stock follows a fixed clock, so the weapons always show. The rolls are player
// reports, so a fresh batch reads "not reported yet" until someone posts them.
export function CodaPanel({ reports }: { reports: CodaReport[] | undefined }) {
  const now = useNow();
  const cycle = codaCycle(now);
  const report = reports?.find((r) => r.cycleStart === cycle.start);
  const rolls = new Map(report?.offers.map((offer) => [offer.weapon, offer]));

  return (
    <Panel
      title="Coda weapons"
      icon={BoneIcon}
      count={`Batch ${cycle.batch}`}
      action={<Countdown target={cycle.end} now={now} verb="swaps" />}
    >
      <ul className="divide-y divide-border">
        {CODA_WEAPONS[cycle.batch].map(({ weapon, slot }) => {
          const roll = rolls.get(weapon);
          const strong = roll !== undefined && roll.percent >= STRONG_BONUS;
          return (
            <li key={weapon} className="flex items-baseline gap-2 py-2">
              <span className="min-w-0 flex-1 truncate">{weapon}</span>
              <span className="shrink-0 text-xs text-muted-foreground">{slot}</span>
              <span
                className={cn(
                  "w-32 shrink-0 text-right font-mono text-xs tabular-nums",
                  roll ? (strong ? "font-semibold text-success" : "text-foreground") : "text-muted-foreground",
                )}
              >
                {roll ? `${title(roll.damage)} ${roll.percent.toFixed(1)}%` : "not reported yet"}
              </span>
            </li>
          );
        })}
      </ul>
      <p className="mt-2 text-xs text-muted-foreground">
        10 Live Heartcells each from Eleanor. Bonuses run 25% to 60%, player reported via WarframeTR.
      </p>
    </Panel>
  );
}
