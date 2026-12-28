"use client";

import { useState } from "react";
import { useConvexAuth, useMutation, useQuery } from "convex/react";

import { api } from "@/convex/_generated/api";
import { BoneIcon } from "@/components/icons/bone";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import {
  CODA_COST,
  CODA_OWNED_UNTIL,
  CODA_WEAPONS,
  MAX_BONUS,
  MIN_BONUS,
  STRONG_BONUS,
  codaCycle,
  codaKey,
  damageName,
  fuse,
  type CodaBatch,
  type CodaOffer,
} from "@/lib/coda";
import { cn } from "@/lib/utils";
import { CheckoffRow, remaining, useCheckoffs } from "./checkoffs";
import { Countdown } from "./countdown";
import { Panel } from "./panel";
import { useNow } from "./use-now";

export type CodaReport = { cycleStart: number; offers: CodaOffer[] };
type SavePercent = (weapon: string, percent: number | null) => void;

export function useCodaOffers(): CodaReport[] | undefined {
  return useQuery(api.coda.recent, {});
}

// The bonus on each weapon this player owns, and the way to change one.
export function useMyPercents(): { percents: ReadonlyMap<string, number>; onPercent: SavePercent } {
  const { isAuthenticated } = useConvexAuth();
  const rows = useQuery(api.coda.myPercents, isAuthenticated ? {} : "skip");
  const save = useMutation(api.coda.setPercent);
  return {
    percents: new Map(rows?.map(({ weapon, percent }) => [weapon, percent])),
    onPercent: (weapon, percent) => void save({ weapon, percent }),
  };
}

const keysOf = (batches: CodaBatch[]) =>
  batches.flatMap((batch) => CODA_WEAPONS[batch].map(({ weapon }) => codaKey(weapon)));

// Saves on blur or Enter. Anything that cannot be a Coda bonus snaps back to what was saved.
function MyPercent({ weapon, percent, onPercent }: { weapon: string; percent?: number; onPercent: SavePercent }) {
  const saved = percent === undefined ? "" : String(percent);
  return (
    <Input
      key={saved}
      type="number"
      inputMode="decimal"
      step="0.1"
      min={MIN_BONUS}
      max={MAX_BONUS}
      defaultValue={saved}
      placeholder="?"
      aria-label={`Bonus on your ${weapon}, percent`}
      className="h-6 w-16 px-1.5 text-right font-mono text-xs md:text-xs"
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
      }}
      onBlur={(e) => {
        const text = e.currentTarget.value.trim();
        if (text === saved && !e.currentTarget.validity.badInput) return;
        const next = Number(text);
        if (text === "" && !e.currentTarget.validity.badInput) onPercent(weapon, null);
        else if (text !== "" && next >= MIN_BONUS && next <= MAX_BONUS) onPercent(weapon, next);
        else e.currentTarget.value = saved;
      }}
    />
  );
}

// What buying the copy on sale would do to the one you own.
function Verdict({ mine, roll }: { mine?: number; roll?: CodaOffer }) {
  if (mine === MAX_BONUS) return <span>maxed</span>;
  if (!roll) return null;
  const after = fuse(mine ?? 0, roll.percent);
  if (after === MAX_BONUS) return <span className="font-semibold text-success">Buy it, fuses to 60%</span>;
  return mine === undefined ? null : <span>fuses to {after.toFixed(1)}%</span>;
}

function Batch({
  batch,
  rolls,
  percents,
  onPercent,
}: {
  batch: CodaBatch;
  // Only the batch on sale has rolls.
  rolls?: ReadonlyMap<string, CodaOffer>;
  percents: ReadonlyMap<string, number>;
  onPercent: SavePercent;
}) {
  const { done } = useCheckoffs();
  return (
    <ul className="divide-y divide-border">
      {CODA_WEAPONS[batch].map(({ weapon, slot }) => {
        const roll = rolls?.get(weapon);
        const strong = roll !== undefined && roll.percent >= STRONG_BONUS;
        return (
          // Owned is not finished, a second copy is fusion fodder, so the row fades without a strike.
          <CheckoffRow
            key={weapon}
            id={codaKey(weapon)}
            expiresAt={CODA_OWNED_UNTIL}
            label={`I have the ${weapon}`}
            className="no-underline"
          >
            <div className="flex items-baseline gap-2">
              <span className="min-w-0 flex-1 truncate">{weapon}</span>
              <span className="shrink-0 text-xs text-muted-foreground">{slot}</span>
              {rolls ? (
                <span
                  className={cn(
                    "w-32 shrink-0 text-right font-mono text-xs tabular-nums",
                    roll ? (strong ? "font-semibold text-success" : "text-foreground") : "text-muted-foreground",
                  )}
                >
                  {roll ? `${damageName(roll.damage)} ${roll.percent.toFixed(1)}%` : "not reported yet"}
                </span>
              ) : null}
            </div>
            {done.has(codaKey(weapon)) ? (
              // The row is one big toggle, a click in here must not untick the weapon.
              <div
                onClick={(e) => e.stopPropagation()}
                className="mt-1 flex cursor-default items-center gap-1.5 text-xs text-muted-foreground"
              >
                <span>Yours</span>
                <MyPercent weapon={weapon} percent={percents.get(weapon)} onPercent={onPercent} />
                <span className="flex-1">%</span>
                <Verdict mine={percents.get(weapon)} roll={roll} />
              </div>
            ) : null}
          </CheckoffRow>
        );
      })}
    </ul>
  );
}

// Eleanor's stock follows a fixed clock, so the weapons always show. The rolls are player
// reports, so a fresh batch reads "not reported yet" until someone posts them.
export function CodaPanel({
  reports,
  percents = new Map(),
  onPercent = () => {},
}: {
  reports: CodaReport[] | undefined;
  percents?: ReadonlyMap<string, number>;
  onPercent?: SavePercent;
}) {
  const now = useNow();
  const { done } = useCheckoffs();
  const [all, setAll] = useState(false);
  const cycle = codaCycle(now);
  const other: CodaBatch = cycle.batch === "A" ? "B" : "A";
  const report = reports?.find((r) => r.cycleStart === cycle.start);
  const rolls = new Map(report?.offers.map((offer) => [offer.weapon, offer]));

  const keys = keysOf(all ? [cycle.batch, other] : [cycle.batch]);
  const missing = remaining(keys, done);
  const missingNow = remaining(keysOf([cycle.batch]), done);

  return (
    <Panel
      title="Coda weapons"
      icon={BoneIcon}
      count={`${keys.length - missing} / ${keys.length} owned`}
      action={<Countdown target={cycle.end} now={now} verb="swaps" />}
    >
      <div className="flex items-center justify-between gap-3 text-xs text-muted-foreground">
        <span>
          {missing === 0
            ? "You have all of these."
            : `${missing} left, ${missing * CODA_COST} Live Heartcells${all ? ` (${missingNow * CODA_COST} on sale now)` : ""}`}
        </span>
        <label className="flex shrink-0 cursor-pointer items-center gap-2">
          Show all 14
          <Switch size="sm" checked={all} onCheckedChange={setAll} />
        </label>
      </div>
      <Batch batch={cycle.batch} rolls={rolls} percents={percents} onPercent={onPercent} />
      {all ? (
        <>
          <p className="mt-3 border-t border-border pt-3 text-xs text-muted-foreground">On sale after the swap</p>
          <Batch batch={other} percents={percents} onPercent={onPercent} />
        </>
      ) : null}
      <p className="mt-2 text-xs text-muted-foreground">
        Tick the ones you have and fill in your bonus. Rolls are player reported via WarframeTR.
      </p>
    </Panel>
  );
}
