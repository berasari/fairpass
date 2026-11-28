# FairPass

**FairPass is a pay-per-module course payment prototype for learners who want to pay only for the lessons they choose to unlock.**  
**It helps independent course creators receive payments incrementally instead of collecting the full course price before a learner has used the content.**  
**FairPass uses a Solana program and SPL Token escrow to record purchases, module unlocks, creator payments, and refunds on-chain.**

> **Project status:** Prototype on Solana Devnet. Test tokens only. Not audited. Not intended for real funds or Mainnet use.

## The problem

Online courses commonly require learners to pay the full price upfront, even when they are unsure whether the course will meet their expectations.

This creates two problems:

- Learners take the financial risk before experiencing the course.
- Creators have limited ways to demonstrate how learners interact with their courses through verifiable payment activity.

FairPass explores a different payment model: learners deposit the course price into an on-chain escrow and release the relevant module payment as they unlock modules. If they cancel, the remaining escrow balance is returned according to the program rules.

**Target users:** Independent course creators and learners purchasing modular online courses.

## What FairPass does

The current prototype implements an on-chain payment flow:

1. A course is initialized on-chain.
2. A buyer purchases the course using the configured SPL Token mint.
3. The course payment is held in an escrow token account controlled by a program-derived authority.
4. The buyer unlocks modules in sequence.
5. The corresponding module payment is transferred to the creator.
6. If the buyer cancels an eligible purchase, the remaining escrow balance is refunded.

The documented example uses a total course price of 12 tokens, split into module payments of 3, 4, and 5 tokens.

These are prototype pricing values, not a claim that a full creator-facing pricing dashboard exists.

## Why Solana?

Solana is not used merely as a wallet connection or a place to display transactions.

The core product logic depends on on-chain execution:

- **Program Derived Addresses (PDAs)** provide deterministic addresses for course, purchase, creator-statistics, and escrow-related accounts.
- **SPL Token** handles token transfers.
- **Program-controlled escrow** holds the buyer's payment until module unlock or cancellation.
- **Cross-Program Invocation (CPI)** allows the FairPass program to invoke the token program.
- **On-chain state and events** provide a verifiable record of purchases, unlocks, and cancellations.

This allows payment rules and relevant transaction activity to be checked independently on Solana, rather than relying exclusively on a private application database.

## Architecture

FairPass uses a Next.js frontend and an Anchor program. There is no separate application backend in the current architecture.

```text
                   Learner / Creator
                          |
                          v
                 Next.js Frontend
                    /         \
                   v           v
             Phantom Wallet   Solana RPC
              (signing)          |
                   |              |
                   v              v
                 FairPass Anchor Program
                          |
              +-----------+-----------+
              |           |           |
              v           v           v
          Course PDA  Purchase PDA  CreatorStats PDA
                          |
                          v
                  Escrow Token Account
                          |
                          v
                    SPL Token Program
```

### On-chain accounts

| Account | Purpose |
|---|---|
| `Course` PDA | Stores course configuration. |
| `Purchase` PDA | Stores a buyer's purchase state and module-unlock progress. |
| `CreatorStats` PDA | Stores aggregate creator activity statistics. |
| Escrow token account | Holds the token balance associated with a purchase. Its authority is the Purchase PDA. |

Documented PDA seeds:

| Account | Seeds |
|---|---|
| Course | `["course", course_id]` |
| CreatorStats | `["creator_stats", creator]` |
| Purchase | `["purchase", course, buyer]` |
| Escrow | `["escrow", purchase]` |

The course ID is encoded as a little-endian `u64`.

## Creator activity and reputation

FairPass includes creator activity statistics intended to make payment-related activity more transparent.

The documented metrics are:

- **Continuation Rate:** Module 2 unlocks divided by Module 1 unlocks.
- **Refund Rate:** Cancelled purchases divided by total purchases.
- **Trust Score:** Continuation Rate weighted at 70%, plus the complement of Refund Rate weighted at 30%.
- **Funds Refunded:** Refunded funds divided by refunded funds plus funds paid to the creator. This is a separate financial metric, not the same as Refund Rate.

The calculations use integer arithmetic. When there is insufficient activity to calculate a metric, the interface should show `N/A` rather than a misleading zero. Low-volume data is labelled preliminary.

Activity events include:

- `PurchaseCreated`
- `ModuleUnlocked`
- `PurchaseCancelled`

**Important:** These metrics describe recorded platform activity. They do not prove educational quality, learning outcomes, creator identity, or student satisfaction.

## Technology stack

