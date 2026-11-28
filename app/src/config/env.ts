import { PublicKey } from "@solana/web3.js";

export const ENV = {
  rpc: process.env.NEXT_PUBLIC_SOLANA_RPC_URL || "https://api.devnet.solana.com",
  programId: process.env.NEXT_PUBLIC_PROGRAM_ID || "",
  mint: process.env.NEXT_PUBLIC_USDC_MINT || "",
  creator: process.env.NEXT_PUBLIC_CREATOR_WALLET || "",
};

export function safePk(s: string): PublicKey | null {
  try { return s ? new PublicKey(s) : null; } catch { return null; }
}

export const PROGRAM_ID = safePk(ENV.programId);
export const MINT = safePk(ENV.mint);
export const CREATOR = safePk(ENV.creator);

export function missingConfig(): string[] {
  const m: string[] = [];
  if (!PROGRAM_ID) m.push("NEXT_PUBLIC_PROGRAM_ID");
  if (!MINT) m.push("NEXT_PUBLIC_USDC_MINT");
  if (!CREATOR) m.push("NEXT_PUBLIC_CREATOR_WALLET");
  return m;
}

export const DEVNET_GENESIS = "EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG";
export const explorerTx = (sig: string) => `https://explorer.solana.com/tx/${sig}?cluster=devnet`;
export const explorerAddr = (a: string) => `https://explorer.solana.com/address/${a}?cluster=devnet`;
