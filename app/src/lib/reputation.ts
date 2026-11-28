// Public creator reputation, derived only from on-chain CreatorStats counters (u64 values as bigint).
// Trust Score = Continuation Rate x 70% + (100% - Refund Rate) x 30%, computed with exact integer math.
// "null" always means "not available" and must never be rendered as 0%.
export const PRELIMINARY_BELOW = 20; // purchases
/** Module prices enforced by the program (base units, 6 decimals): 3, 4 and 5 USDC. */
export const ONCHAIN_MODULE_PRICES: readonly bigint[] = [3_000_000n, 4_000_000n, 5_000_000n];

export interface CreatorCounters {
  totalPurchases: bigint;
  module1Unlocks: bigint;
  module2Unlocks: bigint;
  module3Unlocks: bigint;
  cancelledPurchases: bigint;
  totalRefunded: bigint;
  totalPaidToCreator: bigint;
  escrowHeld: bigint;
}

export interface Reputation {
  trustScore: number | null;          // 0-100, rounded half up; null = not enough data
  continuationPct: number | null;     // module2 / module1; null when module1 == 0
  refundRatePct: number | null;       // cancelled purchases / total purchases; null when no purchases
  fundsRefundedPct: number | null;    // refunded funds / (refunded + paid to creator); a different metric
  preliminary: boolean;               // fewer than PRELIMINARY_BELOW purchases
  sample: { purchases: bigint; module1: bigint; module2: bigint; cancelled: bigint };
}

/** Percentage with one-decimal precision using exact bigint division (no float drift for huge counters). */
export function pct(num: bigint, den: bigint): number | null {
  if (den <= 0n) return null;
  const tenths = (num * 1000n * 2n + den) / (den * 2n); // round half up
  return Number(tenths) / 10;
}

export function computeReputation(c: CreatorCounters): Reputation {
  const p = c.totalPurchases;
  const m1 = c.module1Unlocks;
  const money = c.totalRefunded + c.totalPaidToCreator;
  const base = {
    preliminary: p < BigInt(PRELIMINARY_BELOW),
    sample: { purchases: p, module1: m1, module2: c.module2Unlocks, cancelled: c.cancelledPurchases },
    continuationPct: pct(c.module2Unlocks, m1),
    refundRatePct: pct(c.cancelledPurchases, p),
    fundsRefundedPct: pct(c.totalRefunded, money),
  };
  if (p === 0n || m1 === 0n) return { ...base, trustScore: null };
  // score = (m2*70*p + (p - cancelled)*30*m1) / (m1*p), rounded half up
  const num = c.module2Unlocks * 70n * p + (p - c.cancelledPurchases) * 30n * m1;
  const den = m1 * p;
  return { ...base, trustScore: Number((2n * num + den) / (2n * den)) };
}

export interface IntegrityIssue { code: string; message: string }

/** Cross-checks counters against each other and the program's fixed prices. Empty array = consistent. */
export function checkCounterIntegrity(c: CreatorCounters): IntegrityIssue[] {
  const issues: IntegrityIssue[] = [];
  const bad = (code: string, message: string) => issues.push({ code, message });
  if (c.module1Unlocks > c.totalPurchases) bad("m1>purchases", "More Module 1 unlocks than purchases.");
  if (c.module2Unlocks > c.module1Unlocks) bad("m2>m1", "More Module 2 unlocks than Module 1 unlocks.");
  if (c.module3Unlocks > c.module2Unlocks) bad("m3>m2", "More Module 3 unlocks than Module 2 unlocks.");
  if (c.cancelledPurchases > c.totalPurchases) bad("cancelled>purchases", "More cancellations than purchases.");
  const [p1, p2, p3] = ONCHAIN_MODULE_PRICES;
  const expectedPaid = c.module1Unlocks * p1 + c.module2Unlocks * p2 + c.module3Unlocks * p3;
  if (expectedPaid !== c.totalPaidToCreator) bad("paid-mismatch", "Amount paid to creator does not match unlock counters.");
  const total = p1 + p2 + p3;
  if (c.totalPurchases * total !== c.totalPaidToCreator + c.totalRefunded + c.escrowHeld) {
    bad("funds-mismatch", "Paid + refunded + escrowed funds do not equal total deposits.");
  }
  return issues;
}

export interface RankedCreator<T> { item: T; rep: Reputation }

/** Highest trust score first; creators without a score sort last, then by purchases (desc). */
export function rankCreators<T extends { counters: CreatorCounters }>(items: T[]): RankedCreator<T>[] {
  return items
    .map((item) => ({ item, rep: computeReputation(item.counters) }))
    .sort((a, b) => {
      const sa = a.rep.trustScore, sb = b.rep.trustScore;
      if (sa === null && sb !== null) return 1;
      if (sa !== null && sb === null) return -1;
      if (sa !== null && sb !== null && sa !== sb) return sb - sa;
      const pa = a.item.counters.totalPurchases, pb = b.item.counters.totalPurchases;
      return pa === pb ? 0 : pa > pb ? -1 : 1;
    });
}

export const formatUsdc = (base: bigint): string => {
  const whole = base / 1_000_000n, frac = (base % 1_000_000n).toString().padStart(6, "0").slice(0, 2);
  return `${whole.toString()}.${frac}`;
};
