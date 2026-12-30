import assert from "node:assert/strict";
import test from "node:test";
import { calculateQuote } from "../src/calculators/index.js";

// Original unrounded list prices for 24 x 36, including the existing 16% surcharge.
const originalLists = [
  ["Clear Glass 5mm", [100.92, 103.704, 122.496]],
  ["Clear Glass 6mm", [107.88, 110.664, 129.456]],
  ["Tempered Glass 5mm", [177.48, 180.264, 224.112]],
  ["Tempered Glass 6mm", [182.7, 185.484, 229.332]],
];
const edgeWorks = ["Clean Cut", "Arrised Edge", "Polished Edge"];
const customerRates = {
  Guest: 1, Contractor: 0.7, House: 0.5, Special: 0.5, Elite: 0.45, Platinum: 0.45,
};
const cents = value => Math.round((value + Number.EPSILON) * 100) / 100;

test("Cut Glass increases 20% across all items, edge options, customer groups, and quantity totals", () => {
  for (const [item, lists] of originalLists) {
    for (const [index, edgeWork] of edgeWorks.entries()) {
      for (const [customerGroup, discount] of Object.entries(customerRates)) {
        for (const quantity of [1, 3]) {
          const label = `${item} / ${edgeWork} / ${customerGroup} / quantity ${quantity}`;
          const quote = calculateQuote({
            type: "cut_glass", item, edgeWork, customerGroup, quantity,
            widthInches: 24, heightInches: 36,
          });
          assert.equal(quote.ok, true, label);
          const expectedCad = cents(lists[index] * 1.2 * discount);
          const expectedUsd = cents(expectedCad * 0.72);
          assert.equal(quote.price.unitCad, expectedCad, label);
          assert.equal(quote.price.unitUsd, expectedUsd, label);
          assert.equal(quote.price.subtotalCad, cents(expectedCad * quantity), label);
          assert.equal(quote.price.subtotalUsd, cents(expectedUsd * quantity), label);
          assert.equal(quote.calculation.surchargeCad, cents(lists[index] * 0.16 / 1.16), label);
        }
      }
    }
  }
});
