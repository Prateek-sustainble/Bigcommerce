import assert from "node:assert/strict";
import test from "node:test";
import { calculateQuote, getCalculatorPublicConfig } from "../src/calculators/index.js";

const cents = value => Math.round((value + Number.EPSILON) * 100) / 100;
const mirrorRates = { Guest: 1, Contractor: 0.7, House: 0.6, Special: 0.5, Elite: 0.475, Platinum: 0.45 };
const steelRates = { Guest: 1, Contractor: 0.7, House: 0.5, Special: 0.475, Elite: 0.45, Platinum: 0.45 };
const convexRates = { Guest: 1, Contractor: 0.8, House: 0.575, Special: 0.5, Elite: 0.475, Platinum: 0.45, Richelieu: 0.41 };

function defaults(type) {
  const input = { type };
  for (const field of getCalculatorPublicConfig(type).fields) {
    if (field.visibleWhen) continue;
    input[field.control === "dimension" ? `${field.name}Inches` : field.name] =
      field.defaultInches ?? field.default ?? field.options?.[0];
  }
  return input;
}

// Independent, unrounded pre-increase workbook amounts for the default sizes.
const fixtures = [
  ["series_850", 126.5, 1.08, mirrorRates],
  ["series_850_ft", 261, 1.08, mirrorRates],
  ["series_3200", 219.75, 1.08, mirrorRates],
  ["series_3200_ft", 346, 1.08, mirrorRates],
  ["series_855", 66.75, 1.1, steelRates],
  ["series_3205", 66.75 * 1.3, 1.1, steelRates],
  ["shelves", 66.75, 1.1, steelRates],
  ["series_3300", 311.25, 1.1, mirrorRates],
  ["convex_domes", 156 + 2 / 9, 1.06, convexRates],
  ["u_guard", 95.15, 1.1, steelRates],
  ["corner_guard", 50.25, 1.1, steelRates],
  ["kick_plates", 160 / 3, 1.1, steelRates],
];

test("product increases apply once across customer groups, quantity totals, and currencies", () => {
  for (const [type, originalList, increase, rates] of fixtures) {
    for (const [customerGroup, discount] of Object.entries(rates)) {
      for (const quantity of [1, 3]) {
        const label = `${type}/${customerGroup}/${quantity}`;
        const quote = calculateQuote({ ...defaults(type), customerGroup, quantity });
        assert.equal(quote.ok, true, label);
        const unitCad = cents(originalList * increase * discount);
        const unitUsd = cents(unitCad * 0.72);
        assert.equal(quote.price.unitCad, unitCad, label);
        assert.equal(quote.price.unitUsd, unitUsd, label);
        assert.equal(quote.price.subtotalCad, cents(unitCad * quantity), label);
        assert.equal(quote.price.subtotalUsd, cents(unitUsd * quantity), label);
        assert.equal(quote.calculation.priceMultiplier, increase, label);
        assert.equal(quote.calculation.listCadBeforePriceIncrease, cents(originalList), label);
        assert.equal(quote.calculation.listCadBeforeCustomerDiscount, cents(originalList * increase), label);
      }
    }
    for (const customerGroup of [undefined, "unknown", "default customer group"]) {
      const quote = calculateQuote({ ...defaults(type), customerGroup });
      assert.equal(quote.customerGroup, "Guest", `${type} fallback`);
      assert.equal(quote.price.unitCad, cents(originalList * increase), `${type} fallback`);
    }
  }
});

test("increases include glazing, frame, shelf, packaging, material, and guard extras", () => {
  const cases = [
    [{ type: "series_850", glazing: "6mm Mirror", frameFinishing: "Brushed Steel Gold", shelf: "Standard Shelf", packaging: "Standard 1 Per Box" }, 212.375, 1.08, mirrorRates],
    [{ type: "series_3200", glazing: "6mm w/ Shatter Stop", frameFinishing: "Powder Coat Black Frame", shelf: "Integral Shelf", packaging: "Standard 1 Per Box" }, 430.05, 1.08, mirrorRates],
    [{ type: "series_3200_ft", glazing: "6mm Mirror", frameFinishing: "Powder Coat White Stainless Steel Fixed Tilt Frame", shelf: "Integral", packaging: "Standard 1 Per Box" }, 563.3, 1.08, mirrorRates],
    [{ type: "u_guard", guard: "16ga Brushed Gold", easedEdge: "Yes", holes: "Countersunk", tape: "Yes" }, 132.5325, 1.1, steelRates],
    [{ type: "corner_guard", guard: "16ga Brushed Black", easedEdge: "Yes", holes: "Countersunk", tape: "Yes", angle: 95 }, 102.616875, 1.1, steelRates],
    [{ type: "shelves", item: "Series 3205", finish: "18GA Black Powder Coat Steel" }, 66.75 * 1.3 * 1.4, 1.1, steelRates],
  ];
  for (const [selections, originalList, increase, rates] of cases) {
    for (const [customerGroup, discount] of Object.entries(rates)) {
      const quote = calculateQuote({ ...defaults(selections.type), ...selections, customerGroup });
      assert.equal(quote.ok, true);
      assert.equal(quote.price.unitCad, cents(originalList * increase * discount), `${selections.type}/${customerGroup}`);
    }
  }
});

test("Series 3200 Fixed Tilt uses final cent rounding after its 8% increase", () => {
  const quote = calculateQuote({ ...defaults("series_3200_ft"), customerGroup: "Guest" });
  assert.equal(quote.price.unitCad, 373.68);
  assert.equal(quote.calculation.listCadBeforePriceIncrease, 346);
});

test("unlisted products retain their current prices and calculation fields", () => {
  for (const [type, unitCad] of [
    ["frameless_mirror", 67.86], ["cut_glass", 73.5], ["j_mould", 13.12],
    ["series_4100", 267.2], ["antique", 455.88],
  ]) {
    const quote = calculateQuote({ ...defaults(type), customerGroup: "House" });
    assert.equal(quote.ok, true, type);
    assert.equal(quote.price.unitCad, unitCad, type);
    assert.equal(Object.hasOwn(quote.calculation, "priceMultiplier"), false, type);
    assert.equal(Object.hasOwn(quote.calculation, "listCadBeforePriceIncrease"), false, type);
  }
});
