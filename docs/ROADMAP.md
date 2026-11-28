# Planned features (NOT implemented)

These come from `FairPass.pptx` and are **not** part of the working product. Nothing in the UI claims them.

| Feature | What it needs |
|---|---|
| Email login + embedded wallets | A provider (e.g. Privy, Web3Auth, Phantom Embedded) with API keys and a wallet-adapter bridge. |
| Access cNFT, certificate upgrade | Metaplex Bubblegum + a merkle tree, a DAS-capable RPC, and a mint/update authority service. |
| AES-encrypted modules + key server | Encrypted storage, a server that checks the Purchase PDA (`unlocked[i]`) before releasing a per-module key, and key management. A frontend-only lock would be fake. |
| ZNC token economics (45 ZNC, 15 per module) | A new mint and either a new `module_prices` configuration or a program change. This **changes escrow amounts**, so it needs a migration plan: deploy a new program or add a `Course` version field; existing PDAs are not reusable if account layouts change. |
| Creator profile names | Off-chain signed profiles or a new on-chain Profile account. Today creators are shown by wallet address. |
| Indexer | Needed beyond ~thousands of creators or for full history; today the app uses `getProgramAccounts` and per-creator signatures. |
