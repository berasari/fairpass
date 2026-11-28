"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useAnchorWallet, useConnection } from "@solana/wallet-adapter-react";
import { PublicKey, SystemProgram } from "@solana/web3.js";
import { TOKEN_PROGRAM_ID, createAssociatedTokenAccountIdempotentInstruction, getAccount, getAssociatedTokenAddressSync } from "@solana/spl-token";
import { CREATOR, DEVNET_GENESIS, MINT, PROGRAM_ID, missingConfig } from "../config/env";
import { COURSE_ID } from "../config/course";
import { derivePdas, friendlyError, makeProgram, statusOf, Status } from "../lib/program";

export interface CourseData { creator: PublicKey; mint: PublicKey; modulePrices: number[]; }
export interface StatsData {
  totalPurchases: number; uniqueBuyers: number; module1Unlocks: number; module2Unlocks: number; module3Unlocks: number;
  cancelledPurchases: number; totalRefunded: number; totalPaidToCreator: number; escrowHeld: number;
}
export interface PurchaseData { status: Status; unlocked: boolean[]; remaining: number; totalPaid: number; }
export type Tx = { phase: "idle" | "pending" | "success" | "error"; label: string; sig?: string; message?: string };

const n = (b: any) => Number(b.toString());

/** Reads Course, CreatorStats, Purchase and the USDC balance; exposes refresh(). */
export function useChainData() {
  const { connection } = useConnection();
  const wallet = useAnchorWallet();
  const [course, setCourse] = useState<CourseData | null>(null);
  const [stats, setStats] = useState<StatsData | null>(null);
  const [purchase, setPurchase] = useState<PurchaseData | null>(null);
  const [balance, setBalance] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isDevnet, setIsDevnet] = useState<boolean | null>(null);
  const [tick, setTick] = useState(0);

  const refresh = useCallback(() => setTick((t) => t + 1), []);
  const buyerKey = wallet?.publicKey;

  useEffect(() => {
    connection.getGenesisHash().then((h) => setIsDevnet(h === DEVNET_GENESIS)).catch(() => setIsDevnet(null));
  }, [connection]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (missingConfig().length || !PROGRAM_ID || !CREATOR || !MINT) { setLoading(false); return; }
      setLoading(true); setError(null);
      try {
        const program = makeProgram(connection, wallet)!;
        const acc = program.account as any;
        const p = derivePdas(PROGRAM_ID, COURSE_ID, CREATOR, buyerKey);
        const [c, s, pu] = await Promise.all([
          acc.course.fetchNullable(p.course),
          acc.creatorStats.fetchNullable(p.stats),
          p.purchase ? acc.purchase.fetchNullable(p.purchase) : Promise.resolve(null),
        ]);
        let bal: number | null = null;
        if (buyerKey) {
          try { bal = Number((await getAccount(connection, getAssociatedTokenAddressSync(MINT, buyerKey))).amount); }
          catch { bal = 0; }
        }
        if (cancelled) return;
        setCourse(c && { creator: c.creator, mint: c.mint, modulePrices: c.modulePrices.map(n) });
        setStats(s && {
          totalPurchases: n(s.totalPurchases), uniqueBuyers: n(s.uniqueBuyers), module1Unlocks: n(s.module1Unlocks),
          module2Unlocks: n(s.module2Unlocks), module3Unlocks: n(s.module3Unlocks), cancelledPurchases: n(s.cancelledPurchases),
          totalRefunded: n(s.totalRefunded), totalPaidToCreator: n(s.totalPaidToCreator), escrowHeld: n(s.escrowHeld),
        });
        setPurchase(pu && { status: statusOf(pu.status), unlocked: pu.unlocked, remaining: n(pu.remainingEscrow), totalPaid: n(pu.totalPaid) });
        setBalance(bal);
      } catch (e: any) {
        if (!cancelled) setError(friendlyError(e));
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [connection, buyerKey?.toBase58(), tick]);

  return { course, stats, purchase, balance, loading, error, isDevnet, refresh, configMissing: missingConfig() };
}