- Solana
- Rust
- Anchor `0.31.1`
- SPL Token
- TypeScript
- Next.js `14.2.15`
- React `18.3.1`
- Tailwind CSS
- Solana Web3.js
- Anchor TypeScript client
- Phantom Wallet Adapter

## Repository structure

```text
fairpass/
├── app/
│   └── src/
│       ├── app/
│       ├── components/
│       ├── config/
│       ├── hooks/
│       ├── idl/
│       └── lib/
├── programs/
│   └── fairpass/
│       └── src/
│           └── lib.rs
├── scripts/
│   ├── gen-idl.mjs
│   └── init-course.ts
├── tests/
│   ├── fairpass.ts
│   └── multi-creator.ts
├── Anchor.toml
├── package.json
├── tsconfig.json
└── README.md
```

## Development setup

### Requirements

Install the following tools:

- Node.js and npm
- Rust and Cargo
- Solana CLI
- Anchor CLI `0.31.1`
- Solana program build tools (`cargo-build-sbf`)

Check your installation:

```bash
node --version
npm --version
rustc --version
solana --version
anchor --version
cargo-build-sbf --version
```

### Install dependencies

From the repository root:

```bash
npm install
npm --prefix app install
```

### Build the program

```bash
anchor build
```

### Run tests

```bash
anchor test
```

Run the reputation calculation tests separately:

```bash
npm run test:trust
```

### Start the frontend

```bash
npm run app:dev
```

The frontend runs locally using the Next.js development server.

### Build the frontend

```bash
npm run app:build
```

## Environment configuration

Create the frontend environment file:

```bash
cp app/.env.example app/.env.local
```

Configure the required values:

```dotenv
NEXT_PUBLIC_SOLANA_RPC_URL=https://api.devnet.solana.com
NEXT_PUBLIC_PROGRAM_ID=4UJ8avmAvAveu7er1Kh7SnrYjhLhiDJdbko561Ltuo4f
NEXT_PUBLIC_USDC_MINT=<DEVNET_TOKEN_MINT>
NEXT_PUBLIC_CREATOR_WALLET=<CREATOR_PUBLIC_KEY>
```

Use the actual token mint configured for the deployment. Do not assume that every Devnet token mint is official USDC.

Never commit `.env.local`, private keys, wallet JSON files, or seed phrases. Variables prefixed with `NEXT_PUBLIC_` are exposed to the browser and must not contain secrets.

## Solana Devnet deployment

The project is configured with the following program ID:

`4UJ8avmAvAveu7er1Kh7SnrYjhLhiDJdbko561Ltuo4f`

- Network: Solana Devnet
- Program: FairPass
- Explorer: [View FairPass on Solana Explorer](https://explorer.solana.com/address/4UJ8avmAvAveu7er1Kh7SnrYjhLhiDJdbko561Ltuo4f?cluster=devnet)

The program has been observed on Devnet. However, the existence of a deployed program does not by itself prove that its deployed binary is identical to every version of the source code in this repository. Binary-to-source verification should be completed before making that claim.

## Current scope and limitations

FairPass is a prototype. The following limitations should be understood before evaluating or using it:

- The current course content is static frontend content; the prototype does not implement cryptographic content encryption or a secure content-delivery service.
- On-chain module unlocking controls payment and purchase state. It does not, by itself, prevent someone from accessing static content outside the application.
- The prototype is configured for Devnet and test tokens only.
- The reputation metrics are activity-based indicators, not independent verification of course quality or learning outcomes.
- Public RPC endpoints may impose rate limits.
- A cancelled purchase cannot necessarily be recreated by the same buyer under the current account design.
- Escrow token accounts are not automatically closed after cancellation; their rent may remain locked.
- Course IDs are global, so initialization and course-ID selection require care.
- The program has not undergone a security audit.

## Roadmap

The following are potential future improvements, not claims about current functionality:

- Secure, wallet-gated course content delivery.
- Encrypted course materials and controlled key release.
- Improved creator and course discovery.
- More flexible course and module configuration.
- Additional security reviews and automated tests.
- Production-readiness work before any Mainnet deployment.

## Demo and project links

- **Repository:** [Add public GitHub repository URL]
- **Live demo:** [Add demo URL, if available]
- **Demo video:** [Add video URL]
- **Solana program:** [FairPass on Solana Explorer](https://explorer.solana.com/address/4UJ8avmAvAveu7er1Kh7SnrYjhLhiDJdbko561Ltuo4f?cluster=devnet)

## Team

[Add team member names and responsibilities.]

## License

No license is currently specified here. Add an explicit open-source license to the repository before describing the project as open source or granting reuse rights.