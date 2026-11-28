"use client";
import { explorerTx } from "../config/env";
import type { Tx } from "../hooks/useFairPass";

export function Banner({ tone = "info", children }: { tone?: "info" | "warn" | "demo" | "error"; children: React.ReactNode }) {
  const c = { info: "border-azure/40 bg-azure/10 text-blue-100", warn: "border-amber-400/40 bg-amber-400/10 text-amber-100", demo: "border-fuchsia-400/50 bg-fuchsia-500/10 text-fuchsia-100", error: "border-rose-500/40 bg-rose-500/10 text-rose-100" }[tone];
  return <div className={`rounded-xl border px-4 py-3 text-sm ${c}`}>{children}</div>;
}

export function TxBanner({ tx, onClose }: { tx: Tx; onClose: () => void }) {
  if (tx.phase === "idle") return null;
  const tone = tx.phase === "error" ? "border-rose-500/50 bg-rose-950/90" : tx.phase === "success" ? "border-emerald-400/50 bg-emerald-950/90" : "border-azure/50 bg-slate-900/95";
  return (
    <div className={`fixed bottom-5 right-5 z-50 w-[min(92vw,380px)] animate-rise rounded-2xl border p-4 shadow-2xl ${tone}`} role="status">
      <div className="flex items-start justify-between gap-3">
        <div className="text-sm">
          {tx.phase === "pending" && <p className="flex items-center gap-2 font-semibold"><span className="h-3 w-3 animate-spin rounded-full border-2 border-cyan2 border-t-transparent" />{tx.label}… confirm in Phantom, then wait for the network.</p>}
          {tx.phase === "success" && <p className="font-semibold text-emerald-200">Confirmed on Devnet: {tx.label}</p>}
          {tx.phase === "error" && <p className="font-semibold text-rose-200">Failed: {tx.label}</p>}
          {tx.message && <p className="mt-1 text-slate-300">{tx.message}</p>}
          {tx.sig && <a className="mt-2 inline-block text-cyan2 underline" href={explorerTx(tx.sig)} target="_blank" rel="noreferrer">View on Solana Explorer ↗</a>}
        </div>
        {tx.phase !== "pending" && <button onClick={onClose} className="text-slate-400 hover:text-white" aria-label="Dismiss">✕</button>}
      </div>
    </div>
  );
}

export function ConfirmDialog({ open, title, body, confirmLabel, onConfirm, onCancel }: { open: boolean; title: string; body: string; confirmLabel: string; onConfirm: () => void; onCancel: () => void }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" onClick={onCancel}>
      <div className="card w-full max-w-md animate-rise p-6" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal>
        <h3 className="font-display text-xl font-bold">{title}</h3>
        <p className="mt-3 text-slate-300">{body}</p>
        <div className="mt-6 flex justify-end gap-3">
          <button className="btn-ghost" onClick={onCancel}>Keep my purchase</button>
          <button className="btn-danger" onClick={onConfirm}>{confirmLabel}</button>
        </div>
      </div>
    </div>
  );
}
