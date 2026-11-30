# Pesapopote

Pesapopote is a Kenyan programmable savings MVP built on Stellar Testnet. It presents savings as Pots and keeps blockchain terminology below the consumer experience.

## Status

The Instawards MVP is built and running on Stellar Testnet. The Pot Engine contract was deployed on 12 September 2026. From the iOS app, a user can:

- sign in with a phone number;
- create Flexible, Target, and Locked Pots;
- Add Money and Withdraw, with every balance change confirmed on Stellar Testnet;
- track progress toward a Target;
- be stopped from withdrawing a Locked Pot before its unlock date, by the contract itself;
- save a percentage of every deposit into another Pot automatically;
- see all Activity and open Transaction Details with the network, transaction hash, and contract.

How the pieces fit together, and where each rule is enforced: [`docs/architecture.md`](docs/architecture.md) §0.

## About this repository

This is the public copy of a private repository. Ten font files were removed from its history because their licence does not allow sharing them in a repository, and commit email addresses were replaced with GitHub no-reply addresses. That changed the commit hashes; commit dates, messages and every other file are unchanged, apart from this note and the font step under Mobile app.

| Commit | Private repository | This copy |
|---|---|---|
| Initial commit, 30 September 2026 | `f5e6c37` | `9f78bec` |
| Redesign, payday rules and evidence, 30 November 2026 | `eb347f0` | `d65abb3` |
| Merge, 30 November 2026 | `9e123c6` | `7b389f3` |

## Evidence

