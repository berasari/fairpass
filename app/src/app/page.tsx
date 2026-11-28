"use client";
import { useWallet } from "@solana/wallet-adapter-react";
import Header from "../components/Header";
import CourseSection from "../components/CourseSection";
import TrustDashboard from "../components/TrustDashboard";
import History from "../components/History";
import CreatorDirectory from "../components/CreatorDirectory";
import Link from "next/link";
import { Banner, TxBanner } from "../components/ui";
import { useActions, useChainData, useHistory } from "../hooks/useFairPass";
import { CREATOR, PROGRAM_ID } from "../config/env";
import { COURSE_ID } from "../config/course";
import { derivePdas } from "../lib/program";

export default function Home() {
  const { connected } = useWallet();
  const chain = useChainData();
  const actions = useActions(chain, chain.refresh);
  const history = useHistory(actions.tx.sig ?? "none");
  const statsAddress = PROGRAM_ID && CREATOR ? derivePdas(PROGRAM_ID, COURSE_ID, CREATOR).stats.toBase58() : null;

  return (
    <main id="top">
      <Header isDevnet={chain.isDevnet} />

      <section className="mx-auto max-w-6xl px-5 pb-6 pt-16 md:pt-24">
        <div className="animate-rise">
          <span className="rounded-full border border-edge bg-white/5 px-3 py-1 text-xs text-slate-300">Built on Solana Devnet · escrow + on-chain reputation</span>
          <h1 className="mt-5 max-w-3xl font-display text-5xl font-bold leading-tight md:text-6xl">Pay only for the education you <span className="grad-text">unlock.</span></h1>
          <p className="mt-5 max-w-2xl text-lg text-slate-300">Deposit once into an on-chain escrow. Each module you unlock pays the creator for that module only. Stop learning? Your remaining balance comes straight back.</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <a href="#course" className="btn-primary">Explore the course</a>
            <a href="#trust" className="btn-ghost">See creator trust score</a>
          </div>
        </div>
        <div className="mt-12 grid gap-4 md:grid-cols-3">
          {[["1 · Deposit", "Your USDC sits in an escrow account controlled by a program-derived address, not by the creator."], ["2 · Unlock", "Release 3, 4 or 5 USDC to the creator module by module, whenever you are ready."], ["3 · Leave anytime", "Cancel and the unspent escrow returns to your wallet. Unlocked modules stay paid."]].map(([h, b]) => (
            <div key={h} className="card p-5"><div className="font-display text-lg font-semibold grad-text">{h}</div><p className="mt-2 text-sm text-slate-300">{b}</p></div>
          ))}
        </div>
      </section>

      <CourseSection
        purchase={chain.purchase} balance={chain.balance} courseReady={!!chain.course} configMissing={chain.configMissing} error={chain.error}
        loading={chain.loading} tx={actions.tx} onBuy={actions.buy} onUnlock={actions.unlock} onCancel={actions.cancel}
        creator={CREATOR?.toBase58() ?? ""} isDevnet={chain.isDevnet}
      />
      <TrustDashboard stats={chain.stats} statsAddress={statsAddress} loading={chain.loading} configured={chain.configMissing.length === 0} />
      <section id="leaderboard" className="mx-auto max-w-6xl px-5 pb-16">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div><p className="text-sm font-semibold uppercase tracking-widest text-cyan2">Creator leaderboard</p>
            <h2 className="mt-2 font-display text-3xl font-bold">Money-Verified <span className="grad-text">Course Quality</span></h2>
            <p className="mt-2 max-w-2xl text-sm text-slate-300">Open to everyone, no wallet needed. A trust signal built from real payments and refunds, not proof of learning outcomes.</p></div>
          <Link href="/creators" className="btn-ghost">View all creators</Link>
        </div>
        <div className="mt-6"><CreatorDirectory limit={5} /></div>
      </section>
      <History items={history.items} loading={history.loading} connected={connected} />
      <footer className="border-t border-edge/60 py-8 text-center text-xs text-slate-500">FairPass · Solana Devnet MVP · test tokens only · not audited. Email login, access cNFTs, encrypted content and certificates are planned and not yet implemented.</footer>
      <TxBanner tx={actions.tx} onClose={actions.dismiss} />
    </main>
  );
}
