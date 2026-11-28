"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { computeReputation, formatUsdc, rankCreators } from "../lib/reputation";
import { useCreators, type CreatorRecord } from "../hooks/useCreators";
import { ScoreRing } from "./ReputationCard";

const short = (a: string) => `${a.slice(0, 4)}…${a.slice(-4)}`;
const PctCell = ({ v }: { v: number | null }) => <>{v === null ? <span className="text-slate-500">N/A</span> : `${v}%`}</>;

export function CreatorRow({ rank, c }: { rank: number; c: CreatorRecord }) {
  const rep = computeReputation(c.counters);
  return (
    <Link href={`/creators/${c.creator}`} className="card block p-5 transition hover:border-volt/60 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan2">
      <div className="flex flex-wrap items-center gap-5">
        <div className="font-display text-2xl font-bold text-slate-500">#{rank}</div>
        <div className="min-w-[10rem] flex-1">
          <div className="font-mono text-sm font-semibold">{short(c.creator)}</div>
          <div className="text-xs text-slate-400">{c.counters.totalPurchases.toString()} purchase{c.counters.totalPurchases === 1n ? "" : "s"}{rep.preliminary && <span className="ml-2 rounded bg-amber-400/20 px-1.5 py-0.5 text-amber-200">Preliminary</span>}</div>
        </div>
        <dl className="grid grid-cols-2 gap-x-8 gap-y-1 text-sm sm:grid-cols-5">
          <div><dt className="text-xs text-slate-500">Continuation</dt><dd className="font-semibold"><PctCell v={rep.continuationPct} /></dd></div>
          <div><dt className="text-xs text-slate-500">Refund rate</dt><dd className="font-semibold"><PctCell v={rep.refundRatePct} /></dd></div>
          <div><dt className="text-xs text-slate-500">Earned</dt><dd className="font-semibold">{formatUsdc(c.counters.totalPaidToCreator)}</dd></div>
          <div><dt className="text-xs text-slate-500">Refunded</dt><dd className="font-semibold">{formatUsdc(c.counters.totalRefunded)}</dd></div>
          <div><dt className="text-xs text-slate-500">Sample</dt><dd className="font-semibold">{c.counters.totalPurchases.toString()}</dd></div>
        </dl>
        <ScoreRing score={rep.trustScore} size={72} />
      </div>
    </Link>
  );
}

export default function CreatorDirectory({ limit, showSearch }: { limit?: number; showSearch?: boolean }) {
  const { creators, loading, error, reload, configured } = useCreators();
  const [q, setQ] = useState("");
  const ranked = useMemo(() => {
    const list = rankCreators((creators ?? []).map((c) => ({ ...c, counters: c.counters })));
    const f = q.trim().toLowerCase();
    const filtered = f ? list.filter((r) => r.item.creator.toLowerCase().includes(f)) : list;
    return limit ? filtered.slice(0, limit) : filtered;
  }, [creators, q, limit]);

  if (!configured) return <div className="card p-6 text-slate-300">Set <code>NEXT_PUBLIC_PROGRAM_ID</code> to load creators from Solana Devnet. See the README.</div>;
  return (
    <div className="space-y-3">
      {showSearch && <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by creator wallet address" aria-label="Search creators by wallet address" className="w-full rounded-xl border border-edge bg-white/5 px-4 py-2.5 text-sm outline-none focus:border-volt" />}
      {loading && [0, 1, 2].map((i) => <div key={i} className="card h-24 animate-pulse bg-white/[.03]" aria-hidden />)}
      {error && <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 text-sm text-rose-100" role="alert">Could not load creators: {error} <button className="ml-2 underline" onClick={reload}>Retry</button></div>}
      {!loading && !error && ranked.length === 0 && <div className="card p-8 text-center text-slate-300">{q ? "No creator matches that address." : "No creators have initialised a course on this network yet. Reputation appears here automatically once a creator runs initialize_course."}</div>}
      {ranked.map((r, i) => <CreatorRow key={r.item.creator} rank={i + 1} c={r.item} />)}
    </div>
  );
}
