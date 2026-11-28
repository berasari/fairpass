// Deterministic Creator Trust Score from on-chain CreatorStats counters.
// Score = ContinuationRate*70 + (1-RefundRate)*30, integer math, rounded half up.
export const PRELIMINARY_BELOW = 20; // purchases

export interface StatsCounters {
  totalPurchases: number;
  module1Unlocks: number;
  module2Unlocks: number;
  cancelledPurchases: number;
}

export interface TrustResult {
  score: number | null; // null => "Not enough data"
  continuationPct: number | null;
  refundPct: number | null;
  preliminary: boolean;
  purchasesUsed: number;
}

export function computeTrust(s: StatsCounters): TrustResult {
  const p = s.totalPurchases;
  const m1 = s.module1Unlocks;
  const base = { purchasesUsed: p, preliminary: p < PRELIMINARY_BELOW };
  if (p === 0) return { ...base, score: null, continuationPct: null, refundPct: null };
  const refundPct = (s.cancelledPurchases * 100) / p;
  if (m1 === 0) return { ...base, score: null, continuationPct: null, refundPct };
  const num = s.module2Unlocks * 70 * p + (p - s.cancelledPurchases) * 30 * m1;
  const den = m1 * p;
  const score = Math.floor((2 * num + den) / (2 * den)); // round half up
  return { ...base, score, continuationPct: (s.module2Unlocks * 100) / m1, refundPct };
}
