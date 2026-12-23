import { render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("convex/react", () => ({ useQuery: () => undefined }));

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
    expect(screen.getByText("Batch B")).toBeInTheDocument();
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
});
