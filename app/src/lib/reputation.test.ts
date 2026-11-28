import { test } from "node:test";
import assert from "node:assert/strict";
import { computeReputation, checkCounterIntegrity, rankCreators, pct, formatUsdc, type CreatorCounters } from "./reputation.ts";
import { computeTrust } from "./trustScore.ts";

const U = 1_000_000n;
const mk = (p: number, m1: number, m2: number, m3: number, cancelled: number, refunded: bigint, held = 0n): CreatorCounters => ({
  totalPurchases: BigInt(p), module1Unlocks: BigInt(m1), module2Unlocks: BigInt(m2), module3Unlocks: BigInt(m3),
  cancelledPurchases: BigInt(cancelled), totalRefunded: refunded,
  totalPaidToCreator: BigInt(m1) * 3n * U + BigInt(m2) * 4n * U + BigInt(m3) * 5n * U, escrowHeld: held,
});

test("continuation rate = module2 / module1", () => {
  assert.equal(computeReputation(mk(10, 10, 8, 0, 2, 0n)).continuationPct, 80);
  assert.equal(computeReputation(mk(7, 3, 1, 0, 0, 0n)).continuationPct, 33.3);
});
test("refund rate = cancelled / total purchases", () => {
  assert.equal(computeReputation(mk(10, 10, 8, 0, 2, 0n)).refundRatePct, 20);
});
test("trust score matches the documented formula (scenarios 80 and 53)", () => {
  assert.equal(computeReputation(mk(10, 10, 8, 0, 2, 0n)).trustScore, 80);
  assert.equal(computeReputation(mk(10, 10, 5, 0, 4, 0n)).trustScore, 53);
});
test("bigint score agrees with the legacy number implementation", () => {
  for (const [p, m1, m2, c] of [[10, 10, 8, 2], [37, 34, 26, 5], [100, 91, 40, 17], [3, 2, 1, 1]]) {
    const legacy = computeTrust({ totalPurchases: p, module1Unlocks: m1, module2Unlocks: m2, cancelledPurchases: c }).score;
    assert.equal(computeReputation(mk(p, m1, m2, 0, c, 0n)).trustScore, legacy);
  }
});
test("zero purchases and zero module-1 unlocks are 'not available', never 0%", () => {
  const none = computeReputation(mk(0, 0, 0, 0, 0, 0n));
  assert.equal(none.trustScore, null); assert.equal(none.continuationPct, null); assert.equal(none.refundRatePct, null);
  const noM1 = computeReputation(mk(5, 0, 0, 0, 5, 45n * U));
  assert.equal(noM1.trustScore, null); assert.equal(noM1.continuationPct, null); assert.equal(noM1.refundRatePct, 100);
});
test("fewer than 20 purchases is preliminary", () => {
  assert.equal(computeReputation(mk(19, 19, 10, 0, 1, 0n)).preliminary, true);
  assert.equal(computeReputation(mk(20, 20, 10, 0, 1, 0n)).preliminary, false);
});
test("refunded-purchases % and refunded-funds % are different metrics", () => {
  // 10 purchases, 2 cancelled after module 1 (9 USDC refunded each), 8 completed through module 1 only.
  const c = mk(10, 10, 0, 0, 2, 18n * U, 90n * U);
  const r = computeReputation(c);
  assert.equal(r.refundRatePct, 20);
  assert.equal(r.fundsRefundedPct, 37.5); // 18 / (18 + 30)
});
test("handles u64-scale counters without precision loss", () => {
  const big = 18_000_000_000_000_000_000n;
  const r = computeReputation({ totalPurchases: big, module1Unlocks: big, module2Unlocks: big / 2n, module3Unlocks: 0n, cancelledPurchases: big / 4n, totalRefunded: 0n, totalPaidToCreator: 0n, escrowHeld: 0n });
  assert.equal(r.continuationPct, 50); assert.equal(r.refundRatePct, 25); assert.equal(r.trustScore, 58); // 35 + 22.5 -> 58 (half up)
});
test("integrity check accepts consistent counters and flags tampering", () => {
  const ok = mk(10, 10, 6, 2, 3, 0n);
  // Build matching funds: deposits 120 = paid + refunded + held. paid = 30+24+10 = 64.
  const consistent = { ...ok, totalRefunded: 36n * U, escrowHeld: 20n * U };
  assert.deepEqual(checkCounterIntegrity(consistent), []);
  assert.ok(checkCounterIntegrity({ ...consistent, module2Unlocks: 11n }).length > 0);
  assert.ok(checkCounterIntegrity({ ...consistent, totalRefunded: 1n }).some((i) => i.code === "funds-mismatch"));
});
test("ranking: score desc, unscored last, ties by purchases", () => {
  const list = [
    { id: "none", counters: mk(0, 0, 0, 0, 0, 0n) },
    { id: "low", counters: mk(10, 10, 5, 0, 4, 0n) },
    { id: "high", counters: mk(10, 10, 8, 0, 2, 0n) },
    { id: "high-more", counters: mk(20, 20, 16, 0, 4, 0n) },
  ];
  assert.deepEqual(rankCreators(list).map((r) => r.item.id), ["high-more", "high", "low", "none"]);
});
test("pct and usdc formatting", () => {
  assert.equal(pct(1n, 0n), null);
  assert.equal(formatUsdc(12_345_678n), "12.34");
});
