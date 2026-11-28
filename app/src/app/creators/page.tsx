"use client";
import Header from "../../components/Header";
import CreatorDirectory from "../../components/CreatorDirectory";

export default function CreatorsPage() {
  return (
    <main>
      <Header isDevnet={null} />
      <section className="mx-auto max-w-6xl px-5 py-14">
        <p className="text-sm font-semibold uppercase tracking-widest text-cyan2">Public creator reputation</p>
        <h1 className="mt-2 font-display text-4xl font-bold">Money-Verified <span className="grad-text">Course Quality</span></h1>
        <p className="mt-3 max-w-3xl text-slate-300">Every creator who has initialised a course on FairPass appears here, ranked by Trust Score. No wallet needed. The numbers come straight from each creator&apos;s on-chain CreatorStats account, updated inside every purchase, unlock and refund.</p>
        <p className="mt-2 max-w-3xl text-xs text-slate-400">Purchasing and unlocking behaviour is a measurable trust signal, not independent proof of educational quality or learning outcomes. Scores with fewer than 20 purchases are preliminary.</p>
        <div className="mt-8"><CreatorDirectory showSearch /></div>
      </section>
    </main>
  );
}
