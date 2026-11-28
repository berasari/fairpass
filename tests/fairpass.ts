import * as anchor from "@coral-xyz/anchor";
import { Program, BN } from "@coral-xyz/anchor";
import { Keypair, PublicKey, SystemProgram, LAMPORTS_PER_SOL } from "@solana/web3.js";
import { createMint, createAssociatedTokenAccount, mintTo, getAccount, TOKEN_PROGRAM_ID } from "@solana/spl-token";
import { assert } from "chai";
import { Fairpass } from "../target/types/fairpass";

const USDC = 1_000_000;
const COURSE_ID = new BN(1);

describe("fairpass", () => {
  const provider = anchor.AnchorProvider.env();
  anchor.setProvider(provider);
  const program = anchor.workspace.fairpass as Program<Fairpass>;
  const conn = provider.connection;
  const payer = (provider.wallet as anchor.Wallet).payer;

  const creator = Keypair.generate();
  const buyer = Keypair.generate();
  const poorBuyer = Keypair.generate();
  const attacker = Keypair.generate();
  const cancelBuyer = Keypair.generate();
  let mint: PublicKey, fakeMint: PublicKey;
  let creatorAta: PublicKey, buyerAta: PublicKey, poorAta: PublicKey, cancelAta: PublicKey, fakeAta: PublicKey;

  const pda = (seeds: Buffer[]) => PublicKey.findProgramAddressSync(seeds, program.programId)[0];
  const course = pda([Buffer.from("course"), COURSE_ID.toArrayLike(Buffer, "le", 8)]);
  const stats = pda([Buffer.from("creator_stats"), creator.publicKey.toBuffer()]);
  const purchaseOf = (b: PublicKey) => pda([Buffer.from("purchase"), course.toBuffer(), b.toBuffer()]);
  const escrowOf = (p: PublicKey) => pda([Buffer.from("escrow"), p.toBuffer()]);
  const bal = async (a: PublicKey) => Number((await getAccount(conn, a)).amount);

  async function expectFail(p: Promise<any>, hint: string) {
    try { await p; } catch (e: any) {
      assert.include(String(e), hint, `expected '${hint}' but got: ${e}`);
      return;
    }
    assert.fail(`expected failure containing '${hint}'`);
  }

  const buy = (b: Keypair, ata: PublicKey, m: PublicKey = mint) =>
    program.methods.buyCourse().accounts({
      buyer: b.publicKey, course, creatorStats: stats, mint: m, buyerAta: ata,
      purchase: purchaseOf(b.publicKey), escrow: escrowOf(purchaseOf(b.publicKey)),
      tokenProgram: TOKEN_PROGRAM_ID, systemProgram: SystemProgram.programId,
    } as any).signers([b]).rpc();

  const unlock = (b: Keypair, id: number, signer: Keypair = b, purchaseOwner: PublicKey = b.publicKey) =>
    program.methods.unlockModule(id).accounts({
      buyer: signer.publicKey, course, creatorStats: stats,
      purchase: purchaseOf(purchaseOwner), escrow: escrowOf(purchaseOf(purchaseOwner)),
      creatorAta, tokenProgram: TOKEN_PROGRAM_ID,
    } as any).signers([signer]).rpc();

  const cancel = (b: Keypair, ata: PublicKey) =>
    program.methods.cancelPurchase().accounts({
      buyer: b.publicKey, course, creatorStats: stats,
      purchase: purchaseOf(b.publicKey), escrow: escrowOf(purchaseOf(b.publicKey)),
      buyerAta: ata, tokenProgram: TOKEN_PROGRAM_ID,
    } as any).signers([b]).rpc();

    before(async () => {
    for (const k of [creator, buyer, poorBuyer, attacker, cancelBuyer]) {
      const tx = new anchor.web3.Transaction().add(
        SystemProgram.transfer({
          fromPubkey: payer.publicKey,
          toPubkey: k.publicKey,
          lamports: 0.05 * LAMPORTS_PER_SOL,
        })
      );

      await provider.sendAndConfirm(tx);
    }
    mint = await createMint(conn, payer, payer.publicKey, null, 6);
    fakeMint = await createMint(conn, payer, payer.publicKey, null, 6);
    creatorAta = await createAssociatedTokenAccount(conn, payer, mint, creator.publicKey);
    buyerAta = await createAssociatedTokenAccount(conn, payer, mint, buyer.publicKey);
    poorAta = await createAssociatedTokenAccount(conn, payer, mint, poorBuyer.publicKey);
    cancelAta = await createAssociatedTokenAccount(conn, payer, mint, cancelBuyer.publicKey);
    fakeAta = await createAssociatedTokenAccount(conn, payer, fakeMint, buyer.publicKey);
    await mintTo(conn, payer, mint, buyerAta, payer, 50 * USDC);
    await mintTo(conn, payer, mint, poorAta, payer, 5 * USDC);
    await mintTo(conn, payer, mint, cancelAta, payer, 50 * USDC);
    await mintTo(conn, payer, fakeMint, fakeAta, payer, 50 * USDC);
  });

  it("initializes the course", async () => {
    await program.methods.initializeCourse(COURSE_ID).accounts({
      creator: creator.publicKey, mint, course, creatorStats: stats, systemProgram: SystemProgram.programId,
    } as any).signers([creator]).rpc();
    const c = await program.account.course.fetch(course);
    assert.equal(c.creator.toBase58(), creator.publicKey.toBase58());
    assert.deepEqual(c.modulePrices.map((p: BN) => p.toNumber()), [3 * USDC, 4 * USDC, 5 * USDC]);
  });

  it("rejects wrong mint", async () => {
    await expectFail(buy(buyer, fakeAta, fakeMint), "WrongMint");
  });

  it("rejects insufficient balance", async () => {
    await expectFail(buy(poorBuyer, poorAta), "InsufficientBalance");
  });

  it("buys the course into escrow", async () => {
    await buy(buyer, buyerAta);
    const p = await program.account.purchase.fetch(purchaseOf(buyer.publicKey));
    assert.equal(p.remainingEscrow.toNumber(), 12 * USDC);
    assert.equal(await bal(escrowOf(purchaseOf(buyer.publicKey))), 12 * USDC);
    assert.equal(await bal(buyerAta), 38 * USDC);
    const s = await program.account.creatorStats.fetch(stats);
    assert.equal(s.totalPurchases.toNumber(), 1);
    assert.equal(s.escrowHeld.toNumber(), 12 * USDC);
  });

  it("rejects a second purchase by the same buyer", async () => {
    await expectFail(buy(buyer, buyerAta), "already in use");
  });

  it("unlocks module 1 and pays the creator 3 USDC", async () => {
    await unlock(buyer, 0);
    assert.equal(await bal(creatorAta), 3 * USDC);
    const p = await program.account.purchase.fetch(purchaseOf(buyer.publicKey));
    assert.equal(p.remainingEscrow.toNumber(), 9 * USDC);
    assert.isTrue(p.unlocked[0]);
  });

  it("rejects duplicate unlock, invalid id, and out-of-order unlock", async () => {
    await expectFail(unlock(buyer, 0), "ModuleAlreadyUnlocked");
    await expectFail(unlock(buyer, 3), "InvalidModule");
    await expectFail(unlock(buyer, 2), "ModuleOutOfOrder");
  });

  it("rejects an unauthorized signer", async () => {
    await expectFail(unlock(buyer, 1, attacker, buyer.publicKey), "Error");
  });

  it("unlocks module 2 and updates stats", async () => {
    await unlock(buyer, 1);
    assert.equal(await bal(creatorAta), 7 * USDC);
    const s = await program.account.creatorStats.fetch(stats);
    assert.equal(s.module1Unlocks.toNumber(), 1);
    assert.equal(s.module2Unlocks.toNumber(), 1);
    assert.equal(s.totalPaidToCreator.toNumber(), 7 * USDC);
    assert.equal(s.escrowHeld.toNumber(), 5 * USDC);
  });

  it("cancels after unlocks and refunds only the remaining 5 USDC", async () => {
    const before = await bal(buyerAta);
    await cancel(buyer, buyerAta);
    assert.equal((await bal(buyerAta)) - before, 5 * USDC);
    const p = await program.account.purchase.fetch(purchaseOf(buyer.publicKey));
    assert.deepEqual(p.status, { cancelled: {} });
    const s = await program.account.creatorStats.fetch(stats);
    assert.equal(s.cancelledPurchases.toNumber(), 1);
    assert.equal(s.totalRefunded.toNumber(), 5 * USDC);
    assert.equal(s.escrowHeld.toNumber(), 0);
  });

  it("rejects unlock after cancellation and repeated cancellation", async () => {
    await expectFail(unlock(buyer, 2), "PurchaseNotActive");
    await expectFail(cancel(buyer, buyerAta), "PurchaseNotActive");
  });

  it("refunds the full 12 USDC when nothing was unlocked", async () => {
    await buy(cancelBuyer, cancelAta);
    const before = await bal(cancelAta);
    await cancel(cancelBuyer, cancelAta);
    assert.equal((await bal(cancelAta)) - before, 12 * USDC);
  });
});
