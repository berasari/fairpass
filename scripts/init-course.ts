// Initialises the course (and creator stats) on the cluster in ANCHOR_PROVIDER_URL, signed by ANCHOR_WALLET.
// The signing wallet becomes the creator. Usage:  USDC_MINT=<mint> npx ts-node scripts/init-course.ts
import * as anchor from "@coral-xyz/anchor";
import { PublicKey, SystemProgram, Transaction } from "@solana/web3.js";
import { createAssociatedTokenAccountIdempotentInstruction, getAssociatedTokenAddressSync } from "@solana/spl-token";
import idl from "../target/idl/fairpass.json";

(async () => {
  const provider = anchor.AnchorProvider.env();
  anchor.setProvider(provider);
  const mintStr = process.env.USDC_MINT;
  if (!mintStr) throw new Error("Set USDC_MINT to your Devnet test token mint.");
  const mint = new PublicKey(mintStr);
  const program = new anchor.Program(idl as any, provider);
  const creator = provider.wallet.publicKey;
  const courseId = new anchor.BN(1);
  const course = PublicKey.findProgramAddressSync([Buffer.from("course"), courseId.toArrayLike(Buffer, "le", 8)], program.programId)[0];
  const stats = PublicKey.findProgramAddressSync([Buffer.from("creator_stats"), creator.toBuffer()], program.programId)[0];

  if (await provider.connection.getAccountInfo(course)) {
    console.log("Course already initialised:", course.toBase58());
  } else {
    const sig = await program.methods.initializeCourse(courseId)
      .accountsStrict({ creator, mint, course, creatorStats: stats, systemProgram: SystemProgram.programId }).rpc();
    console.log("initialize_course tx:", sig);
  }
  const ata = getAssociatedTokenAddressSync(mint, creator);
  await provider.sendAndConfirm(new Transaction().add(createAssociatedTokenAccountIdempotentInstruction(creator, ata, creator, mint)));
  console.log("Program ID:       ", program.programId.toBase58());
  console.log("Creator wallet:   ", creator.toBase58());
  console.log("Creator USDC ATA: ", ata.toBase58());
  console.log("CreatorStats PDA: ", stats.toBase58());
})().catch((e) => { console.error(e); process.exit(1); });
