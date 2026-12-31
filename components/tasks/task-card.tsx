"use client";

import { Fragment, useState } from "react";
import { XIcon } from "@/components/icons/x";
import { Countdown } from "@/components/panels/countdown";
import { Panel } from "@/components/panels/panel";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { codaCycle } from "@/lib/coda";
import type { Element } from "@/lib/elements";
import { codaOnSale, framesToWear, hits, leftOf, nextUp, type Offer, type StepView } from "@/lib/tasks";
import { cn } from "@/lib/utils";
import type { Task } from "./api";

type SetHave = (name: string, have: number) => void;

// Saves on blur or Enter, and snaps back when what was typed is not a count.
function CountInput({ name, have, onSetHave }: { name: string; have: number; onSetHave: SetHave }) {
  return (
    <Input
      key={have}
      type="number"
      inputMode="numeric"
      min={0}
      defaultValue={have}
      aria-label={`How many ${name} you have`}
      className="h-7 w-20 px-2 text-right font-mono text-xs tabular-nums md:text-xs"
      onKeyDown={(event) => {
        if (event.key === "Enter") event.currentTarget.blur();
      }}
      onBlur={(event) => {
        const next = Math.round(Number(event.currentTarget.value));
        const sound = event.currentTarget.value.trim() !== "" && Number.isFinite(next) && next >= 0;
        if (sound && next !== have) onSetHave(name, next);
        else event.currentTarget.value = String(have);
      }}
    />
  );
}

function ElementHint({ elements: [best, other] }: { elements: Element[] }) {
  return (
    <span className="shrink-0 text-xs">
      {best}
      {other ? <span className="text-muted-foreground"> or {other}</span> : null}
    </span>
  );
}

function FramesToWear({ rows }: { rows: ReturnType<typeof framesToWear> }) {
  return (
    <Collapsible className="mt-2">
      <CollapsibleTrigger render={<Button variant="ghost" size="sm" className="-ml-2 text-muted-foreground" />}>
        Which Warframe to wear for each element
      </CollapsibleTrigger>
      <CollapsibleContent>
        <dl className="mt-1 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-xs">
          {rows.map(({ element, frames }) => (
            <Fragment key={element}>
              <dt>{element}</dt>
              <dd className="text-muted-foreground">{frames.join(", ")}</dd>
            </Fragment>
          ))}
        </dl>
      </CollapsibleContent>
    </Collapsible>
  );
}

function StepRow({ step, onSetHave }: { step: StepView; onSetHave: SetHave }) {
  const done = step.have >= step.want;
  if (step.want > 1) {
    return (
      <li className="flex items-center gap-2 py-1.5">
        <span className={cn("min-w-0 flex-1 truncate", done && "text-muted-foreground line-through")}>{step.name}</span>
        <CountInput name={step.name} have={step.have} onSetHave={onSetHave} />
        <span className="w-14 shrink-0 font-mono text-xs text-muted-foreground tabular-nums">
          / {step.want.toLocaleString("en-US")}
        </span>
      </li>
    );
  }
  return (
    <li className="py-1.5">
      <label className={cn("flex items-center gap-2", !step.synced && "cursor-pointer")}>
        <Checkbox
          checked={done}
          disabled={step.synced}
          onCheckedChange={(checked) => onSetHave(step.name, checked ? 1 : 0)}
        />
        <span className="min-w-0 flex-1">
          <span className={cn(done && "text-muted-foreground line-through")}>{step.name}</span>
          {step.synced ? <span className="block text-xs text-muted-foreground">from Mastery</span> : null}
        </span>
        {step.elements ? <ElementHint elements={step.elements} /> : null}
      </label>
    </li>
  );
}

function RemoveButton({ title, onRemove }: { title: string; onRemove: () => void }) {
  const [asking, setAsking] = useState(false);
  return (
    <>
      <Button variant="ghost" size="sm" aria-label={`Remove ${title}`} onClick={() => setAsking(true)}>
        <XIcon size={14} />
      </Button>
      <Dialog open={asking} onOpenChange={setAsking}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Remove {title}?</DialogTitle>
            <DialogDescription>The counts you saved on it go too.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose render={<Button variant="outline" />}>Keep it</DialogClose>
            <Button variant="destructive" onClick={onRemove}>
              Remove
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

export function TaskCard({
  task,
  offers,
  now,
  onSetHave,
  onRemove,
}: {
  task: Task;
  offers: Offer[];
  now: number;
  onSetHave: SetHave;
  onRemove: () => void;
}) {
  const [showDone, setShowDone] = useState(false);
  const left = leftOf(task);
  const shown = showDone ? task.steps : left;
  const groups = [...new Set(shown.map((step) => step.group))];
  const live = hits(task, offers);
  // Once every step that uses a resource is ticked there is nothing left to count.
  const stock = task.stock.filter((item) => item.need > 0);
  const frames = framesToWear(task);
  const weapons = shown.some((step) => step.elements);
  const onSale = codaOnSale(task, now).length > 0;

  return (
    <Panel
      id={`task ${task.kind} ${task.title}`}
      title={task.title}
      count={`${task.done} / ${task.total}`}
      action={<RemoveButton title={task.title} onRemove={onRemove} />}
    >
      <div className="flex items-baseline justify-between gap-3">
        <p>
          <span className="text-muted-foreground">Next: </span>
          <span className="font-medium">{nextUp(task, now)}</span>
        </p>
        {onSale ? <Countdown target={codaCycle(now).end} now={now} verb="swaps" /> : null}
      </div>
      {live.length > 0 ? (
        <ul className="mt-1 text-success">
          {live.map((line) => (
            <li key={line}>On offer now, {line}</li>
          ))}
        </ul>
      ) : null}

      {stock.length > 0 ? (
        <section className="mt-3 border-t border-border pt-3">
          <h3 className="text-xs text-muted-foreground">Resources you have, out of what the unticked steps need</h3>
          <ul>
            {stock.map((item) => (
              <StepRow
                key={item.name}
                step={{ name: item.name, have: item.have, want: item.need, synced: false }}
                onSetHave={onSetHave}
              />
            ))}
          </ul>
        </section>
      ) : null}

      {groups.map((group) => {
        const steps = shown.filter((step) => step.group === group);
        // A list of plain ticks fits two to a row, counts need the width.
        const ticks = steps.every((step) => step.want === 1);
        return (
          <section key={group ?? ""} className="mt-3 border-t border-border pt-3">
            {group ? <h3 className="text-xs text-muted-foreground">{group}</h3> : null}
            <ul className={cn(ticks && "gap-x-6 sm:grid sm:grid-cols-2")}>
              {steps.map((step) => (
                <StepRow key={step.name} step={step} onSetHave={onSetHave} />
              ))}
            </ul>
          </section>
        );
      })}

      {weapons ? (
        <p className="mt-3 text-xs text-muted-foreground">
          The element is the bonus to aim for, best first. An Elemental Vice can change it once the weapon is rank 40.
        </p>
      ) : null}
      {frames.length > 0 ? <FramesToWear rows={frames} /> : null}

      {task.done > 0 ? (
        <Button variant="ghost" size="sm" className="mt-2 -ml-2 text-muted-foreground" onClick={() => setShowDone(!showDone)}>
          {showDone ? "Hide finished" : `Show ${task.done} finished`}
        </Button>
      ) : null}
    </Panel>
  );
}
