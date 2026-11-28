"use client";
import { computeTrust } from "../lib/trustScore";
import { usdc } from "../config/course";
import { explorerAddr } from "../config/env";
import type { StatsData } from "../hooks/useFairPass";

function Bar({ label, pct, hint, tone }: { label: string; pct: number | null; hint: string; tone: string }) {
  return (
    <div>
      <div className="flex justify-between text-sm"><span className="font-medium">{label}</span><span className="text-slate-300">{pct === null ? "n/a" : `${pct.toFixed(0)}%`}</span></div>
      <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-white/10"><div className={`h-full rounded-full transition-all duration-700 ${tone}`} style={{ width: `${pct ?? 0}%` }} /></div>
      <p className="mt-1 text-xs text-slate-400">{hint}</p>
    </div>
  );
}

function Ring({ score }: { score: number | null }) {
  const r = 70, c = 2 * Math.PI * r, off = c * (1 - (score ?? 0) / 100);
  return (
    <svg viewBox="0 0 180 180" className="h-48 w-48 shrink-0" role="img" aria-label={score === null ? "Not enough data" : `Trust score ${score} out of 100`}>
      <defs><linearGradient id="g" x1="0" x2="1"><stop offset="0" stopColor="#8b7dff" /><stop offset="1" stopColor="#22d3ee" /></linearGradient></defs>
      <circle cx="90" cy="90" r={r} fill="none" stroke="#1c2547" strokeWidth="12" />
      <circle cx="90" cy="90" r={r} fill="none" stroke="url(#g)" strokeWidth="12" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={off} transform="rotate(-90 90 90)" style={{ transition: "stroke-dashoffset 1s ease" }} />
      {score === null
        ? <text x="90" y="95" textAnchor="middle" fill="#94a3b8" fontSize="15">Not enough data</text>
        : <><text x="90" y="98" textAnchor="middle" fill="#fff" fontSize="44" fontWeight="700">{score}</text><text x="90" y="120" textAnchor="middle" fill="#94a3b8" fontSize="13">out of 100</text></>}
    </svg>
  );
}

export default function TrustDashboard({ stats, statsAddress, loading, configured }: { stats: StatsData | null; statsAddress: string | null; loading: boolean; configured: boolean }) {
  const shown = stats;
  const t = shown ? computeTrust({ totalPurchases: shown.totalPurchases, module1Unlocks: shown.module1Unlocks, module2Unlocks: shown.module2Unlocks, cancelledPurchases: shown.cancelledPurchases }) : null;
  return (
    <section id="trust" className="mx-auto max-w-6xl px-5 py-16">
      <p className="text-sm font-semibold uppercase tracking-widest text-cyan2">Creator Trust Score</p>
      <h2 className="mt-2 font-display text-3xl font-bold md:text-4xl">Real money. Real decisions. <span className="grad-text">Verifiable creator reputation.</span></h2>
      <p className="mt-3 max-w-3xl text-slate-300">Star ratings can be faked. This score is computed from counters the Solana program updates inside every purchase, unlock and refund. Nobody can type in a review.</p>

      <div className={`card mt-8 p-6 md:p-8 `}>
        {!shown && (
          <div className="py-10 text-center text-slate-300">
            {loading ? "Reading CreatorStats from Devnet…" : !configured ? "Configure the program, mint and creator wallet (see .env.example) to read live stats." : "No CreatorStats account found on this network yet. It is created when the course is initialised."}
          </div>
        )}
        {shown && t && (
          <>
            <div className="flex flex-col items-center gap-8 md:flex-row">
              <Ring score={t.score} />
              <div className="w-full space-y-5">
                <Bar label="Continuation rate" pct={t.continuationPct} tone="bg-gradient-to-r from-volt to-azure" hint="Buyers who unlocked module 2 ÷ buyers who unlocked module 1." />
                <Bar label="Refund rate" pct={t.refundPct} tone="bg-gradient-to-r from-azure to-cyan2" hint="Cancelled purchases ÷ total purchases (lower is better)." />
                <p className="text-xs text-slate-400">Score = continuation × 70 + (1 − refund rate) × 30. Based on <b className="text-slate-200">{t.purchasesUsed}</b> purchase{t.purchasesUsed === 1 ? "" : "s"}.
                  {t.preliminary && <span className="ml-1 rounded bg-amber-400/20 px-1.5 py-0.5 text-amber-200">Preliminary: small sample</span>}</p>
              </div>
            </div>
            <div className="mt-8 grid grid-cols-2 gap-3 md:grid-cols-4">
              {[["Total purchases", String(shown.totalPurchases)], ["Module 1 unlocks", String(shown.module1Unlocks)], ["Module 2 unlocks", String(shown.module2Unlocks)], ["Module 3 unlocks", String(shown.module3Unlocks)], ["USDC earned", usdc(shown.totalPaidToCreator)], ["USDC refunded", usdc(shown.totalRefunded)], ["Held in escrow", usdc(shown.escrowHeld)], ["Cancelled", String(shown.cancelledPurchases)]].map(([k, v]) => (
                <div key={k} className="rounded-xl border border-edge bg-white/[.03] p-4"><div className="text-xs text-slate-400">{k}</div><div className="mt-1 font-display text-2xl font-bold">{v}</div></div>
              ))}
            </div>
            <div className="mt-6 space-y-1 text-xs text-slate-400">
              <p>An unlock means a buyer chose to release payment for a module. It is not proof they watched or completed it, and this is not an independent educational quality audit; it reflects real purchase, continuation and refund behaviour.</p>
              {statsAddress && <a className="text-cyan2 underline" href={explorerAddr(statsAddress)} target="_blank" rel="noreferrer">Verify the CreatorStats account on Solana Explorer ↗</a>}
            </div>
          </>
        )}
      </div>
    </section>
  );
}
