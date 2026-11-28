"use client";
import dynamic from "next/dynamic";
import { useWallet } from "@solana/wallet-adapter-react";
import { explorerAddr } from "../config/env";

// Rendered client-only to avoid hydration mismatches.
const WalletMultiButton = dynamic(() => import("@solana/wallet-adapter-react-ui").then((m) => m.WalletMultiButton), { ssr: false });

export default function Header({ isDevnet }: { isDevnet: boolean | null }) {
  const { publicKey, wallet } = useWallet();
  const hasPhantom = typeof window !== "undefined" && !!(window as any).solana?.isPhantom;
  return (
    <header className="sticky top-0 z-40 border-b border-edge/60 bg-ink/70 backdrop-blur">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-5 py-3">
        <a href="/" className="flex items-center gap-2 font-display text-xl font-bold">
          <span className="grid h-8 w-8 place-items-center rounded-lg bg-gradient-to-br from-volt to-cyan2 text-ink">F</span>Fair<span className="grad-text">Pass</span>
        </a>
        <nav className="hidden gap-6 text-sm text-slate-300 md:flex">
          <a href="/#course" className="hover:text-white">Course</a><a href="/creators" className="hover:text-white">Creators</a><a href="/#trust" className="hover:text-white">Trust Score</a><a href="/#activity" className="hover:text-white">Activity</a>
        </nav>
        <div className="flex items-center gap-3">
          <span className={`hidden items-center gap-1.5 rounded-full border px-3 py-1 text-xs sm:flex ${isDevnet === false ? "border-rose-500/50 text-rose-200" : "border-emerald-400/40 text-emerald-200"}`}>
            <span className={`h-2 w-2 rounded-full ${isDevnet === false ? "bg-rose-400" : "bg-emerald-400"}`} />
            {isDevnet === false ? "RPC is NOT Devnet" : "Devnet"}
          </span>
          {publicKey && <a className="hidden text-xs text-slate-400 underline lg:block" href={explorerAddr(publicKey.toBase58())} target="_blank" rel="noreferrer">{publicKey.toBase58().slice(0, 4)}…{publicKey.toBase58().slice(-4)}</a>}
          <WalletMultiButton />
        </div>
      </div>
      {!hasPhantom && !wallet?.readyState && (
        <div className="bg-amber-400/10 px-5 py-2 text-center text-xs text-amber-100">
          Phantom not detected. <a className="underline" href="https://phantom.app/download" target="_blank" rel="noreferrer">Install Phantom</a>, switch it to Devnet (Settings → Developer Settings → Testnet Mode), then reload.
        </div>
      )}
    </header>
  );
}
