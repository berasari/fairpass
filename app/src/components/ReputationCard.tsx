"use client";
import { checkCounterIntegrity, computeReputation, formatUsdc, type CreatorCounters } from "../lib/reputation";
import { explorerAddr } from "../config/env";

export function ScoreRing({ score, size = 176 }: { score: number | null; size?: number }) {
  const r = 70, c = 2 * Math.PI * r, off = c * (1 - (score ?? 0) / 100);
  return (
    <svg viewBox="0 0 180 180" width={size} height={size} className="shrink-0" role="img" aria-label={score === null ? "Trust score unavailable: not enough data" : `Trust score ${score} out of 100`}>
      <defs><linearGradient id="ringg" x1="0" x2="1"><stop offset="0" stopColor="#8b7dff" /><stop offset="1" stopColor="#22d3ee" /></linearGradient></defs>
      <circle cx="90" cy="90" r={r} fill="none" stroke="#1c2547" strokeWidth="12" />
      {score !== null && <circle cx="90" cy="90" r={r} fill="none" stroke="url(#ringg)" strokeWidth="12" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={off} transform="rotate(-90 90 90)" style={{ transition: "stroke-dashoffset 1s ease" }} />}
      {score === null
        ? <><text x="90" y="88" textAnchor="middle" fill="#94a3b8" fontSize="26" fontWeight="700">N/A</text><text x="90" y="112" textAnchor="middle" fill="#94a3b8" fontSize="12">not enough data</text></>
        : <><text x="90" y="98" textAnchor="middle" fill="#fff" fontSize="44" fontWeight="700">{score}</text><text x="90" y="120" textAnchor="middle" fill="#94a3b8" fontSize="13">out of 100</text></>}
    </svg>
  );
}

export function Meter({ label, pct, num, den, numLabel, denLabel, tone, lowerIsBetter }: {
  label: string; pct: number | null; num: bigint; den: bigint; numLabel: string; denLabel: string; tone: string; lowerIsBetter?: boolean;
}) {
  return (
    <div>
      <div className="flex items-baseline justify-between text-sm">
        <span className="font-medium">{label} <span className="text-xs font-normal text-slate-500">{lowerIsBetter ? "lower is better" : "higher is better"}</span></span>
        <span className="font-display text-lg font-bold">{pct === null ? "N/A" : `${pct}%`}</span>
      </div>
      <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-white/10" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct ?? undefined} aria-label={label}>
        <div className={`h-full rounded-full transition-all duration-700 ${tone}`} style={{ width: `${pct ?? 0}%` }} />
      </div>
      <p className="mt-1 text-xs text-slate-400">
        {pct === null ? `Unavailable: no ${denLabel} yet.` : <><b className="text-slate-200">{num.toString()}</b> {numLabel} ÷ <b className="text-slate-200">{den.toString()}</b> {denLabel}</>}
      </p>
    </div>
  );
}

/** Full public reputation dashboard for one creator's on-chain counters. */
export default function ReputationCard({ counters, statsAddress }: { counters: CreatorCounters; statsAddress: string }) {
  const rep = computeReputation(counters);
  const issues = checkCounterIntegrity(counters);
  const stat = (k: string, v: string, hint?: string) => (
    <div key={k} className="rounded-xl border border-edge bg-white/[.03] p-4"><div className="text-xs text-slate-400">{k}</div><div className="mt-1 font-display text-2xl font-bold">{v}</div>{hint && <div className="mt-0.5 text-[11px] text-slate-500">{hint}</div>}</div>
  );
  return (
    <div className="card p-6 md:p-8">
      <div className="flex flex-col items-center gap-8 md:flex-row">
        <div className="text-center">
          <ScoreRing score={rep.trustScore} />
          {rep.trustScore !== null && rep.preliminary && <span className="mt-2 inline-block rounded bg-amber-400/20 px-2 py-0.5 text-xs text-amber-200">Preliminary: fewer than 20 purchases</span>}
        </div>
        <div className="w-full space-y-5">
          <Meter label="Continuation rate" pct={rep.continuationPct} num={counters.module2Unlocks} den={counters.module1Unlocks} numLabel="buyers unlocked Module 2" denLabel="buyers unlocked Module 1" tone="bg-gradient-to-r from-volt to-azure" />
          <Meter label="Refund rate" pct={rep.refundRatePct} num={counters.cancelledPurchases} den={counters.totalPurchases} numLabel="cancelled purchases" denLabel="total purchases" tone="bg-gradient-to-r from-azure to-cyan2" lowerIsBetter />
          <p className="text-xs text-slate-400">Trust Score = Continuation Rate × 70% + (100% − Refund Rate) × 30%. Sample size: <b className="text-slate-200">{counters.totalPurchases.toString()}</b> purchase{counters.totalPurchases === 1n ? "" : "s"}.</p>
        </div>
      </div>

      <div className="mt-8 grid grid-cols-2 gap-3 md:grid-cols-4">
        {stat("Total purchases", counters.totalPurchases.toString())}
        {stat("Module 1 unlocks", counters.module1Unlocks.toString())}
        {stat("Module 2 unlocks", counters.module2Unlocks.toString())}
        {stat("Module 3 unlocks", counters.module3Unlocks.toString())}
        {stat("Paid to creator", `${formatUsdc(counters.totalPaidToCreator)} USDC`)}
        {stat("Returned to buyers", `${formatUsdc(counters.totalRefunded)} USDC`)}
        {stat("Refunded purchases", rep.refundRatePct === null ? "N/A" : `${rep.refundRatePct}%`, "share of purchases cancelled")}
        {stat("Funds refunded", rep.fundsRefundedPct === null ? "N/A" : `${rep.fundsRefundedPct}%`, "share of settled money returned")}
      </div>

      {issues.length > 0 && (
        <div className="mt-6 rounded-xl border border-amber-400/40 bg-amber-400/10 p-4 text-sm text-amber-100" role="alert">
          <b>Counter consistency warning.</b> The on-chain counters disagree with each other: {issues.map((i) => i.message).join(" ")} Treat these figures with caution and verify on Explorer.
        </div>
      )}
      <div className="mt-6 space-y-1 text-xs text-slate-400">
        <p>These figures are blockchain-verified purchasing and refund behaviour, read from the creator&apos;s on-chain CreatorStats account. An unlock means a buyer chose to release payment for a module. It is a measurable trust signal, not independent proof of educational quality or learning outcomes.</p>
        <a className="text-cyan2 underline" href={explorerAddr(statsAddress)} target="_blank" rel="noreferrer">Verify the CreatorStats account on Solana Explorer ↗</a>
      </div>
    </div>
  );
}
