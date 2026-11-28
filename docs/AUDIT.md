# FairPass audit (Phase 1 and 2)

## Environment limits of this audit
The authoring sandbox had **no Rust, Solana CLI, Anchor, `cargo-build-sbf` and no network access** (only Node 22.23.5 / npm 10.9.9). Consequently `anchor build`, `anchor test`, `npm install`, `npm run typecheck`, `npm run build`, browser tests and any deployment were **not executed**. Only the pure-TypeScript unit tests were run.

## Findings
| # | Finding | Status |
|---|---|---|
| 1 | `initialize_course` used `init` for CreatorStats, so a creator's **second course failed** (account already in use). | Fixed: `init_if_needed` + first-time-only field setup. Cargo feature `init-if-needed` enabled. **Uncompiled.** |
| 2 | Course ids are global (`["course", id]`). A second creator cannot reuse an id. | By design; covered by a test. Front-running an id is possible (known limitation). |
| 3 | No `Cargo.lock` or npm lockfiles exist in the upload. | Not generated (no network). Generate with the validated toolchain and commit them. |
| 4 | `app/src/idl/fairpass.json` is a handwritten fallback from `scripts/gen-idl.mjs`. | Account/instruction shapes are unchanged by the fix, but you must run `anchor build && npm run sync-idl`. |
| 5 | Program ID is the placeholder `Fg6Pa…LnS`; never deployed. | Run `anchor keys sync` and deploy (needs your keypair). |
| 6 | "Demo mode" showed fabricated sample stats. | Removed (violates the on-chain data-integrity rule). |
| 7 | Presentation (ZNC, 45 ZNC, 15 ZNC/module) differs from the contract (USDC-style 6-decimals mint, 3/4/5 = 12). | Contract left unchanged. See `docs/ROADMAP.md`. |
| 8 | Presentation says the demo simulated everything in the browser. | The code base is a real on-chain implementation; the slides' email login, cNFT, AES and key server are **not implemented**. |
| 9 | `unique_buyers` always equals `total_purchases`. | Kept for IDL compatibility; not used in reputation. |

## Payment-code review (read-through only, not tested)
Buyer-only unlock (`has_one = buyer` plus buyer-derived PDA seeds), sequential unlock, duplicate-unlock guard, mint check on buy/unlock/cancel, escrow authority = Purchase PDA, escrow seed derivation, creator ATA owner and mint check, refund = `remaining_escrow`, cancel only when `Active`, checked arithmetic. No defect found beyond #1. A third-party audit is still required.
