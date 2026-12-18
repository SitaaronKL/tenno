"use client";

import { useState } from "react";
import { Anchor, Dices, MapPin, Wrench, type LucideIcon } from "lucide-react";

import { Segmented } from "@/components/segmented";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { useHidden } from "@/components/hidden";
import { boardKey } from "@/lib/contracts/preferences";

import type { Bounty, BountyJob, RewardChances, WorldState } from "@/lib/contracts/worldstate";
import { WorkflowIcon } from "@/components/icons/workflow";
import { Empty, Panel } from "./panel";
import { Countdown } from "./countdown";
import { cn } from "@/lib/utils";
import { useNow } from "./use-now";

// The data slice writes bounties into world state, so the panel reads the contract type.
export function bountiesOf(state: WorldState): Bounty[] {
  return state.bounties ?? [];
}

export function levelRange(job: BountyJob): string {
  return job.minLevel === job.maxLevel ? `${job.minLevel}` : `${job.minLevel}-${job.maxLevel}`;
}

// Most people run a board for the mission, so the row names that and hides the rest.
export function missionOf(job: BountyJob): string {
  return job.missionType ?? job.title ?? "Bounty";
}

// Chances come out of the drop tables to two decimals, trailing zeros read as false precision.
export function chance(percent: number): string {
  return `${Number(percent.toFixed(2))}%`;
}

// Until someone publishes the rotation, the row says what the board could roll, "Spy, Racket or Mayhem".
export function poolText(job: BountyJob): string {
  if (job.missionType || !job.missionPool?.length) return "";
  const pool = job.missionPool;
  return pool.length === 1 ? pool[0] : `${pool.slice(0, -1).join(", ")} or ${pool[pool.length - 1]}`;
}

// The board is on one rotation right now, so that pool is worth reading first.
export function inRotationOrder(table: RewardChances[], current?: string): RewardChances[] {
  if (!current) return table;
  const rank = (r: RewardChances) => (r.rotation === current ? 0 : 1);
  return [...table].sort((a, b) => rank(a) - rank(b));
}

