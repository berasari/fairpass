"use client";
import { explorerTx } from "../config/env";
import { usdc } from "../config/course";
import type { HistoryItem } from "../hooks/useFairPass";

const LABEL = { PurchaseCreated: "Course purchased", ModuleUnlocked: "Module unlocked", PurchaseCancelled: "Purchase cancelled · refund received" } as const;

export default function History({ items, loading, connected }: { items: HistoryItem[]; loading: boolean; connected: boolean }) {
  return (
    <section id="activity" className="mx-auto max-w-6xl px-5 pb-20">
      <h2 className="font-display text-2xl font-bold">Your on-chain activity</h2>
      <p className="mt-1 text-sm text-slate-400">Decoded from real program events in your transactions.</p>
      <div className="card mt-5 divide-y divide-edge">
        {!connected && <p className="p-6 text-slate-300">Connect your wallet to see your activity.</p>}
        {connected && loading && <p className="p-6 text-slate-300">Loading transactions…</p>}
        {connected && !loading && items.length === 0 && <p className="p-6 text-slate-300">No FairPass transactions yet. Buy the course to get started.</p>}
        {items.map((h) => (
          <div key={h.sig + h.kind} className="flex flex-wrap items-center justify-between gap-2 p-4 text-sm">
            <div><div className="font-semibold">{LABEL[h.kind]}{h.moduleId ? ` · module ${h.moduleId}` : ""}</div><div className="text-xs text-slate-400">{h.time ? new Date(h.time * 1000).toLocaleString() : "time unavailable"}</div></div>
            <div className="flex items-center gap-4"><span className="font-display font-bold">{usdc(h.amount)} USDC</span><a className="text-cyan2 underline" href={explorerTx(h.sig)} target="_blank" rel="noreferrer">{h.sig.slice(0, 8)}… ↗</a></div>
          </div>
        ))}
      </div>
    </section>
  );
}
