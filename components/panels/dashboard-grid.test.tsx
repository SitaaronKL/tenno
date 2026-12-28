import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

// The Coda box reads its own query, these tests only care about world state.
vi.mock("convex/react", () => ({
  useQuery: () => undefined,
  useMutation: () => () => undefined,
  useConvexAuth: () => ({ isAuthenticated: false, isLoading: false }),
}));
import type { WorldState } from "@/lib/contracts/worldstate";
import { HiddenSet } from "@/components/hidden";
import { Panels } from "./dashboard-grid";

const now = Date.now();

function state(over: Partial<WorldState> = {}): WorldState {
  return {
    platform: "pc",
    fetchedAt: now,
    upstreamTimestamp: now,
    stale: false,
    fissures: [],
    alerts: [],
    invasions: [],
    sortie: null,
    archonHunt: null,
    baro: null,
    nightwave: null,
    cycles: [],
    ...over,
  };
}

describe("dashboard", () => {
  it("says nothing about age while the feed is current", () => {
    render(<Panels state={state()} />);
    expect(screen.queryByText(/minutes old/)).not.toBeInTheDocument();
  });

  it("tells the user how old the data is when upstream lags", () => {
    render(<Panels state={state({ stale: true, upstreamTimestamp: now - 25 * 60_000 })} />);
    expect(
      screen.getByText("Data is 25 minutes old, upstream is lagging"),
    ).toBeInTheDocument();
  });

  it("credits DE when the feed came from DE's own endpoint", () => {
    render(
      <Panels state={state({ stale: true, source: "de", upstreamTimestamp: now - 25 * 60_000 })} />,
    );
    expect(screen.getByText(/Live from Digital Extremes/)).toBeInTheDocument();
  });
});

describe("hidden boxes", () => {
  it("draws every box when nothing is hidden", () => {
    render(<Panels state={state()} />);
    expect(screen.getByText("Fissures")).toBeInTheDocument();
    expect(screen.getByText("Bounties")).toBeInTheDocument();
  });

  it("skips the boxes the user turned off", () => {
    render(
      <HiddenSet hidden={new Set(["box.fissures", "box.nightwave"])}>
        <Panels state={state()} />
      </HiddenSet>,
    );
    expect(screen.queryByText("Fissures")).not.toBeInTheDocument();
    expect(screen.queryByText("Nightwave")).not.toBeInTheDocument();
    expect(screen.getByText("Bounties")).toBeInTheDocument();
  });

  it("skips the boxes the extras slice added when they are turned off", () => {
    render(
      <HiddenSet hidden={new Set(["box.incursions", "box.weekly"])}>
        <Panels state={state({ incursions: ["Tyana Pass (Mars)"] })} />
      </HiddenSet>,
    );
    expect(screen.queryByText("Steel Path Incursions")).not.toBeInTheDocument();
    expect(screen.queryByText("Weekly")).not.toBeInTheDocument();
  });
});

describe("daily and weekly extras", () => {
  it("shows the incursion and weekly boxes, and names a running event", () => {
    render(
      <Panels
        state={state({
          incursions: ["Tyana Pass (Mars)"],
          events: [{ key: "a", name: "Tactical Alert: Dog Days", expiresAt: now + 86_400_000 }],
        })}
      />,
    );
    expect(screen.getByText("Steel Path Incursions")).toBeInTheDocument();
    expect(screen.getByText("Weekly")).toBeInTheDocument();
    expect(screen.queryByText(/Tactical Alert: Dog Days/)).not.toBeInTheDocument();
  });
});
