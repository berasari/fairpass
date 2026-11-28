import * as anchor from "@coral-xyz/anchor";
import { Program, BN } from "@coral-xyz/anchor";
import { Keypair, PublicKey, SystemProgram, LAMPORTS_PER_SOL } from "@solana/web3.js";
import { createMint, createAssociatedTokenAccount, mintTo, getAccount, TOKEN_PROGRAM_ID } from "@solana/spl-token";
import { assert } from "chai";
import { Fairpass } from "../target/types/fairpass";

const USDC = 1_000_000;
const COURSE_A1 = Date.now() * 10 + 101;
const COURSE_A2 = Date.now() * 10 + 102;
const COURSE_B1 = Date.now() * 10 + 201;
// Covers: several courses per creator, several independent creators, per-creator stats isolation,
// full completion (module 3), cancellation after module 1, and refusal to cancel a completed purchase.
describe("fairpass: multiple creators and courses", () => {
  const provider = anchor.AnchorProvider.env();
  anchor.setProvider(provider);
  const program = anchor.workspace.fairpass as Program<Fairpass>;
  const conn = provider.connection;
  const payer = (provider.wallet as anchor.Wallet).payer;

  const creatorA = Keypair.generate();
  const creatorB = Keypair.generate();
  const buyer1 = Keypair.generate();
  const buyer2 = Keypair.generate();
  const buyer3 = Keypair.generate();
  let mint: PublicKey;
  const ata: Record<string, PublicKey> = {};

  const pda = (seeds: Buffer[]) => PublicKey.findProgramAddressSync(seeds, program.programId)[0];
  const courseOf = (id: number) => pda([Buffer.from("course"), new BN(id).toArrayLike(Buffer, "le", 8)]);
  const statsOf = (c: PublicKey) => pda([Buffer.from("creator_stats"), c.toBuffer()]);
  const purchaseOf = (course: PublicKey, b: PublicKey) => pda([Buffer.from("purchase"), course.toBuffer(), b.toBuffer()]);
  const escrowOf = (p: PublicKey) => pda([Buffer.from("escrow"), p.toBuffer()]);
  const bal = async (a: PublicKey) => Number((await getAccount(conn, a)).amount);

  const initCourse = (creator: Keypair, id: number) =>
    program.methods.initializeCourse(new BN(id)).accounts({
      creator: creator.publicKey, mint, course: courseOf(id), creatorStats: statsOf(creator.publicKey),
      systemProgram: SystemProgram.programId,
    } as any).signers([creator]).rpc();

  const buy = (b: Keypair, creator: Keypair, courseId: number) => {
    const course = courseOf(courseId); const purchase = purchaseOf(course, b.publicKey);
    return program.methods.buyCourse().accounts({
      buyer: b.publicKey, course, creatorStats: statsOf(creator.publicKey), mint, buyerAta: ata[b.publicKey.toBase58()],
      purchase, escrow: escrowOf(purchase), tokenProgram: TOKEN_PROGRAM_ID, systemProgram: SystemProgram.programId,
    } as any).signers([b]).rpc();
  };

  const unlock = (b: Keypair, creator: Keypair, courseId: number, moduleId: number) => {
    const course = courseOf(courseId); const purchase = purchaseOf(course, b.publicKey);
    return program.methods.unlockModule(moduleId).accounts({
      buyer: b.publicKey, course, creatorStats: statsOf(creator.publicKey), purchase, escrow: escrowOf(purchase),
      creatorAta: ata[creator.publicKey.toBase58()], tokenProgram: TOKEN_PROGRAM_ID,
    } as any).signers([b]).rpc();
  };

  const cancel = (b: Keypair, creator: Keypair, courseId: number) => {
    const course = courseOf(courseId); const purchase = purchaseOf(course, b.publicKey);
    return program.methods.cancelPurchase().accounts({
      buyer: b.publicKey, course, creatorStats: statsOf(creator.publicKey), purchase, escrow: escrowOf(purchase),
      buyerAta: ata[b.publicKey.toBase58()], tokenProgram: TOKEN_PROGRAM_ID,
    } as any).signers([b]).rpc();
  };

  async function expectFail(p: Promise<any>, hint: string) {
    try { await p; } catch (e: any) { assert.include(String(e), hint, `expected '${hint}' but got: ${e}`); return; }
    assert.fail(`expected failure containing '${hint}'`);
  }

  before(async () => {
    for (const k of [creatorA, creatorB, buyer1, buyer2, buyer3]) {
      const tx = new anchor.web3.Transaction().add(
        SystemProgram.transfer({
          fromPubkey: payer.publicKey,
          toPubkey: k.publicKey,
          lamports: 0.1 * LAMPORTS_PER_SOL,
        })
      );

      await provider.sendAndConfirm(tx);
    }
    mint = await createMint(conn, payer, payer.publicKey, null, 6);
    for (const k of [creatorA, creatorB, buyer1, buyer2, buyer3]) {
      ata[k.publicKey.toBase58()] = await createAssociatedTokenAccount(conn, payer, mint, k.publicKey);
    }
    for (const b of [buyer1, buyer2, buyer3]) await mintTo(conn, payer, mint, ata[b.publicKey.toBase58()], payer, 100 * USDC);
  });

  it("lets one creator initialise several courses sharing one CreatorStats account", async () => {
    await initCourse(creatorA, 101);
    await initCourse(creatorA, 102); // would fail with a plain `init` on CreatorStats
    const s = await program.account.creatorStats.fetch(statsOf(creatorA.publicKey));
    assert.equal(s.creator.toBase58(), creatorA.publicKey.toBase58());
    assert.equal((await program.account.course.fetch(courseOf(101))).creator.toBase58(), creatorA.publicKey.toBase58());
    assert.equal((await program.account.course.fetch(courseOf(102))).creator.toBase58(), creatorA.publicKey.toBase58());
  });

  it("rejects re-using an existing course id, even by another creator", async () => {
    await expectFail(initCourse(creatorB, 101), "already in use");
  });

  it("lets a second creator initialise independently", async () => {
    await initCourse(creatorB, 201);
    const s = await program.account.creatorStats.fetch(statsOf(creatorB.publicKey));
    assert.equal(s.creator.toBase58(), creatorB.publicKey.toBase58());
    assert.equal(s.totalPurchases.toNumber(), 0);
  });

  it("aggregates stats across a creator's courses and isolates other creators", async () => {
    await buy(buyer1, creatorA, 101);
    await buy(buyer1, creatorA, 102); // same buyer, different course => allowed
    await buy(buyer2, creatorB, 201);
    const a = await program.account.creatorStats.fetch(statsOf(creatorA.publicKey));
    const b = await program.account.creatorStats.fetch(statsOf(creatorB.publicKey));
    assert.equal(a.totalPurchases.toNumber(), 2);
    assert.equal(a.escrowHeld.toNumber(), 24 * USDC);
    assert.equal(b.totalPurchases.toNumber(), 1);
    assert.equal(b.escrowHeld.toNumber(), 12 * USDC);
  });

  it("completes a purchase through module 3 and then refuses to cancel it", async () => {
    const before = await bal(ata[creatorA.publicKey.toBase58()]);
    await unlock(buyer1, creatorA, 101, 0);
    await unlock(buyer1, creatorA, 101, 1);
    await unlock(buyer1, creatorA, 101, 2);
    assert.equal((await bal(ata[creatorA.publicKey.toBase58()])) - before, 12 * USDC);
    const p = await program.account.purchase.fetch(purchaseOf(courseOf(101), buyer1.publicKey));
    assert.deepEqual(p.status, { completed: {} });
    assert.equal(p.remainingEscrow.toNumber(), 0);
    await expectFail(cancel(buyer1, creatorA, 101), "PurchaseNotActive");
    await expectFail(unlock(buyer1, creatorA, 101, 2), "PurchaseNotActive");
    const a = await program.account.creatorStats.fetch(statsOf(creatorA.publicKey));
    assert.equal(a.module1Unlocks.toNumber(), 1);
    assert.equal(a.module2Unlocks.toNumber(), 1);
    assert.equal(a.module3Unlocks.toNumber(), 1);
    assert.equal(a.cancelledPurchases.toNumber(), 0);
  });

  it("cancels after module 1 only and refunds 9 USDC to creator B's buyer", async () => {
    await unlock(buyer2, creatorB, 201, 0);
    const before = await bal(ata[buyer2.publicKey.toBase58()]);
    await cancel(buyer2, creatorB, 201);
    assert.equal((await bal(ata[buyer2.publicKey.toBase58()])) - before, 9 * USDC);
    const b = await program.account.creatorStats.fetch(statsOf(creatorB.publicKey));
    assert.equal(b.module1Unlocks.toNumber(), 1);
    assert.equal(b.module2Unlocks.toNumber(), 0);
    assert.equal(b.cancelledPurchases.toNumber(), 1);
    assert.equal(b.totalRefunded.toNumber(), 9 * USDC);
    assert.equal(b.totalPaidToCreator.toNumber(), 3 * USDC);
    assert.equal(b.escrowHeld.toNumber(), 0);
    // Creator A's counters are untouched by creator B's activity.
    const a = await program.account.creatorStats.fetch(statsOf(creatorA.publicKey));
    assert.equal(a.cancelledPurchases.toNumber(), 0);
  });

  it("rejects unlocking another buyer's purchase", async () => {
    await buy(buyer3, creatorB, 201);
    const course = courseOf(201);
    await expectFail(
      program.methods.unlockModule(0).accounts({
        buyer: buyer1.publicKey, course, creatorStats: statsOf(creatorB.publicKey),
        purchase: purchaseOf(course, buyer3.publicKey), escrow: escrowOf(purchaseOf(course, buyer3.publicKey)),
        creatorAta: ata[creatorB.publicKey.toBase58()], tokenProgram: TOKEN_PROGRAM_ID,
      } as any).signers([buyer1]).rpc(),
      "Error",
    );
  });
});