Everything below can be checked independently on [Stellar Expert (Testnet)](https://stellar.expert/explorer/testnet).

### Deployed contracts

| Contract | ID |
|---|---|
| Pot Engine | [`CBVUQ7CDI32FRXUN3A54LN4SPZG7WPC5GGXCFS26T4J3SHU33JHDE4HU`](https://stellar.expert/explorer/testnet/contract/CBVUQ7CDI32FRXUN3A54LN4SPZG7WPC5GGXCFS26T4J3SHU33JHDE4HU) |
| KESD demo asset (Stellar Asset Contract) | [`CCEZBBZSNBGSS6JR2XQ7LSOLRSKPFDZM3FI5YOVRFUFQXEFL2BDMNJRZ`](https://stellar.expert/explorer/testnet/contract/CCEZBBZSNBGSS6JR2XQ7LSOLRSKPFDZM3FI5YOVRFUFQXEFL2BDMNJRZ) |

Accounts, configuration, and redeploy steps: [`docs/testnet-operations.md`](docs/testnet-operations.md).

### Transactions

| What it shows | Transaction | Date |
|---|---|---|
| Pot Engine initialized | [`a0b3ec69…070c`](https://stellar.expert/explorer/testnet/tx/a0b3ec69bff56ae1665543146800119dab462959fa81cad34f106713c70e070c) | 12 Sep 2026 |
| Flexible Pot created (Emergency Fund) | [`9fa37d4f…c845`](https://stellar.expert/explorer/testnet/tx/9fa37d4fae7a2f5f0843dd1d126cb6b6c01ec2cebfd682feddfcade3ffaec845) | 12 Sep 2026 |
| Target Pot created (Laptop, KES 150,000) | [`501b9130…b054`](https://stellar.expert/explorer/testnet/tx/501b913044f466bbdccf669ab322175a0b422781efe348b7ec8165c6c7bbb054) | 12 Sep 2026 |
| Locked Pot created (School Fees) | [`aaf32150…7671`](https://stellar.expert/explorer/testnet/tx/aaf3215048687bba8b9fc0a0e4a084e7530459edef79aa8ccb29de8741f77671) | 12 Sep 2026 |
| Flexible Pot funded, KES 32,000 | [`9e1b86fd…c6ca`](https://stellar.expert/explorer/testnet/tx/9e1b86fdab59b97f1ecd350783ba2c9aa13198b43004f9def68beba898bca6ca) | 12 Sep 2026 |
| Target Pot funded, KES 47,500 | [`fc2d2d86…f272`](https://stellar.expert/explorer/testnet/tx/fc2d2d868ed235136116882fd09947c350822c962db267075ef9b3a79781f272) | 12 Sep 2026 |
| Locked Pot funded, KES 47,000 | [`5bbe3f11…4f08`](https://stellar.expert/explorer/testnet/tx/5bbe3f1174488d0fb27fff31d70b3a331bc25b23ded03dd5c2a52e7c05794f08) | 12 Sep 2026 |
| 10% savings rule switched on | [`a9f1fd3c…ebf9`](https://stellar.expert/explorer/testnet/tx/a9f1fd3cfeb9562ad47855ed9be7d2bfbe90f0020933bd40d2720a1854baebf9) | 12 Sep 2026 |
| Withdrawal from a Flexible Pot | [`c9f32841…abc0`](https://stellar.expert/explorer/testnet/tx/c9f328417fbec7dedeb6db0d937d5059b6bdc3f2a0cec5f63931a206547abbc0) | 12 Sep 2026 |
| Withdrawal from a Flexible Pot | [`8a6614eb…96d2`](https://stellar.expert/explorer/testnet/tx/8a6614eb47281bec4f09863393477f71967589a7ca45b09b3518cb5103f096d2) | 21 Nov 2026 |
| Deposit with automatic 10% allocation (KES 2,000) | [`a8083106…ab7f`](https://stellar.expert/explorer/testnet/tx/a808310664131c950360ba794435760f6bb98daaaed6a874bfa1019c9078ab7f) | 21 Nov 2026 |

The 12 September rows come from the demo seed (`pnpm api:seed`), except the withdrawal, which is an earlier test user's. The 21 November rows come from the live acceptance suite. The 13 transactions in the demo videos are in [`docs/evidence/transactions.csv`](docs/evidence/transactions.csv).

### Locked Pot enforcement

An early withdrawal never becomes a transaction, because the contract refuses it. To see the refusal, run `pnpm prove:lock`. It asks the deployed Pot Engine to withdraw from the demo user's Locked Pot directly, without the app or the API, and prints the contract's answer. It only simulates; nothing is signed or submitted.

```text
Pot:       School Fees (owner GBADDEICDDLFJ2G2ZIPR7XZZ2252HO7EVBCEL5IRJGUOTLRRSM7USJQJ)
Contract:  CBVUQ7CDI32FRXUN3A54LN4SPZG7WPC5GGXCFS26T4J3SHU33JHDE4HU (Stellar Testnet)
On-chain:  balance KES 112,000, unlocks 2027-01-04T21:00:00.000Z
Attempt:   withdraw KES 112,000 by calling the contract directly (no app, no API)
Result:    REJECTED by the contract with Error(Contract, #13) = PotLocked
           Simulation only: nothing was signed or submitted.
```

Output from 22 November 2026. The unlock time is midnight on 5 January 2027 in Nairobi.

### Tests

- 23 contract tests (`pnpm contract:test`): ownership, lock before and at the unlock time, balances, rule splits and rounding, duplicate operations, and custody equal to the sum of Pot balances.
- Live acceptance tests against Testnet (`server/src/app.test.ts`), one per product-spec scenario: Flexible (§53), Target (§54), Locked (§55), Programmable Savings (§56), and Transaction Details (§57), plus payday deposits and authorization. Saved run: [9 passed, 30 November 2026](docs/evidence/terminal/live-acceptance-tests.txt).

### Demo

- Evidence by deliverable: [`docs/evidence/README.md`](docs/evidence/README.md).
- End-to-end video (4:03): [`B-end-to-end-demo.mp4`](docs/evidence/video/B-end-to-end-demo.mp4). Dashboard video (2:22): [`A-dashboard-demo.mp4`](docs/evidence/video/A-dashboard-demo.mp4).
- Screenshots: [`docs/evidence/screenshots/`](docs/evidence/screenshots/).
- Demo script: [`docs/demo-runbook.md`](docs/demo-runbook.md).

## Safety and limitations

- Stellar Testnet only. KESD is a demo asset, not real or redeemable KES. Nothing here may be configured for Mainnet.
- User wallets are custodial Testnet accounts whose secrets the API encrypts. This design is for demonstration, not production custody.
- Sign-in uses a development-only OTP (`123456` by default) and sessions held in API memory.
- Nothing is hosted yet. The API and database run locally; the app runs on the iOS Simulator. Android is scaffolded but has not been run.

## Run it yourself

The full stack and the demo journey are in [`docs/demo-runbook.md`](docs/demo-runbook.md). The individual pieces follow.

### JavaScript setup

Requirements:

- Node.js 22 or newer
- pnpm 11.21.0
- PostgreSQL

```bash
pnpm install
cp .env.example .env.local
```

Fill in `.env.local`. `DATABASE_URL` is needed for the API and the live tests. `WALLET_ENCRYPTION_KEY` and `DEMO_FUNDER_SECRET` are needed for anything that moves money. Never commit their values.

Checks:

```bash
pnpm test        # unit tests; live suites skip without .env.local values
pnpm typecheck
pnpm lint
pnpm build
```

Live acceptance tests submit real Testnet transactions:

```bash
set -a; source .env.local; set +a; pnpm vitest run server/src/app.test.ts
```

### Database schema

The schema is defined in `src/server/db/schema.ts`. Financial amounts use PostgreSQL `BIGINT` and TypeScript `bigint`; floating-point arithmetic is not permitted.

```bash
pnpm db:generate
pnpm db:check
```

Migrations live in `drizzle/`. A new migration gets a new descriptive name instead of overwriting an earlier one.

### API

```bash
pnpm api:start   # Fastify on port 3001, reads .env.local
pnpm api:seed    # demo user Mary, with real Testnet transactions
pnpm reconcile   # finish any submissions left processing
```

### Stellar Testnet connectivity

```bash
pnpm stellar:check
```

The check requests RPC health and network information, verifies the Testnet passphrase, and prints the current protocol and latest ledger. It exits non-zero for an unhealthy endpoint or any non-Testnet network.

### Soroban Pot Engine

Requirements:

- Rust 1.95.0
- `wasm32v1-none` target
- Stellar CLI 26.x

The checked-in `rust-toolchain.toml` installs the required Rust target and formatter.

```bash
cargo test --workspace     # contract tests
stellar contract build     # deployable Wasm
```

The contract stores balances in KES minor units and converts them to Stellar asset base units using the positive `token_scale` supplied at initialization. For a seven-decimal Stellar asset and two-decimal display currency, use `100000`.

Contract mutations require the Pot owner's Soroban authorization. A Locked Pot rejects withdrawal while the ledger timestamp is below its `unlock_at` value, so the restriction holds even when the app and the API are bypassed.

### Mobile app (React Native)

The consumer app lives in `mobile/` (bare React Native 0.87.1, TypeScript). It talks only to the API on port 3001; no Stellar secret ever lives on the device.

Requirements:

- Node.js 22 or newer
- Xcode with an iOS Simulator (CocoaPods dependencies already installed)
- the API running (`pnpm api:start`)

Fonts: the app's Xcode project also expects `PilcrowRounded-Bold.ttf`, `PilcrowRounded-Semibold.ttf` and `BespokeStencil-Extrabold.ttf`, which are not in this copy. Download them from [Fontshare](https://www.fontshare.com) into `mobile/assets/fonts` before building (and into `mobile/android/app/src/main/assets/fonts` for Android).

```bash
cd mobile
npm install
npx tsc --noEmit
npm test -- --ci
npx react-native run-ios
```
