import { test } from "node:test";
import assert from "node:assert/strict";
import { computeTrust } from "./trustScore.ts";

test("Scenario A -> 80", () => {
  const r = computeTrust({ totalPurchases: 10, module1Unlocks: 10, module2Unlocks: 8, cancelledPurchases: 2 });
  assert.equal(r.score, 80); assert.equal(r.continuationPct, 80); assert.equal(r.refundPct, 20);
});
test("Scenario B -> 53", () => {
  const r = computeTrust({ totalPurchases: 10, module1Unlocks: 10, module2Unlocks: 5, cancelledPurchases: 4 });
  assert.equal(r.score, 53); assert.equal(r.continuationPct, 50); assert.equal(r.refundPct, 40);
});
test("no purchases -> not enough data", () => {
  assert.equal(computeTrust({ totalPurchases: 0, module1Unlocks: 0, module2Unlocks: 0, cancelledPurchases: 0 }).score, null);
});
test("small sample flagged preliminary", () => {
  assert.equal(computeTrust({ totalPurchases: 10, module1Unlocks: 10, module2Unlocks: 8, cancelledPurchases: 2 }).preliminary, true);
});
