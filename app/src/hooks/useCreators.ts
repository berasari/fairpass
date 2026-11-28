"use client";
import { useCallback, useEffect, useState } from "react";
import { useConnection } from "@solana/wallet-adapter-react";
import { PublicKey } from "@solana/web3.js";
import { PROGRAM_ID } from "../config/env";
import { friendlyError, makeProgram } from "../lib/program";
import { parseProgramEvents, type FairPassEventName } from "../lib/events";
import type { CreatorCounters } from "../lib/reputation";

export interface CreatorRecord { creator: string; statsAddress: string; counters: CreatorCounters }
export interface CourseRecord { address: string; courseId: string; mint: string; modulePrices: bigint[] }
export interface ActivityItem {
  sig: string; kind: FairPassEventName; amount: bigint; moduleId?: number; buyer: string; purchase: string; time: number | null;
}

const big = (v: any): bigint => BigInt(v.toString());

export function toCounters(s: any): CreatorCounters {
  return {
    totalPurchases: big(s.totalPurchases), module1Unlocks: big(s.module1Unlocks), module2Unlocks: big(s.module2Unlocks),
    module3Unlocks: big(s.module3Unlocks), cancelledPurchases: big(s.cancelledPurchases), totalRefunded: big(s.totalRefunded),
    totalPaidToCreator: big(s.totalPaidToCreator), escrowHeld: big(s.escrowHeld),
  };
}

/** Public: discovers every CreatorStats account owned by the program. No wallet required. */
export function useCreators() {
  const { connection } = useConnection();
  const [creators, setCreators] = useState<CreatorRecord[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const reload = useCallback(() => { setCreators(null); setTick((t) => t + 1); }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setError(null);
      if (!PROGRAM_ID) { setCreators([]); return; }
      try {
        const program = makeProgram(connection)!;
        // One getProgramAccounts call, filtered by the CreatorStats discriminator inside Anchor.
        const all = await (program.account as any).creatorStats.all();
        if (cancelled) return;
        setCreators(all.map((a: any) => ({ creator: a.account.creator.toBase58(), statsAddress: a.publicKey.toBase58(), counters: toCounters(a.account) })));
      } catch (e: any) {
        if (!cancelled) { setError(friendlyError(e)); setCreators([]); }
      }
    })();
    return () => { cancelled = true; };
  }, [connection, tick]);

  return { creators, loading: creators === null, error, reload, configured: !!PROGRAM_ID };
}

/** Public: one creator's CreatorStats, courses and recent verified activity. */
export function useCreatorProfile(wallet: string) {
  const { connection } = useConnection();
  const [state, setState] = useState<{ loading: boolean; invalid: boolean; record: CreatorRecord | null; courses: CourseRecord[]; activity: ActivityItem[]; error: string | null; activityError: string | null }>(
    { loading: true, invalid: false, record: null, courses: [], activity: [], error: null, activityError: null });
  const [tick, setTick] = useState(0);
  const reload = useCallback(() => setTick((t) => t + 1), []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      let creatorPk: PublicKey;
      try { creatorPk = new PublicKey(wallet); } catch { setState((s) => ({ ...s, loading: false, invalid: true })); return; }
      if (!PROGRAM_ID) { setState((s) => ({ ...s, loading: false })); return; }
      setState((s) => ({ ...s, loading: true, invalid: false, error: null }));
      try {
        const program = makeProgram(connection)!;
        const acc = program.account as any;
        const statsPk = PublicKey.findProgramAddressSync([Buffer.from("creator_stats"), creatorPk.toBuffer()], PROGRAM_ID)[0];
        const s = await acc.creatorStats.fetchNullable(statsPk);
        if (cancelled) return;
        if (!s) { setState({ loading: false, invalid: false, record: null, courses: [], activity: [], error: null, activityError: null }); return; }
        const record: CreatorRecord = { creator: creatorPk.toBase58(), statsAddress: statsPk.toBase58(), counters: toCounters(s) };
        // Course layout: 8-byte discriminator, then `creator` pubkey at offset 8.
        let courses: CourseRecord[] = [];
        try {
          const cs = await acc.course.all([{ memcmp: { offset: 8, bytes: creatorPk.toBase58() } }]);
          courses = cs.map((c: any) => ({ address: c.publicKey.toBase58(), courseId: c.account.courseId.toString(), mint: c.account.mint.toBase58(), modulePrices: c.account.modulePrices.map(big) }));
        } catch { /* courses are supplementary; stats above are the source of truth */ }
        setState({ loading: false, invalid: false, record, courses, activity: [], error: null, activityError: null });

        // Activity: every FairPass instruction touches CreatorStats, so its signatures cover all purchases, unlocks and refunds.
        try {
          const sigs = (await connection.getSignaturesForAddress(statsPk, { limit: 40 }, "confirmed")).filter((x) => !x.err);
          const txs = await connection.getParsedTransactions(sigs.map((x) => x.signature), { commitment: "confirmed", maxSupportedTransactionVersion: 0 });
          const seen = new Set<string>(); const items: ActivityItem[] = [];
          txs.forEach((t, i) => {
            if (!t) return;
            for (const ev of parseProgramEvents(program, t.meta?.logMessages ?? [])) {
              const d = ev.data;
              if (d.creator.toBase58() !== creatorPk.toBase58()) continue;
              const key = `${sigs[i].signature}:${ev.name}:${d.purchase.toBase58()}:${d.moduleId ?? ""}`;
              if (seen.has(key)) continue; // never double count
              seen.add(key);
              items.push({ sig: sigs[i].signature, kind: ev.name, amount: big(d.amount ?? d.transferredAmount ?? d.refundedAmount), moduleId: d.moduleId !== undefined ? Number(d.moduleId) + 1 : undefined, buyer: d.buyer.toBase58(), purchase: d.purchase.toBase58(), time: t.blockTime ?? sigs[i].blockTime ?? null });
            }
          });
          if (!cancelled) setState((st) => ({ ...st, activity: items }));
        } catch (e: any) {
          if (!cancelled) setState((st) => ({ ...st, activityError: "Recent transactions could not be loaded from the RPC endpoint. The counters above are unaffected." }));
        }
      } catch (e: any) {
        if (!cancelled) setState((st) => ({ ...st, loading: false, error: friendlyError(e) }));
      }
    })();
    return () => { cancelled = true; };
  }, [connection, wallet, tick]);

  return { ...state, reload };
}
