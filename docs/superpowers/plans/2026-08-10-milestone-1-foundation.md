# Milestone 1 Foundation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Establish the TypeScript web foundation, PostgreSQL schema, verified Stellar Testnet RPC connectivity, and a tested Soroban Pot contract supporting Flexible, Target, and Locked Pots.

**Architecture:** Use a strict Next.js modular monolith with Drizzle schema definitions and a server-only Stellar RPC client. Implement a single Rust Soroban contract that owns token custody, records Pot balances in KES minor units, authenticates owners, and enforces Locked Pot timestamps on-chain.

**Tech Stack:** Node.js 22, pnpm, Next.js, React, TypeScript, Zod, Drizzle ORM, PostgreSQL, Vitest, official Stellar JavaScript SDK, Rust, Soroban SDK 26, Stellar CLI 26.

---

## File map

- `package.json`, `pnpm-lock.yaml`: application scripts and exact JavaScript dependencies.
- `next.config.ts`, `tsconfig.json`, `eslint.config.mjs`, `vitest.config.ts`: strict application tooling.
- `app/layout.tsx`, `app/page.tsx`, `app/globals.css`: minimal non-product application shell only.
- `src/server/config/env.ts`: validated server environment with hard Testnet constraints.
- `src/server/db/schema.ts`: complete MVP relational schema and database constraints.
- `src/server/db/client.ts`: lazy PostgreSQL/Drizzle connection.
- `src/server/stellar/network.ts`: Testnet-only RPC client and health query.
- `src/server/stellar/network.test.ts`: isolated configuration and RPC response tests.
- `scripts/check-stellar-testnet.ts`: executable live Testnet connectivity probe.
- `drizzle.config.ts`: migration generation configuration.
- `drizzle/0000_milestone_1.sql`: generated initial database migration.
- `Cargo.toml`, `rust-toolchain.toml`: Soroban workspace and reproducible Rust target.
- `contracts/pot-engine/Cargo.toml`: contract crate configuration.
- `contracts/pot-engine/src/lib.rs`: public contract API and types.
- `contracts/pot-engine/src/storage.rs`: storage keys, validation, and persistence helpers.
- `contracts/pot-engine/src/error.rs`: stable contract errors.
- `contracts/pot-engine/src/test.rs`: token-backed contract tests.
- `.env.example`, `.gitignore`, `README.md`: safe setup and verification instructions.

### Task 1: Bootstrap the strict project foundation

- [ ] Create `package.json` with scripts for `dev`, `build`, `lint`, `typecheck`, `test`, `db:generate`, `db:check`, `stellar:check`, `contract:test`, and `contract:build`.
- [ ] Create the Next.js configuration, strict TypeScript configuration, ESLint configuration, Vitest configuration, and minimal app shell.
- [ ] Add `.gitignore` and `.env.example` without credentials.
- [ ] Install dependencies with pnpm and commit the exact lockfile.
- [ ] Run `pnpm lint`, `pnpm typecheck`, and `pnpm build`; expect all commands to exit 0.

### Task 2: Add environment validation and the database schema

- [ ] Write failing Vitest coverage proving the default network is Testnet and any Mainnet passphrase is rejected.
- [ ] Implement `src/server/config/env.ts` with these validated fields:

```ts
STELLAR_RPC_URL: z.string().url().default("https://soroban-testnet.stellar.org")
STELLAR_NETWORK_PASSPHRASE: z.literal("Test SDF Network ; September 2015")
DATABASE_URL: z.string().url().optional()
```

- [ ] Define PostgreSQL enums for Pot type/status, rule type, activity type/status, wallet trustline status, and blockchain transaction status.
- [ ] Define users, wallets, Pots, savings rules, blockchain transactions, and activities with foreign keys, unique constraints, BIGINT money columns using JavaScript `bigint`, timestamps, and owner-oriented indexes.
- [ ] Add check constraints for valid Pot shapes, non-negative cached balances, valid percentages, non-negative activity amounts, and Testnet-only transaction records.
- [ ] Add a partial unique index permitting at most one active savings rule per user.
- [ ] Generate `drizzle/0000_milestone_1.sql` and run `pnpm db:check`; expect a valid migration with no schema errors.

### Task 3: Add Testnet-only connectivity

