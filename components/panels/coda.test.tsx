import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("convex/react", () => ({ useQuery: () => undefined }));

import { CODA_OWNED_UNTIL, codaKey } from "@/lib/coda";
import { Checkoffs } from "./checkoffs";
import { CodaPanel } from "./coda";

const B_START = Date.UTC(2026, 11, 22);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(B_START + 26 * 3_600_000);
});
afterEach(() => vi.useRealTimers());

describe("the Coda panel", () => {
  it("lists the batch on sale with each reported roll", () => {
    render(
      <CodaPanel
        reports={[
          {
            cycleStart: B_START,
            offers: [
              { weapon: "Coda Bubonico", damage: "impact", percent: 56.4 },
              { weapon: "Coda Tysis", damage: "magnetic", percent: 36.7 },
            ],
          },
        ]}
      />,
    );
    expect(screen.getAllByRole("checkbox")).toHaveLength(7);
    expect(screen.queryByText("Coda Hema")).not.toBeInTheDocument();
    expect(screen.getByText("Impact 56.4%")).toHaveClass("text-success");
    expect(screen.getByText("Magnetic 36.7%")).not.toHaveClass("text-success");
    // Reported rows and unreported rows sit side by side, nothing is guessed.
    expect(screen.getAllByText("not reported yet")).toHaveLength(5);
  });

  it("ignores a report from an earlier batch", () => {
    render(
      <CodaPanel
        reports={[{ cycleStart: B_START - 4 * 86_400_000, offers: [{ weapon: "Coda Mire", damage: "toxin", percent: 57.9 }] }]}
      />,
    );
    expect(screen.queryByText("Toxin 57.9%")).not.toBeInTheDocument();
    expect(screen.getAllByText("not reported yet")).toHaveLength(7);
  });

  it("counts what you own of the batch on sale and ticks the rest", () => {
    const onToggle = vi.fn();
    render(
      <Checkoffs canSave done={new Set([codaKey("Coda Tysis"), codaKey("Coda Hema")])} onToggle={onToggle}>
        <CodaPanel reports={[]} />
      </Checkoffs>,
    );
    // The Hema is owned too, but it is not on sale, so it stays out of the count.
    expect(screen.getByText("1 / 7 owned")).toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: "I have the Coda Tysis" })).toBeChecked();
    expect(screen.getByText("Coda Tysis").closest("li")).not.toHaveClass("line-through");
    fireEvent.click(screen.getByRole("checkbox", { name: "I have the Coda Hirudo" }));
    expect(onToggle).toHaveBeenCalledExactlyOnceWith("coda:Coda Hirudo", CODA_OWNED_UNTIL);
  });
});
