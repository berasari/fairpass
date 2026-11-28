"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import Header from "../../../components/Header";
import ReputationCard from "../../../components/ReputationCard";
import { useCreatorProfile } from "../../../hooks/useCreators";
import { explorerAddr, explorerTx } from "../../../config/env";
import { formatUsdc } from "../../../lib/reputation";

const LABEL = { PurchaseCreated: "Course purchased", ModuleUnlocked: "Module unlocked", PurchaseCancelled: "Purchase cancelled · refund" } as const;

export default function CreatorProfile() {
  const params = useParams<{ wallet: string }>();
  const wallet = String(params?.wallet ?? "");
  const p = useCreatorProfile(wallet);
  return (
    <main>
      <Header isDevnet={null} />
      <section className="mx-auto max-w-6xl px-5 py-12">
        <Link href="/creators" className="text-sm text-cyan2 underline">← All creators</Link>
        <h1 className="mt-3 font-display text-3xl font-bold">Creator reputation</h1>
        {!p.invalid && <p className="mt-1 break-all font-mono text-sm text-slate-300">{wallet} <a className="font-sans text-cyan2 underline" href={explorerAddr(wallet)} target="_blank" rel="noreferrer">Wallet on Explorer ↗</a></p>}
        <p className="mt-1 text-xs text-slate-500">Creators are identified by wallet address. FairPass has no on-chain profile names yet.</p>

        <div className="mt-8 space-y-8">
          {p.loading && <div className="card h-72 animate-pulse bg-white/[.03]" aria-label="Loading creator reputation" />}
          {p.invalid && <div className="card p-6 text-rose-200" role="alert">That is not a valid Solana wallet address.</div>}
          {p.error && <div className="card p-6 text-rose-200" role="alert">Could not load this creator: {p.error} <button className="ml-2 underline" onClick={p.reload}>Retry</button></div>}
          {!p.loading && !p.invalid && !p.error && !p.record && <div className="card p-6 text-slate-300">This wallet has no CreatorStats account on this network. It appears once the creator initialises a course.</div>}
          {p.record && (
            <>
              <ReputationCard counters={p.record.counters} statsAddress={p.record.statsAddress} />
              <div>
                <h2 className="font-display text-xl font-bold">Courses</h2>
                <div className="card mt-3 divide-y divide-edge">
                  {p.courses.length === 0 && <p className="p-5 text-sm text-slate-400">No course accounts could be listed.</p>}
                  {p.courses.map((c) => (
                    <div key={c.address} className="flex flex-wrap items-center justify-between gap-2 p-4 text-sm">
                      <div><div className="font-semibold">Course #{c.courseId}</div><div className="text-xs text-slate-400">Module prices: {c.modulePrices.map((x) => formatUsdc(x)).join(" / ")} USDC</div></div>
                      <a className="text-cyan2 underline" href={explorerAddr(c.address)} target="_blank" rel="noreferrer">Course account ↗</a>
                    </div>
                  ))}
                </div>
              </div>
              <div>
                <h2 className="font-display text-xl font-bold">Recent verified activity</h2>
                <p className="mt-1 text-xs text-slate-400">Decoded from FairPass program events in confirmed transactions (most recent 40 signatures). Buyer addresses are public on-chain.</p>
                <div className="card mt-3 divide-y divide-edge">
                  {p.activityError && <p className="p-5 text-sm text-amber-200">{p.activityError}</p>}
                  {!p.activityError && p.activity.length === 0 && <p className="p-5 text-sm text-slate-400">No transactions found yet.</p>}
                  {p.activity.map((a) => (
                    <div key={a.sig + a.kind + a.purchase + (a.moduleId ?? "")} className="flex flex-wrap items-center justify-between gap-2 p-4 text-sm">
                      <div><div className="font-semibold">{LABEL[a.kind]}{a.moduleId ? ` · module ${a.moduleId}` : ""}</div><div className="text-xs text-slate-400">{a.time ? new Date(a.time * 1000).toLocaleString("en-US") : "time unavailable"} · buyer {a.buyer.slice(0, 4)}…{a.buyer.slice(-4)}</div></div>
                      <div className="flex items-center gap-4"><span className="font-display font-bold">{formatUsdc(a.amount)} USDC</span><a className="text-cyan2 underline" href={explorerTx(a.sig)} target="_blank" rel="noreferrer">{a.sig.slice(0, 8)}… ↗</a></div>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>
      </section>
    </main>
  );
}
