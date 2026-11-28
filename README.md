# FairPass

**Pay-per-module learning on Solana.**

FairPass is a decentralized course payment prototype that allows learners to pay for a course upfront and unlock its modules progressively. Payments are held in an on-chain escrow and released to the creator as modules are unlocked.

## How It Works

1. A creator initializes a course with a supported SPL token.
2. A learner purchases the course by depositing the full course price into escrow.
3. The learner unlocks modules sequentially.
4. The corresponding module payment is transferred to the creator.
5. If the learner cancels an active purchase, the remaining escrow balance is refunded.

## Features

- On-chain course initialization
- SPL Token-based course payments
- PDA-controlled escrow
- Sequential module unlocking
- Per-module creator payments
- Refunds for remaining escrow balances
- On-chain creator statistics
- Prototype reputation metrics

## Tech Stack

- Solana
- Rust
- Anchor Framework
- TypeScript
- Next.js
- React
- Solana Web3.js
- SPL Token
- Phantom Wallet Adapter

## Project Status

FairPass is currently a **Solana Devnet prototype**.

- Uses test tokens only.
- Has not been independently audited.
- Is not intended for real funds or Mainnet use.
- Features and metrics are subject to further testing and development.

## Getting Started

### Prerequisites

- Node.js and npm
- Rust
- Solana CLI
- Anchor CLI
- Phantom Wallet

### Installation

```bash
git clone https://github.com/berasari/fairpass.git
cd fairpass

npm install
npm --prefix app install
```

### Build the Solana Program

```bash
anchor build
```

### Run Tests

```bash
anchor test
npm run test:trust
```

### Configure the Frontend

```bash
cp app/.env.example app/.env.local
```

Configure the following variables in `app/.env.local`:

```env
NEXT_PUBLIC_SOLANA_RPC_URL=https://api.devnet.solana.com
NEXT_PUBLIC_PROGRAM_ID=4UJ8avmAvAveu7er1Kh7SnrYjhLhiDJdbko561Ltuo4f
NEXT_PUBLIC_USDC_MINT=<DEVNET_TOKEN_MINT>
```

### Run the Application

```bash
npm run app:dev
```

Open `http://localhost:3000` in your browser.

## License

See the repository for license information.