/** buy / unlock / cancel. A tx is only reported as success after rpc() resolves (confirmed commitment). */
export function useActions(chain: ReturnType<typeof useChainData>, onDone: () => void) {
  const { connection } = useConnection();
  const wallet = useAnchorWallet();
  const [tx, setTx] = useState<Tx>({ phase: "idle", label: "" });
  const [lastRefund, setLastRefund] = useState<number | null>(null);

  const run = useCallback(async (label: string, fn: () => Promise<string>) => {
    setTx({ phase: "pending", label });
    try {
      const sig = await fn();
      setTx({ phase: "success", label, sig });
      onDone();
    } catch (e: any) {
      setTx({ phase: "error", label, message: friendlyError(e) });
    }
  }, [onDone]);

  const ctx = useMemo(() => {
    if (!wallet || !PROGRAM_ID || !CREATOR || !MINT) return null;
    const program = makeProgram(connection, wallet)!;
    const p = derivePdas(PROGRAM_ID, COURSE_ID, CREATOR, wallet.publicKey);
    return { program, ...p, buyer: wallet.publicKey, buyerAta: getAssociatedTokenAddressSync(MINT, wallet.publicKey), creatorAta: getAssociatedTokenAddressSync(MINT, CREATOR) };
  }, [connection, wallet]);

  const buy = useCallback(() => run("Buying course", async () => {
    if (!ctx || !MINT) throw new Error("Connect your wallet first.");
    if (!chain.course) throw new Error("The course is not initialised on this network yet.");
    const total = chain.course.modulePrices.reduce((a, b) => a + b, 0);
    if ((chain.balance ?? 0) < total) throw new Error("InsufficientBalance");
    return ctx.program.methods.buyCourse().accountsStrict({
      buyer: ctx.buyer, course: ctx.course, creatorStats: ctx.stats, mint: MINT, buyerAta: ctx.buyerAta,
      purchase: ctx.purchase!, escrow: ctx.escrow!, tokenProgram: TOKEN_PROGRAM_ID, systemProgram: SystemProgram.programId,
    }).rpc();
  }), [ctx, chain.course, chain.balance, run]);

  const unlock = useCallback((id: number) => run(`Unlocking module ${id}`, async () => {
    if (!ctx || !MINT || !CREATOR) throw new Error("Connect your wallet first.");
    if (chain.purchase?.unlocked[id - 1]) throw new Error("ModuleAlreadyUnlocked");
    return ctx.program.methods.unlockModule(id - 1).accountsStrict({
      buyer: ctx.buyer, course: ctx.course, creatorStats: ctx.stats, purchase: ctx.purchase!, escrow: ctx.escrow!,
      creatorAta: ctx.creatorAta, tokenProgram: TOKEN_PROGRAM_ID,
    })
      // The creator's token account must exist to receive funds; create it (buyer pays rent) if missing.
      .preInstructions([createAssociatedTokenAccountIdempotentInstruction(ctx.buyer, ctx.creatorAta, CREATOR, MINT)])
      .rpc();
  }), [ctx, chain.purchase, run]);

  const cancel = useCallback(() => run("Cancelling purchase", async () => {
    if (!ctx) throw new Error("Connect your wallet first.");
    setLastRefund(chain.purchase?.remaining ?? null);
    return ctx.program.methods.cancelPurchase().accountsStrict({
      buyer: ctx.buyer, course: ctx.course, creatorStats: ctx.stats, purchase: ctx.purchase!, escrow: ctx.escrow!,
      buyerAta: ctx.buyerAta, tokenProgram: TOKEN_PROGRAM_ID,
    }).rpc();
  }), [ctx, chain.purchase, run]);

  return { tx, dismiss: () => setTx({ phase: "idle", label: "" }), buy, unlock, cancel, lastRefund };
}

export interface HistoryItem { sig: string; kind: "PurchaseCreated" | "ModuleUnlocked" | "PurchaseCancelled"; amount: number; moduleId?: number; time: number | null; }

/** Decodes real Anchor events from the buyer's Purchase PDA transaction logs. Nothing is fabricated. */
export function useHistory(refreshKey: unknown) {
  const { connection } = useConnection();
  const wallet = useAnchorWallet();
  const [items, setItems] = useState<HistoryItem[]>([]);
  const [loading, setLoading] = useState(false);
  const buyerKey = wallet?.publicKey;

  useEffect(() => {
    if (!buyerKey || !PROGRAM_ID || !CREATOR) { setItems([]); return; }
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        const program = makeProgram(connection, wallet)!;
        const { purchase } = derivePdas(PROGRAM_ID, COURSE_ID, CREATOR, buyerKey);
        const sigs = await connection.getSignaturesForAddress(purchase!, { limit: 20 }, "confirmed");
        const txs = await connection.getParsedTransactions(sigs.filter((s) => !s.err).map((s) => s.signature), { commitment: "confirmed", maxSupportedTransactionVersion: 0 });
        const out: HistoryItem[] = [];
        txs.forEach((t, i) => {
          for (const ev of program.coder.events ? parseEvents(program, t?.meta?.logMessages ?? []) : []) {
            const d: any = ev.data;
            out.push({
              sig: t!.transaction.signatures[0], kind: ev.name as HistoryItem["kind"],
              amount: n(d.amount ?? d.transferredAmount ?? d.refundedAmount), moduleId: d.moduleId !== undefined ? d.moduleId + 1 : undefined,
              time: t!.blockTime ?? sigs[i]?.blockTime ?? null,
            });
          }
        });
        if (!cancelled) setItems(out);
      } catch { if (!cancelled) setItems([]); }
      finally { if (!cancelled) setLoading(false); }
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [connection, buyerKey?.toBase58(), refreshKey]);

  return { items, loading };
}

function parseEvents(program: any, logs: string[]) {
  const out: { name: string; data: any }[] = [];
  const prefix = "Program data: ";
  for (const l of logs) {
    if (!l.startsWith(prefix)) continue;
    try {
      const ev = program.coder.events.decode(l.slice(prefix.length));
      if (ev) out.push(ev);
    } catch { /* not one of our events */ }
  }
  return out;
}
