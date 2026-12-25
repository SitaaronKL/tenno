import { describe, expect, it } from "vitest";

import { acrithisWeek } from "../lib/acrithis";
import { parseOfferings } from "./acrithis";

// Trimmed from the wiki page on Dec 24 2026.
const page = `<!-- Valid item names for AcrithisItem1 to 5 below:
Orokin Reactor
-->{{#vardefine:AcrithisObserved|December 21, 2026}}<!--
-->{{#vardefine:AcrithisItem1|Orokin Catalyst}}<!--
-->{{#vardefine:AcrithisItem2|10,000 Kuva}}<!--
-->{{#vardefine:AcrithisItem3|Pistol Riven Mod}}<!--
-->{{#vardefine:AcrithisItem4|Shotgun Riven Mod}}<!--
-->{{#vardefine:AcrithisItem5|Rifle Riven Mod}}<!--
--><noinclude>'''as of {{#var:AcrithisObserved}}:''' {{#var:AcrithisItem1}}</noinclude>`;

const WEEK = Date.UTC(2026, 11, 21);

describe("parseOfferings", () => {
  it("reads the week and the five offers off the wiki page", () => {
    expect(parseOfferings(page)).toEqual({
      week: WEEK,
      wares: ["Orokin Catalyst", "10,000 Kuva", "Pistol Riven Mod", "Shotgun Riven Mod", "Rifle Riven Mod"],
    });
  });

  it("drops names she cannot sell and repeats", () => {
    const edited = page.replace("|10,000 Kuva", "|Free Platinum").replace("|Rifle Riven Mod", "|Orokin Catalyst");
    expect(parseOfferings(edited)?.wares).toEqual(["Orokin Catalyst", "Pistol Riven Mod", "Shotgun Riven Mod"]);
    expect(parseOfferings(page.replace("|10,000 Kuva", "|constructor"))?.wares).toHaveLength(4);
  });

  it("answers nothing without a date or a known offer", () => {
    expect(parseOfferings(page.replace("December 21, 2026", "soon"))).toBeNull();
    expect(parseOfferings("{{#vardefine:AcrithisObserved|December 21, 2026}}")).toBeNull();
    expect(parseOfferings("")).toBeNull();
  });
});

describe("acrithisWeek", () => {
  it("turns over on Monday at 00:00 UTC, not Sunday", () => {
    expect(acrithisWeek(Date.UTC(2026, 11, 27, 23, 59))).toBe(WEEK);
    expect(acrithisWeek(Date.UTC(2026, 11, 28))).toBe(Date.UTC(2026, 11, 28));
  });
});