// A fixed board knows its odds, so it lists the pool per rotation instead of one flat line.
function RotationTable({ table, current }: { table: RewardChances[]; current?: string }) {
  return (
    <div className="grid gap-3 pb-2 sm:grid-cols-3">
      {inRotationOrder(table, current).map((rotation) => (
        <div key={rotation.rotation}>
          <p className="pb-1 text-xs font-medium tracking-wide text-muted-foreground">
            Rotation {rotation.rotation}
            {rotation.rotation === current ? ", now" : ""}
          </p>
          <ul className="space-y-0.5">
            {rotation.rewards.map((reward) => (
              <li key={reward.item} className="flex items-baseline gap-2 text-xs">
                <span className="min-w-0 flex-1 truncate">{reward.item}</span>
                <span className="shrink-0 font-mono tabular-nums text-muted-foreground">
                  {chance(reward.chance)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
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

function Job({
  job,
  hub,
  rotation,
  open,
  onOpenChange,
}: {
  job: BountyJob;
  hub?: string;
  rotation?: string;
  open: boolean;
  onOpenChange: (next: boolean) => void;
}) {
  return (
    <li>
      <Collapsible open={open} onOpenChange={onOpenChange}>
        {/* The whole row is the trigger, so a click anywhere opens the rewards. */}
        <CollapsibleTrigger className="flex w-full items-center gap-3 py-2 text-left transition-colors duration-150 ease-out hover:text-foreground">
          <span className="w-16 shrink-0 font-mono text-xs tabular-nums text-muted-foreground">
            {levelRange(job)}
          </span>
          <span className="shrink-0 truncate font-medium">
            {job.title === hub && !job.missionType ? "Bounty" : missionOf(job)}
          </span>
          {/* The node and the bonus objective come from the browse.wf rotation, so both can be absent. */}
          <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">
            {[job.node, job.challenge, poolText(job)].filter((part) => part && part !== hub).join(", ")}
          </span>
          {job.standing > 0 ? (
            <span className="shrink-0 font-mono text-xs tabular-nums text-muted-foreground">
              {job.standing} standing
            </span>
          ) : null}
          <Chevron open={open} />
        </CollapsibleTrigger>
        <CollapsibleContent>
          {job.rewardTable ? (
            <RotationTable table={job.rewardTable} current={rotation} />
          ) : (
            <p className="pb-2 text-xs text-muted-foreground">
              {job.rewards.join(", ") || "No listed reward"}
            </p>
          )}
        </CollapsibleContent>
      </Collapsible>
    </li>
  );
}

// Short names keep eight boards on one toggle row.
const SHORT: Record<string, string> = {
  Ostron: "Cetus",
  Ostrons: "Cetus",
  "Solaris United": "Fortuna",
  Entrati: "Deimos",
  "The Holdfasts": "Zariman",
  Cavia: "Cavia",
  "Vox Solaris": "Vox",
  "The Hex": "Hex",
  "Fornax Alliance": "Fornax",
};

// Fornax hubs by what they are in game, the docks, the junkyard and the casino.
const HUB_ICON: Record<string, LucideIcon> = {
  "Manifold 90-BF": Anchor,
  "Elder Rustgarden": Wrench,
  "Lastbloom Lounge": Dices,
};

// A board that spans hubs names each hub in its job titles, so a run of one title is one hub.
export function hubGroups(jobs: BountyJob[]): { hub?: string; jobs: { job: BountyJob; index: number }[] }[] {
  const titles = new Set(jobs.map((job) => job.title));
  if (titles.size < 2 || titles.has(undefined)) return [{ jobs: jobs.map((job, index) => ({ job, index })) }];
  const groups: { hub?: string; jobs: { job: BountyJob; index: number }[] }[] = [];
  jobs.forEach((job, index) => {
    const last = groups[groups.length - 1];
    if (last && last.hub === job.title) last.jobs.push({ job, index });
    else groups.push({ hub: job.title, jobs: [{ job, index }] });
  });
  return groups;
}

export function BountiesPanel({ bounties }: { bounties: Bounty[] }) {
  const now = useNow();
  const hidden = useHidden();
  // DE lists the next rotation beside the current one, one board per syndicate is enough.
  const open = Array.from(
    bounties
      .filter((b) => b.expiresAt > now)
      .filter((b) => {
        const key = boardKey(b.syndicate);
        return key === null || !hidden.has(key);
      })
      .sort((a, b) => a.expiresAt - b.expiresAt)
      .reduce((m, b) => (m.has(b.syndicate) ? m : m.set(b.syndicate, b)), new Map<string, Bounty>())
      .values(),
  );
  const [pick, setPick] = useState<string | null>(null);
  // One row at a time, so a long reward table never buries the board below it.
  const [row, setRow] = useState<string | null>(null);
  const options = open.map((b) => ({ value: b.syndicate, label: SHORT[b.syndicate] ?? b.syndicate }));
  const board = open.find((b) => b.syndicate === pick) ?? open[0];

  return (
    <Panel
      title="Bounties"
      icon={WorkflowIcon}
      count={board ? `${board.jobs.length}` : undefined}
      className="md:col-span-2 lg:col-span-3"
      action={board ? <Countdown target={board.expiresAt} now={now} /> : undefined}
    >
      {!board ? (
        <Empty>No bounties offered.</Empty>
      ) : (
        <>
          {open.length > 1 ? (
            <div className="mb-2 flex justify-start">
              <Segmented label="Bounty board" options={options} value={board.syndicate} onChange={setPick} />
            </div>
          ) : null}
          <div className="mb-2 flex items-center gap-2 text-sm">
            <span className="truncate font-medium">{board.syndicate}</span>
            <span className="truncate text-xs text-muted-foreground">{board.node}</span>
          </div>
          <div className="space-y-3">
            {hubGroups(board.jobs).map((group) => {
              const Icon = (group.hub && HUB_ICON[group.hub]) || MapPin;
              return (
                <section key={group.hub ?? "board"} aria-label={group.hub}>
                  {group.hub ? (
                    <h3 className="flex items-center gap-2 border-b border-border pb-1.5 pt-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      <Icon className="size-3.5 shrink-0" aria-hidden="true" />
                      {group.hub}
                    </h3>
                  ) : null}
                  <ul className="divide-y divide-border">
                    {group.jobs.map(({ job, index }) => {
                      const key = `${board.syndicate}-${index}`;
                      return (
                        <Job
                          key={key}
                          job={job}
                          hub={group.hub}
                          rotation={board.rotation}
                          open={row === key}
                          onOpenChange={(next) => setRow(next ? key : null)}
                        />
                      );
                    })}
                  </ul>
                </section>
              );
            })}
          </div>
        </>
      )}
    </Panel>
  );
}
