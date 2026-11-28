import { AnchorProvider, Program, BN } from "@coral-xyz/anchor";
import type { AnchorWallet } from "@solana/wallet-adapter-react";
import { Connection, Keypair, PublicKey, Transaction, VersionedTransaction } from "@solana/web3.js";
import idl from "../idl/fairpass.json";
import { PROGRAM_ID } from "../config/env";

// Read-only wallet so we can fetch accounts before the user connects.
const readOnlyWallet: AnchorWallet = {
  publicKey: Keypair.generate().publicKey,
  signTransaction: async <T extends Transaction | VersionedTransaction>(t: T) => t,
  signAllTransactions: async <T extends Transaction | VersionedTransaction>(t: T[]) => t,
};

export function makeProgram(connection: Connection, wallet?: AnchorWallet): Program | null {
  if (!PROGRAM_ID) return null;
  const provider = new AnchorProvider(connection, wallet ?? readOnlyWallet, { commitment: "confirmed", preflightCommitment: "confirmed" });
  // The program address comes from NEXT_PUBLIC_PROGRAM_ID, not from the IDL file.
  return new Program({ ...(idl as any), address: PROGRAM_ID.toBase58() }, provider);
}

// Seeds must match programs/fairpass/src/lib.rs
export function derivePdas(programId: PublicKey, courseId: number, creator: PublicKey, buyer?: PublicKey) {
  const f = (seeds: (Buffer | Uint8Array)[]) => PublicKey.findProgramAddressSync(seeds, programId)[0];
  const course = f([Buffer.from("course"), new BN(courseId).toArrayLike(Buffer, "le", 8)]);
  const stats = f([Buffer.from("creator_stats"), creator.toBuffer()]);
  const purchase = buyer ? f([Buffer.from("purchase"), course.toBuffer(), buyer.toBuffer()]) : null;
  const escrow = purchase ? f([Buffer.from("escrow"), purchase.toBuffer()]) : null;
  return { course, stats, purchase, escrow };
}

export type Status = "active" | "cancelled" | "completed";
export const statusOf = (s: any): Status => (s.cancelled ? "cancelled" : s.completed ? "completed" : "active");

export function friendlyError(e: any): string {
  const msg = String(e?.message ?? e);
  if (/User rejected|rejected the request/i.test(msg)) return "You rejected the request in your wallet.";
  const known: Record<string, string> = {
    InsufficientBalance: "Your wallet does not hold enough test USDC.",
    ModuleAlreadyUnlocked: "That module is already unlocked.",
    ModuleOutOfOrder: "Unlock the previous module first.",
    PurchaseNotActive: "This purchase is no longer active.",
    WrongMint: "Wrong token mint for this course.",
    "already in use": "You already purchased this course with this wallet.",
    "insufficient lamports": "Not enough Devnet SOL for fees/rent. Request an airdrop.",
  };
  for (const k of Object.keys(known)) if (msg.includes(k)) return known[k];
  return msg.length > 220 ? msg.slice(0, 220) + "…" : msg;
}
