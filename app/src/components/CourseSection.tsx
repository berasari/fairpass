"use client";
import { useState } from "react";
import dynamic from "next/dynamic";
import { useWallet } from "@solana/wallet-adapter-react";
import { COURSE, TOTAL_PRICE, usdc } from "../config/course";
import { explorerAddr } from "../config/env";
import { Banner, ConfirmDialog } from "./ui";
import type { PurchaseData, Tx } from "../hooks/useFairPass";

const WalletMultiButton = dynamic(() => import("@solana/wallet-adapter-react-ui").then((m) => m.WalletMultiButton), { ssr: false });

interface Props {
  purchase: PurchaseData | null; balance: number | null; courseReady: boolean; configMissing: string[]; error: string | null; loading: boolean;
  tx: Tx; onBuy: () => void; onUnlock: (id: number) => void; onCancel: () => void; creator: string; isDevnet: boolean | null;
}

export default function CourseSection(p: Props) {
  const { connected } = useWallet();
  const [preview, setPreview] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const busy = p.tx.phase === "pending";
  const active = p.purchase?.status === "active";
  const cancelled = p.purchase?.status === "cancelled";
  const completed = p.purchase?.status === "completed";
  const nextLocked = p.purchase ? p.purchase.unlocked.findIndex((u) => !u) + 1 : 0; // 1-based id of next module
  const enough = (p.balance ?? 0) >= TOTAL_PRICE;

  return (
    <section id="course" className="mx-auto grid max-w-6xl gap-6 px-5 py-14 lg:grid-cols-[1.6fr_1fr]">
      <div>
        <p className="text-sm font-semibold uppercase tracking-widest text-cyan2">Example course</p>
        <h2 className="mt-2 font-display text-3xl font-bold">{COURSE.title}</h2>
        <p className="mt-2 text-slate-300">By <b>{COURSE.creatorName}</b> · {COURSE.creatorBio}</p>
        {p.creator && <a className="text-xs text-cyan2 underline" href={explorerAddr(p.creator)} target="_blank" rel="noreferrer">Creator wallet on Explorer ↗</a>}

        <div className="mt-6 space-y-3">
          {COURSE.modules.map((m) => {
            const unlocked = m.id > 0 && !!p.purchase?.unlocked[m.id - 1];
            const isNext = active && nextLocked === m.id;
            return (
              <div key={m.id} className={`card flex flex-col gap-3 p-5 transition md:flex-row md:items-center md:justify-between ${unlocked ? "border-emerald-400/40" : ""}`}>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs text-slate-400">Module {m.id}</span>
                    {m.id === 0 && <span className="rounded-full bg-emerald-400/15 px-2 py-0.5 text-xs text-emerald-200">Free preview</span>}
                    {unlocked && <span className="rounded-full bg-emerald-400/15 px-2 py-0.5 text-xs text-emerald-200">Unlocked · paid ✓</span>}
                    {m.id > 0 && !unlocked && !p.purchase && <span className="rounded-full bg-white/10 px-2 py-0.5 text-xs text-slate-300">Locked</span>}
                    {m.id > 0 && !unlocked && cancelled && <span className="rounded-full bg-rose-400/15 px-2 py-0.5 text-xs text-rose-200">Refunded</span>}
                  </div>
                  <h3 className="mt-1 font-display text-lg font-semibold">{m.title}</h3>
                  <p className="text-sm text-slate-400">{m.blurb}</p>
                  {(m.id === 0 ? preview : unlocked) && <ul className="mt-2 list-disc pl-5 text-sm text-slate-300">{m.lessons.map((l) => <li key={l}>{l}</li>)}</ul>}
                </div>
                <div className="flex shrink-0 items-center gap-3">
                  <span className="font-display text-lg font-bold">{m.price === 0 ? "Free" : `${usdc(m.price)} USDC`}</span>
                  {m.id === 0 && <button className="btn-ghost" onClick={() => setPreview((v) => !v)}>{preview ? "Hide" : "Watch preview"}</button>}
                  {m.id > 0 && !unlocked && active && (
                    <button className="btn-primary" disabled={busy || !isNext} onClick={() => p.onUnlock(m.id)} title={isNext ? "" : "Unlock the previous module first"}>Unlock</button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <aside className="lg:sticky lg:top-24 lg:self-start">
        <div className="card p-6">
          <div className="text-sm text-slate-400">Total course price</div>
          <div className="font-display text-4xl font-bold">{usdc(TOTAL_PRICE)} <span className="text-lg text-slate-400">USDC</span></div>
          <p className="mt-2 text-sm text-slate-300">Paid into escrow. Each unlock sends only that module&apos;s price to the creator. Leave any time and get the rest back.</p>

          <div className="mt-5 space-y-3">
            {p.configMissing.length > 0 && <Banner tone="warn">Not configured: <code>{p.configMissing.join(", ")}</code>. See README → Environment.</Banner>}
            {p.error && <Banner tone="error">{p.error}</Banner>}
            {p.isDevnet === false && <Banner tone="error">Your RPC endpoint is not Devnet. Transactions are disabled.</Banner>}
            {!p.courseReady && !p.loading && p.configMissing.length === 0 && !p.error && <Banner tone="warn">The course account is not initialised on this network yet (run <code>initialize_course</code>).</Banner>}

            {!connected && <div className="[&_button]:w-full"><WalletMultiButton>Connect Phantom to buy</WalletMultiButton></div>}

            {connected && !p.purchase && (
              <>
                <div className="text-xs text-slate-400">Your test USDC: <b className="text-slate-200">{p.balance === null ? "…" : usdc(p.balance)}</b></div>
                {!enough && p.balance !== null && <Banner tone="warn">You need at least {usdc(TOTAL_PRICE)} test USDC. See README → Test USDC setup.</Banner>}
                <button className="btn-primary w-full" disabled={busy || !p.courseReady || !enough || p.isDevnet === false} onClick={p.onBuy}>{busy ? "Waiting for confirmation…" : `Buy course · ${usdc(TOTAL_PRICE)} USDC`}</button>
              </>
            )}

            {connected && p.purchase && (
              <div className="space-y-3">
                <div className="rounded-xl border border-edge bg-white/[.03] p-4 text-sm">
                  <div className="flex justify-between"><span className="text-slate-400">Status</span><b className={cancelled ? "text-rose-300" : "text-emerald-300"}>{p.purchase.status}</b></div>
                  <div className="mt-1 flex justify-between"><span className="text-slate-400">Paid</span><b>{usdc(p.purchase.totalPaid)} USDC</b></div>
                  <div className="mt-1 flex justify-between"><span className="text-slate-400">Left in escrow</span><b>{usdc(p.purchase.remaining)} USDC</b></div>
                </div>
                {active && <button className="btn-danger w-full" disabled={busy} onClick={() => setConfirm(true)}>Cancel purchase / request refund</button>}
                {completed && <Banner tone="info">All modules unlocked. Nothing left in escrow.</Banner>}
                {cancelled && <Banner tone="info">Purchase cancelled. Remaining escrow was returned to your wallet.</Banner>}
              </div>
            )}
          </div>
        </div>
      </aside>

      <ConfirmDialog
        open={confirm} title="Cancel and refund?" confirmLabel="Confirm refund"
        body={`You will receive your remaining escrow balance back${p.purchase ? ` (${usdc(p.purchase.remaining)} USDC)` : ""}. Previously unlocked modules are not refundable.`}
        onCancel={() => setConfirm(false)} onConfirm={() => { setConfirm(false); p.onCancel(); }}
      />
    </section>
  );
}
