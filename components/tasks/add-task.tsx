"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PRESETS, PRESET_KINDS, type PresetKind, type TaskKind } from "@/lib/tasks";

export type NewTask = { kind: PresetKind } | { kind: "custom"; title: string; steps: { name: string; want: number }[] };

export function AddTask({ taken, onAdd }: { taken: TaskKind[]; onAdd: (task: NewTask) => Promise<boolean> }) {
  const [name, setName] = useState("");
  const [count, setCount] = useState("1");
  const [busy, setBusy] = useState(false);
  const presets = PRESET_KINDS.filter((kind) => !taken.includes(kind));

  async function run(task: NewTask): Promise<boolean> {
    setBusy(true);
    const added = await onAdd(task);
    setBusy(false);
    return added;
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const title = name.trim();
    const want = Math.max(1, Math.round(Number(count) || 1));
    // What was typed stays put when the save failed.
    if (await run({ kind: "custom", title, steps: [{ name: title, want }] })) {
      setName("");
      setCount("1");
    }
  }

  return (
    <div className="space-y-3 rounded-xl bg-card p-4 ring-1 ring-foreground/10">
      <form onSubmit={(event) => void submit(event)} className="flex flex-wrap items-center gap-2">
        <Input
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="Add anything, like Umbra Forma"
          aria-label="What you want to farm"
          maxLength={80}
          className="h-9 min-w-40 flex-1 sm:max-w-72"
        />
        <Input
          value={count}
          onChange={(event) => setCount(event.target.value)}
          inputMode="numeric"
          aria-label="How many"
          className="h-9 w-20 text-right font-mono tabular-nums"
        />
        <Button type="submit" size="sm" disabled={busy || name.trim() === ""}>
          Add
        </Button>
      </form>
      {presets.length > 0 ? (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-muted-foreground">Ready made</span>
          {presets.map((kind) => (
            <Button key={kind} variant="outline" size="sm" disabled={busy} onClick={() => void run({ kind })}>
              {PRESETS[kind].title}
            </Button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
