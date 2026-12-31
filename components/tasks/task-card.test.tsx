import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { Id } from "@/convex/_generated/dataModel";
import { PRESETS, buildView, type PresetKind } from "@/lib/tasks";
import { AddTask } from "./add-task";
import { TaskCard } from "./task-card";

function card(kind: PresetKind, have: Record<string, number> = {}, synced: string[] = []) {
  const onSetHave = vi.fn();
  const onRemove = vi.fn();
  const view = buildView({ kind, title: "" }, new Map(Object.entries(have)), new Set(synced));
  render(
    <TaskCard
      task={{ id: "t1" as Id<"tasks">, ...view }}
      offers={[]}
      now={Date.UTC(2026, 11, 31)}
      onSetHave={onSetHave}
      onRemove={onRemove}
    />,
  );
  return { onSetHave, onRemove, user: userEvent.setup() };
}

describe("TaskCard", () => {
  it("shows what is left, and the finished ones on request", async () => {
    const { user, onSetHave } = card("tenet", { "Tenet Cycron": 1 });
    expect(screen.getByText("1 / 16")).toBeInTheDocument();
    expect(screen.queryByRole("checkbox", { name: /^Tenet Cycron/ })).not.toBeInTheDocument();
    await user.click(screen.getByRole("checkbox", { name: /^Tenet Detron/ }));
    expect(onSetHave).toHaveBeenCalledWith("Tenet Detron", 1);
    await user.click(screen.getByRole("button", { name: "Show 1 finished" }));
    await user.click(screen.getByRole("checkbox", { name: /^Tenet Cycron/ }));
    expect(onSetHave).toHaveBeenLastCalledWith("Tenet Cycron", 0);
  });

  it("shows the element to aim for, and the frames that give it", async () => {
    const { user } = card("kuva", Object.fromEntries(PRESETS.kuva.steps.slice(8).map((step) => [step.name, 1])));
    expect(screen.getByRole("checkbox", { name: /^Kuva Hek\s*Cold\s*or Heat$/ })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Which Warframe to wear for each element" }));
    expect(screen.getByText(/Frost, Gara/)).toBeInTheDocument();
  });

  it("keeps the Incarnons you own on show beside the ones you lack", () => {
    card("incarnon", { Boar: 1 });
    expect(screen.getByText("1 / 53")).toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: "Boar" })).toBeChecked();
    expect(screen.getByRole("checkbox", { name: "Torid" })).not.toBeChecked();
  });

  it("saves a count on blur and puts back what is not a count", async () => {
    const { user, onSetHave } = card("tauArcanes", { "Magus Phase": 3 });
    const field = screen.getByLabelText("How many Magus Phase you have");
    await user.clear(field);
    await user.tab();
    expect(onSetHave).not.toHaveBeenCalled();
    expect(field).toHaveValue(3);
    await user.clear(field);
    await user.type(field, "7{Enter}");
    expect(onSetHave).toHaveBeenCalledWith("Magus Phase", 7);
  });

  it("drops the resource rows once no step needs them", () => {
    const all = PRESETS.tauron.steps.filter((step) => !step.name.includes("school"));
    card("tauron", Object.fromEntries(all.map((step) => [step.name, 1])));
    expect(screen.queryByText("Lyroic Bridge")).not.toBeInTheDocument();
    expect(screen.getByText("10 / 15")).toBeInTheDocument();
  });

  it("asks before removing a list with counts on it", async () => {
    const { user, onRemove } = card("kuva");
    await user.click(screen.getByRole("button", { name: "Remove Kuva weapons" }));
    expect(onRemove).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Remove" }));
    expect(onRemove).toHaveBeenCalled();
  });
});

describe("AddTask", () => {
  it("offers only the lists not added yet, and keeps the text when a save fails", async () => {
    const user = userEvent.setup();
    const onAdd = vi.fn().mockResolvedValue(false);
    render(<AddTask taken={["coda"]} onAdd={onAdd} />);
    expect(screen.queryByRole("button", { name: "Coda weapons" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Kuva weapons" }));
    expect(onAdd).toHaveBeenCalledWith({ kind: "kuva" });
    await user.type(screen.getByLabelText("What you want to farm"), "Umbra Forma");
    await user.click(screen.getByRole("button", { name: "Add" }));
    expect(onAdd).toHaveBeenLastCalledWith({
      kind: "custom",
      title: "Umbra Forma",
      steps: [{ name: "Umbra Forma", want: 1 }],
    });
    expect(screen.getByLabelText("What you want to farm")).toHaveValue("Umbra Forma");
  });
});
