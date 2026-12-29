import { describe, expect, it } from "vitest";

import { parseWares } from "./natahgasa";

// Trimmed from the wiki page on Dec 28 2026.
const page = `===Wares===
;Weekly Rotation - Updated December, 28th
Resets every Monday 0:00 UTC
{{OfferingsBox|RivenCipher.png|Veiled Riven Cipher|Veiled Riven Cipher|Chips|10000|currency2=Hydraulystic Fluid|cost2=40}}
{{OfferingsBox|AuraForma.png|Omni Forma|Omni Forma|Chips|29740|currency2=Universal Amniotika|cost2=70}}
{{OfferingsBox|Kuva.png|Kuva|5 X 20000 Kuva|Sentient Vitalizer|550|currency2=Chimeric Distillate|cost2=20}}
{{PrettyCollapsible|Previously-Offered Wares}}
{{SynOfferBoxM|UmbraForma.png|Umbra Forma|Umbra Forma}}`;

const NOW = Date.UTC(2026, 11, 28, 6);
const WEEK = Date.UTC(2026, 11, 28);

describe("parseWares", () => {
  it("reads the week, the wares and both prices off the wiki page", () => {
    expect(parseWares(page, NOW)).toEqual({
      week: WEEK,
      offers: [
        {
          item: "Veiled Riven Cipher",
          costs: [
            { resource: "Chips", amount: 10000 },
            { resource: "Hydraulystic Fluid", amount: 40 },
          ],
        },
        {
          item: "Omni Forma",
          costs: [
            { resource: "Chips", amount: 29740 },
            { resource: "Universal Amniotika", amount: 70 },
          ],
        },
        {
          item: "Kuva",
          costs: [
            { resource: "Sentient Vitalizer", amount: 550 },
            { resource: "Chimeric Distillate", amount: 20 },
          ],
        },
      ],
    });
  });

  it("drops unknown wares, unknown prices, repeats and commented out boxes", () => {
    const items = (text: string) => parseWares(text, NOW)?.offers.map((offer) => offer.item);
    expect(items(page.replaceAll("Omni Forma", "Free Platinum"))).toEqual(["Veiled Riven Cipher", "Kuva"]);
    expect(items(page.replace("|29740|", "|lots|"))).toEqual(["Veiled Riven Cipher", "Kuva"]);
    expect(items(page.replace("=Universal Amniotika", "=Platinum"))).toEqual(["Veiled Riven Cipher", "Kuva"]);
    expect(items(page.replaceAll("Omni Forma", "Kuva"))).toEqual(["Veiled Riven Cipher", "Kuva"]);
    expect(items(page.replace(/(\{\{OfferingsBox\|Aura.*\}\})/, "<!-- $1 -->"))).toEqual(["Veiled Riven Cipher", "Kuva"]);
  });

  it("reads a price typed with commas and a ware with one price", () => {
    const edited = page.replace("|29740|currency2=Universal Amniotika|cost2=70", "|29,740");
    expect(parseWares(edited, NOW)?.offers[1].costs).toEqual([{ resource: "Chips", amount: 29740 }]);
  });

  it("puts a December date read in January in the year before", () => {
    expect(parseWares(page, Date.UTC(2027, 0, 2))?.week).toBe(WEEK);
    expect(parseWares(page.replace("December, 28th", "January 4"), Date.UTC(2027, 0, 4, 1))?.week).toBe(Date.UTC(2027, 0, 4));
  });

  it("answers nothing without a date or a known ware", () => {
    expect(parseWares(page.replace(" - Updated December, 28th", ""), NOW)).toBeNull();
    expect(parseWares(page.replace("December, 28th", "Smarch, 28th"), NOW)).toBeNull();
    expect(parseWares(page.replaceAll("OfferingsBox", "Other"), NOW)).toBeNull();
    expect(parseWares("", NOW)).toBeNull();
  });
});
