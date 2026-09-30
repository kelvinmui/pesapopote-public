# Pesapopote

Pesapopote is a Kenyan programmable savings MVP built on Stellar Testnet. It presents savings as Pots and keeps blockchain terminology below the consumer experience.

## Milestone 1 scope

This repository currently contains:

- a strict Next.js and TypeScript project foundation;
- a PostgreSQL schema and generated Drizzle migration;
- a Testnet-only Stellar RPC health check;
- a Soroban Pot Engine for Flexible, Target, and Locked Pots;
- token-backed deposits and withdrawals using KES minor-unit accounting;
- an on-chain percentage savings rule with atomic split deposits;
- owner authorization and idempotent contract mutations;
- contract tests, including rejection of a Locked Pot withdrawal before unlock.

It does not yet contain wallet provisioning, demo asset issuance, a deployed Pot contract, or transaction reconciliation.

## Safety and environment

The MVP uses Stellar Testnet only. It does not process real or redeemable KES and must not be configured for Mainnet.

Copy the environment template when local PostgreSQL access is needed:

```bash
cp .env.example .env.local
```

No Stellar secret key is required for Milestone 1. The connectivity script performs read-only RPC calls.

## JavaScript setup

Requirements:

- Node.js 22 or newer
- pnpm 11.21.0
- PostgreSQL when exercising a live database

Install dependencies:

```bash
pnpm install
```

Run the foundation checks:

```bash
pnpm test
pnpm typecheck
pnpm lint
pnpm build
```

## Database schema

The schema is defined in `src/server/db/schema.ts`. Financial amounts use PostgreSQL `BIGINT` and TypeScript `bigint`; floating-point arithmetic is not permitted.

Generate and validate migrations:

```bash
pnpm db:generate
pnpm db:check
```

The initial migration is `drizzle/0000_milestone_1.sql`. Generating a later migration should use a new descriptive name instead of overwriting the initial migration.

## Stellar Testnet connectivity

Run the read-only health check:

```bash
pnpm stellar:check
```

The check requests RPC health and network information, verifies the Testnet passphrase, and prints the current protocol and latest ledger. It exits non-zero for an unhealthy endpoint or any non-Testnet network.

## Soroban Pot Engine

Requirements:

- Rust 1.95.0
- `wasm32v1-none` target
- Stellar CLI 26.x

The checked-in `rust-toolchain.toml` installs the required Rust target and formatter. Run contract tests with:

```bash
cargo test --workspace
```

Build the deployable Wasm with:

```bash
stellar contract build
```

The contract stores balances in KES minor units and converts them to Stellar asset base units using the positive `token_scale` supplied at initialization. For a seven-decimal Stellar asset and two-decimal display currency, use `100000`.

Contract mutations require the Pot owner's Soroban authorization. A Locked Pot rejects withdrawal while the ledger timestamp is below its `unlock_at` value; the restriction is therefore enforced even when the frontend and application API are bypassed.

## Mobile app (React Native)

The native client lives in `mobile/` (bare React Native 0.87.1, TypeScript).
It renders the app shell and reads status from the Next.js API; no Stellar
secret ever lives on device.

Requirements:

- Node.js 22 or newer
- Xcode with an iOS Simulator (CocoaPods dependencies already installed)
- the Next.js backend running (`pnpm dev --port 3000`)

Install and verify:

```bash
cd mobile
npm install
npx tsc --noEmit
npm test -- --ci
npx eslint App.tsx
```

Run on iOS Simulator (Metro starts automatically unless `--no-packager`):

```bash
npx react-native run-ios
```

The home screen shows live Testnet health from `GET /api/status`
(validated ledger and protocol version, or a backend-unreachable state).

Android: the native project is scaffolded (`mobile/android`) but an
emulator run has not been verified yet.

## Deployment status

Milestone 1 verifies public Stellar Testnet RPC connectivity and builds the Pot Engine locally. The contract has **not** been deployed to Testnet, and this repository contains no fabricated contract ID, transaction hash, or deployment evidence.

Deployment and independently verifiable transaction evidence belong to a later milestone that provisions Testnet identities and the non-redeemable demo asset.