- [ ] Write a failing unit test around an injected RPC transport returning `getHealth` data.
- [ ] Implement a server-only Stellar network module exporting the fixed Testnet passphrase, validated RPC URL, RPC server factory, and `checkStellarTestnetConnectivity()`.
- [ ] Ensure the health result contains network name, RPC URL, status, latest ledger, and elapsed milliseconds without logging secrets.
- [ ] Implement `scripts/check-stellar-testnet.ts` to exit non-zero on an unhealthy or unreachable endpoint.
- [ ] Run the isolated unit test; expect all assertions to pass.
- [ ] Run `pnpm stellar:check` against the public Testnet endpoint and preserve the exact output for the milestone report.

### Task 4: Create the Soroban workspace and contract types

- [ ] Configure the Rust workspace with `soroban-sdk = "26.1.1"`, optimized release settings, overflow checks, and the `wasm32v1-none` target.
- [ ] Define stable contract errors including `AlreadyInitialized`, `NotInitialized`, `InvalidAmount`, `PotAlreadyExists`, `PotNotFound`, `NotPotOwner`, `InvalidTarget`, `InvalidUnlockTime`, `InsufficientBalance`, and `PotLocked`.
- [ ] Define `PotKind` variants `Flexible`, `Target`, and `Locked`, plus a `Pot` value containing ID, owner, kind, optional target amount, optional unlock timestamp, minor-unit balance, and active state.
- [ ] Define storage keys for configuration and Pots.
- [ ] Write tests for initialization and valid/invalid creation of all three Pot types before implementing the public functions.

### Task 5: Implement Pot creation and reads

- [ ] Implement one-time `initialize(admin, token, token_scale)` validation.
- [ ] Implement `create_pot(owner, pot_id, kind, target_amount, unlock_at)` with `owner.require_auth()` and shape validation:

```text
Flexible: no target and no unlock timestamp
Target: positive target and no unlock timestamp
Locked: future unlock timestamp and optional positive target
```

- [ ] Implement `get_pot(pot_id)` and `balance(pot_id)`.
- [ ] Run the focused creation tests and expect them to pass.

### Task 6: Implement token-backed deposits and withdrawals

- [ ] Register the SDK test Stellar Asset Contract and mint test tokens to the owner in the test fixture.
- [ ] Write failing tests proving deposit transfers tokens into the Pot Engine and credits the correct minor-unit balance.
- [ ] Implement checked minor-unit-to-token-unit conversion and `deposit(owner, pot_id, amount_minor)`.
- [ ] Write failing tests for Flexible and Target withdrawals, insufficient balance, and wrong-owner access.
- [ ] Implement `withdraw(owner, pot_id, amount_minor)` with ownership, amount, and balance validation before the token transfer.
- [ ] Verify that contract token custody equals the sum of funded Pot balances in the test fixture.

### Task 7: Enforce Locked Pots and authorization

- [ ] Write a failing `locked_pot_rejects_withdrawal_before_unlock` test that funds a Locked Pot, sets the ledger timestamp below `unlock_at`, calls `try_withdraw`, and expects `ContractError::PotLocked` with unchanged owner token balance, contract token balance, and Pot balance.
- [ ] Write a boundary test proving withdrawal succeeds when the ledger timestamp equals `unlock_at`.
- [ ] Add the ledger timestamp guard inside the contract withdrawal path, before balance mutation or token transfer.
- [ ] Assert recorded authorization trees for owner-authorized mutations and test that an unmocked authorization call fails.
- [ ] Run the complete Rust test suite and expect all tests to pass.

### Task 8: Verify the milestone and document exact commands

- [ ] Run `pnpm test`.
- [ ] Run `pnpm typecheck`.
- [ ] Run `pnpm lint`.
- [ ] Run `pnpm build`.
- [ ] Run `pnpm db:check`.
- [ ] Run `cargo test --workspace`.
- [ ] Run `stellar contract build` and confirm a release Wasm artifact is produced.
- [ ] Run `pnpm stellar:check` against Stellar Testnet.
- [ ] Update `README.md` with scope, environment setup, schema workflow, contract commands, connectivity check, and the explicit statement that no contract has been deployed unless a real deployment occurs.
- [ ] Review the milestone against the product specification and report exact command results without inventing transaction hashes or deployment evidence.

## Scope review

This plan covers the requested foundation, full planned relational schema, Testnet RPC connectivity, three Pot types, token-backed deposits and withdrawals, contract owner authorization, and on-chain early-withdrawal rejection. It deliberately excludes authentication, wallet provisioning, demo asset issuance, savings rules, event ingestion, deployment, transaction reconciliation, and the full UI because those are later vertical milestones.
