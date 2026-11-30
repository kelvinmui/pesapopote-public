# Pesapopote MVP — Architecture

**Status:** Implemented and deployed to Stellar Testnet  
**Scope:** Instawards 30-day MVP  
**Environment:** Stellar Testnet only

Section 0 describes the system as built (updated 22 November 2026). Sections 1–17 are the original proposal of 10 August 2026, kept for its reasoning; where they disagree with section 0, section 0 is correct.

## 0. As built

### 0.1 Components

```mermaid
flowchart LR
    M["React Native app (mobile/)"] -->|JSON + session token| A["Fastify API (server/src, port 3001)"]
    A --> DB["PostgreSQL (Drizzle)"]
    A -->|build, simulate, sign, submit| RPC["Stellar Testnet RPC"]
    RC["pnpm reconcile"] --> RPC
    RC --> DB
    RPC --> PE["Pot Engine contract"]
    PE --> SAC["KESD Stellar Asset Contract"]
```

| Component | Where | Role |
|---|---|---|
| Mobile app | `mobile/` | Bare React Native, TypeScript. Sign in, dashboard, Pots, Add Money, Withdraw, Savings Rules, Activity, Transaction Details. Holds no Stellar keys and talks only to the API. Verified on the iOS Simulator; the Android project is scaffolded but not yet run. |
| API | `server/src` | Fastify. Sessions, validation, ownership checks, custodial signing, the transaction state machine, activity. Started with `pnpm api:start`. |
| Next.js app | `app/` | Serves only `GET /api/status` (Testnet health). It is not the API. |
| Database | `src/server/db/schema.ts`, `drizzle/` | PostgreSQL. Users, wallets, pots, rules, `blockchain_transactions`, activities. Money is `BIGINT` minor units. |
| Custodial wallets | `src/server/stellar/wallets.ts` | One Testnet account per user, secret encrypted with AES-256-GCM under `WALLET_ENCRYPTION_KEY`. Testnet demonstration only. |
| Pot Engine | `contracts/pot-engine` | One Soroban contract for every Pot: `create_pot`, `deposit` (with the rule split), `withdraw`, `set_percentage_rule`, `get_pot`, `get_rule`, `balance`. Holds all KESD in custody. |
| KESD | Testnet asset | Non-redeemable demo asset, moved through its Stellar Asset Contract. |
| Reconciler | `scripts/reconcile.ts` | Finishes `SUBMITTED`/`UNKNOWN` operations. Run by hand with `pnpm reconcile`; not scheduled. |

Deployed contract IDs and accounts: `docs/testnet-operations.md`. Reviewer evidence: the README's Evidence section.

### 0.2 How money moves

1. The app calls the API with a session token. Deposits also carry an idempotency key.
2. The API checks the session, that the user owns the Pot, the amount, and, for a Locked Pot, the unlock date.
3. It records the operation in `blockchain_transactions` (`CREATED`), then builds, simulates, signs with the user's custodial key, and submits the contract call with a random 32-byte operation ID.
4. Balances and activity change only after Stellar confirms the transaction. A slow confirmation returns HTTP 202 ("still processing"); `pnpm reconcile` finishes it later.

### 0.3 Where each rule is enforced

| Rule | API (`server/src/app.ts`) | Contract (`contracts/pot-engine/src/lib.rs`) | Proven by |
|---|---|---|---|
| Locked Pot: no withdrawal before the unlock date | HTTP 423, recorded as `WITHDRAWAL_BLOCKED` | `PotLocked` (#13) while ledger time is before `unlock_at` | Contract test `locked_pot_rejects_withdrawal_before_unlock`; live test for spec §55; `pnpm prove:lock` against the deployed contract |
| Only the owner moves a Pot's money | Session user must own the Pot | `owner.require_auth()` and an owner check on every Pot touched | Contract tests `mutations_record_owner_authorization`, `rejects_wrong_owner_and_insufficient_balance`; live `authorization` test |
| Percentage rule | Rule saved on-chain with `set_percentage_rule` | `deposit` reads the rule and splits in the same transaction: 20,000 at 10% credits 18,000 and 2,000; leftover cents stay in the source Pot | Contract test `direct_deposit_applies_active_rule_atomically`; live test for spec §56 |
| No double processing | Idempotency key on deposits | Processed operation IDs rejected (`DuplicateOperation`, #14) | Contract test `duplicate_operation_is_rejected_without_double_deposit`; duplicate check in the live §53 test |
| No overdraft | Balance checked before submitting | `InsufficientBalance` (#12) | Contract test `rejects_wrong_owner_and_insufficient_balance` |

Because the contract enforces each rule itself, calling it directly (without the app or API) cannot unlock a Pot early, skip the rule, or move another owner's money.

### 0.4 Differences from the proposal

| Proposal (sections 1–17) | As built |
|---|---|
| API inside a Next.js monolith (§2, §3) | Separate Fastify server in `server/src`; Next.js serves only `/api/status` |
| Auth.js credentials flow (§3) | Own development-only OTP (default code `123456`, disabled with `ALLOW_DEV_OTP=false`) and in-memory sessions that end when the API restarts |
| Tailwind, Radix, Lucide UI (§3) | React Native `StyleSheet` with the theme in `mobile/src/theme.ts` |
| Playwright end-to-end tests (§3, §12.3) | Not built. The acceptance scenarios run as live API tests against Testnet (`server/src/app.test.ts`); the mobile app has one render test |
| Typed contract events ingested into PostgreSQL (§7.7) | Not built. The Pot Engine emits no custom events; the database is updated from the API's own confirmed operations |
| Storage TTL extended during mutations (§7.8) | Not built. Extend contract storage with the Stellar CLI when needed |
| Scheduled and page-load reconciliation (§8) | Manual `pnpm reconcile` only |
| Repository layout (§10) | `app/` (status only), `server/src` (API), `mobile/` (app), `src/domain` and `src/server` (shared modules), `scripts/`, `contracts/` |
| Open decision: rule semantics (§15) | Split: the allocation is deducted from the deposit |
| Open decision: hosting (§15) | Not chosen. The API and database run locally against Testnet |

### 0.5 Payday rules and insights

- **Payday rule** (`server/src/payday.ts`): a fixed amount moved from the wallet into a Pot once a month, on or after a chosen day (1–28, Africa/Nairobi). Stored in `savings_rules` as `type = 'FIXED'` with `fixed_amount_minor`, `day_of_month` and `last_run_month`; the API calls it `kind: "PAYDAY"`. It is an off-chain schedule: creating or toggling one submits nothing to Stellar. A user may have one active percentage rule plus any number of payday rules.
- **API:** `POST /v1/rules` accepts `{kind: "PAYDAY", amount, dayOfMonth, destinationPotId}` as well as the percentage body. Every rule in `GET /v1/rules` carries `kind`, `amountMinor` and `dayOfMonth`.
- **Scheduler:** the API process runs a pass at start-up and then hourly. Each due rule is claimed by writing the month into `last_run_month` before the deposit, so a rule never deposits twice in a month, including across restarts and slow confirmations. An underfunded wallet is skipped and retried on later passes. The deposit uses the same code path as Add Money, so the contract applies the percentage split to it. The Pot's share is recorded as `PAYDAY_DEPOSIT`.
- **Insights:** `GET /v1/insights` also returns `streakWeeks` (consecutive Monday-to-Sunday weeks in Nairobi time with a completed `DEPOSIT`, `PAYDAY_DEPOSIT` or `AUTO_ALLOCATION`, counted from this week, or from last week if this week has none yet) and `autoSavedThisMonthMinor` (completed `PAYDAY_DEPOSIT` plus `AUTO_ALLOCATION` this Nairobi month). `monthToDateMinor` includes payday deposits.

## 1. Architecture goals

The MVP must demonstrate a complete, verifiable journey:

> Create Account → Create Pot → Configure Pot → Fund Pot → Track Progress → Execute Savings Rule → Enforce Pot Conditions → Withdraw → View Activity → Verify on Stellar

The architecture prioritizes:

1. Server-side and on-chain authorization.
2. Enforced Locked Pot withdrawals below the frontend.
3. Precise and deterministic money calculations.
4. Confirmed Stellar state rather than optimistic financial updates.
5. An ordinary Kenyan savings experience with blockchain details hidden by default.
6. A repeatable Testnet demo that can be rebuilt after a network reset.

## 2. System shape

Build a modular monolith with one React Native mobile application, one API application (built as Fastify; see §0), one PostgreSQL database, one reconciliation process, and one Soroban Pot Engine contract.

```mermaid
flowchart LR
    U["React Native mobile app"] --> W["API (Fastify, see §0)"]
    W --> DB["PostgreSQL"]
    W --> RPC["Stellar Testnet RPC"]
    W --> R["Small reconciliation job"]
    RPC --> PE["Pot Engine contract"]
    PE --> SAC["Demo KES Stellar Asset Contract"]
    R --> RPC
    R --> DB
```

No Stellar secret key lives on the mobile device and the app does not submit Stellar transactions directly. The server:

1. Authenticates the application user.
2. Validates ownership and input.
3. Creates an idempotent operation record.
4. Builds, simulates, signs, and submits the Stellar transaction.
5. Stores the transaction hash as soon as submission succeeds.
6. Updates financial projections only after Stellar confirmation.
7. Reconciles interrupted or uncertain submissions later.

### 2.1 Explicit non-goals

Do not add the following to the MVP:

- microservices;
- GraphQL;
- Kafka or another event bus;
- Redis;
- a general-purpose workflow engine;
- a standalone blockchain indexer;
- smart accounts or passkeys;
- one contract per Pot;
- multiple currencies;
- production SMS, M-Pesa, KYC, custody, or mainnet infrastructure;
- optimistic financial balance changes.

## 3. Technology and dependencies

| Area | Choice | Reason |
|---|---|---|
| Mobile | React Native (bare workflow), TypeScript strict mode | One native codebase for iOS and Android |
| API | Next.js App Router, React, TypeScript strict mode | API monolith and custodial Stellar signer; no secrets on device |
| Styling | Tailwind CSS, selected Radix primitives, Lucide icons | Fast, accessible consumer-fintech UI without a large design framework |
| Validation | Zod | Shared validation at form, server, and configuration boundaries |
| Authentication | Auth.js Credentials flow with a development-only OTP | Meets the phone-number MVP experience without production SMS scope |
| Database | PostgreSQL | Durable transactions, constraints, and broad hosting support |
| Database access | Drizzle ORM and migrations | Small TypeScript surface and explicit SQL-friendly schema |
| Stellar client | Official `@stellar/stellar-sdk` | Supported Stellar RPC and contract transaction integration |
| Contract | Rust and `soroban-sdk` | Official Soroban contract environment |
| Contract client | TypeScript bindings generated by Stellar CLI | Prevents handwritten encoding and interface drift |
| Unit tests | Vitest and React Testing Library | Domain, server, and component tests |
| End-to-end tests | Playwright | Acceptance journeys at mobile and desktop sizes |
| Contract tests | Rust test harness from `soroban-sdk` | Authorization, lock, balance, rounding, and invariant tests |
| Logging | Structured server logs | Correlates application operations with Stellar transactions |

Use the current stable release of general application dependencies at project bootstrap and commit exact lockfiles. Pin Stellar CLI, JavaScript SDK, and Rust SDK versions known to work with the current Testnet protocol; recheck the official compatibility matrix before the first deployment and after any Testnet reset.

Do not introduce Redux, TanStack Query, Decimal.js, or a large component library unless implementation evidence establishes a need. Server Components, server actions or route handlers, native `bigint`, and targeted client state are sufficient for the MVP.

## 4. Asset and wallet model

### 4.1 Demo asset

Issue a clearly named, non-redeemable Testnet asset such as `KESD` from a dedicated Testnet issuer account. Deploy its built-in Stellar Asset Contract so the Pot Engine can receive and send it.

The UI must consistently explain that:

- balances are demo values on Stellar Testnet;
- the asset is not real or redeemable KES;
- production KES settlement and M-Pesa integration are outside the MVP.

Use the built-in Stellar Asset Contract rather than implementing another token contract.

### 4.2 User wallets

For the Testnet MVP:

- each application user has one classic Stellar Testnet account;
- the backend stores its secret encrypted with an environment-provided encryption key;
- Friendbot supplies Testnet XLM needed for transaction fees;
- onboarding creates the demo asset trustline and provisions demo funds;
- the user does not see seed phrases, wallet prompts, or signing screens;
- issuer, distributor, deployer, and user credentials remain separate.

This is a custodial Testnet demonstration design. It is not suitable for production custody or real customer funds.

## 5. Money representation

Represent application money as KES minor units:

```text
KES 1.00       = 100 minor units
PostgreSQL     = BIGINT
TypeScript     = bigint
JSON/forms     = decimal strings
Soroban        = i128 minor units
```

The Stellar Asset Contract represents a classic asset with seven decimal places. Initialize the Pot Engine with a conversion factor of `100_000` asset base units per KES minor unit.

All arithmetic must be checked integer arithmetic. A financial value must never pass through a JavaScript `number`.

Percentage rules use basis points:

```text
10% = 1,000 basis points
allocationMinor = floor(amountMinor × basisPoints / 10,000)
```

Any fractional-cent remainder stays in the explicitly selected source Pot. Contract tests must cover rounding boundaries, multiplication overflow, and maximum accepted amounts.

## 6. Data model

PostgreSQL is the application read model and stores private/off-chain metadata. Contract-confirmed state remains authoritative for security-sensitive balances and restrictions.

### 6.1 `users`

| Column | Type / constraint |
|---|---|
| `id` | UUID primary key |
| `phone_e164` | Text, unique |
| `first_name` | Text |
| `last_name` | Text, nullable |
| `created_at` | Timestamp |
| `updated_at` | Timestamp |

### 6.2 `stellar_wallets`

| Column | Type / constraint |
|---|---|
| `user_id` | UUID primary key, foreign key to users |
| `public_key` | Text, unique |
| `encrypted_secret` | Binary |
| `encryption_key_version` | Integer |
| `trustline_status` | Enum |
| `demo_funded_at` | Timestamp, nullable |
| `created_at` / `updated_at` | Timestamps |

### 6.3 `pots`

| Column | Type / constraint |
|---|---|
| `id` | UUID primary key |
| `chain_key` | Unique 32-byte value derived from the UUID |
| `user_id` | UUID foreign key, indexed |
| `name` | Text |
| `type` | `FLEXIBLE`, `TARGET`, or `LOCKED` |
| `target_amount_minor` | BIGINT, nullable |
| `target_date` | Date, nullable |
| `unlock_at` | Timestamp with time zone, nullable |
| `cached_balance_minor` | BIGINT, confirmed projection only |
| `last_confirmed_ledger` | BIGINT, nullable |
| `status` | `ACTIVE` or `ARCHIVED` |
| `creation_transaction_id` | UUID, nullable |
| `created_at` / `updated_at` | Timestamps |

`LOCKED` and `COMPLETED` should not be persisted as general Pot statuses:

- locked/unlocked is derived from Pot type and `unlock_at`;
- goal reached is derived from balance and target;
- a Target Pot remains usable after reaching its target.

### 6.4 `savings_rules`

| Column | Type / constraint |
|---|---|
| `id` | UUID primary key |
| `user_id` | UUID foreign key, indexed |
| `type` | `PERCENTAGE` for the MVP |
| `destination_pot_id` | UUID foreign key |
| `percentage_bps` | Integer, validated range |
| `fixed_amount_minor` | BIGINT, nullable and reserved for a later extension |
| `active` | Boolean |
| `chain_transaction_id` | UUID foreign key |
| `created_at` / `updated_at` | Timestamps |

Use a partial unique constraint to permit at most one active rule per user in the MVP.

### 6.5 `blockchain_transactions`

| Column | Type / constraint |
|---|---|
| `id` | UUID primary key |
| `operation_id` | UUID, unique |
| `idempotency_key` | Text, unique |
| `user_id` | UUID foreign key |
| `pot_id` | UUID, nullable |
| `method` | Text |
| `transaction_hash` | Text, unique and nullable until submitted |
| `contract_id` | Text |
| `network` | Constant `TESTNET` |
| `status` | `CREATED`, `SUBMITTED`, `SUCCESS`, `FAILED`, or `UNKNOWN` |
| `ledger_sequence` | BIGINT, nullable |
| `error_code` | Text, nullable |
| `submitted_at` / `confirmed_at` | Timestamps, nullable |
| `created_at` / `updated_at` | Timestamps |

### 6.6 `activities`

| Column | Type / constraint |
|---|---|
| `id` | UUID primary key |
| `user_id` | UUID foreign key, indexed |
| `pot_id` | UUID, nullable |
| `related_pot_id` | UUID, nullable |
| `type` | Activity enum |
| `amount_minor` | BIGINT, nullable |
| `status` | `PENDING`, `COMPLETED`, or `FAILED` |
| `blockchain_transaction_id` | UUID, nullable |
| `occurred_at` | Timestamp |
| `created_at` | Timestamp |

Only confirmed contract results may produce completed balance-changing activity. A rejected pre-unlock attempt may be recorded as an application audit event, but must not be represented as a confirmed on-chain event.

## 7. Soroban Pot Engine

Deploy one Pot Engine contract instance for the entire MVP. One contract per Pot would add deployment, lifecycle, indexing, and recovery complexity without improving the required demonstration.

### 7.1 On-chain state

Store only information needed for custody, enforcement, or verification:

```text
Config
  admin
  token_contract
  token_base_units_per_minor_unit

Pot
  id
  owner
  kind
  target_amount_minor?
  unlock_at?
  balance_minor
  active

PercentageRule
  owner
  destination_pot_id
  percentage_bps
  active

ProcessedOperation
  operation_id
```

Do not put names, phone numbers, Pot names, or target dates on-chain.

### 7.2 Proposed contract interface

```text
initialize(admin, token_contract, token_scale)

create_pot(
  owner,
  pot_id,
  kind,
  target_amount,
  unlock_at,
  operation_id
)

deposit(owner, pot_id, amount_minor, operation_id)

withdraw(owner, pot_id, amount_minor, operation_id)

set_percentage_rule(
  owner,
  destination_pot_id,
  percentage_bps,
  active,
  operation_id
)

get_pot(pot_id)
get_rule(owner)
```

Every mutating user operation must call `owner.require_auth()`. The contract also verifies that the authenticated address owns every affected Pot.

### 7.3 Pot creation

The contract validates:

- unique Pot and operation IDs;
- valid Pot type;
- positive Target Pot target amount;
- future Locked Pot unlock timestamp;
- valid optional target amount;
- owner authorization.

### 7.4 Deposits and percentage allocation

The recommended semantic for a KES 20,000 deposit into Laptop with a 10% Emergency Fund rule is:

- transfer KES 20,000 total from the user to the contract;
- credit KES 18,000 to Laptop;
- credit KES 2,000 to Emergency Fund;
- emit a deposit event and an automatic-allocation event;
- commit everything atomically or nothing.

This semantic must be confirmed before implementation because the product specification does not explicitly state whether the allocation is deducted from the funding amount or added on top.

If the selected source Pot is already the rule destination, credit the full amount once and do not recursively allocate it. Automatic allocations do not trigger further rules.

The contract, rather than only the application server, reads the active rule during `deposit`. A direct contract invocation therefore cannot silently bypass an active rule.

### 7.5 Withdrawals

The contract must:

1. Require owner authorization.
2. Verify the Pot belongs to the authenticated owner.
3. Reject zero or negative amounts.
4. Verify sufficient Pot balance.
5. For a Locked Pot, compare the current ledger timestamp with `unlock_at`.
6. Reduce the internal Pot balance.
7. Transfer the asset from the contract to the owner.
8. Emit a withdrawal event.

A direct API call or direct contract invocation before the unlock timestamp must fail without moving funds.

Interpret a user-selected unlock date as midnight in `Africa/Nairobi`, convert it once to an absolute UTC timestamp, and display it in Nairobi time.

### 7.6 Idempotency

Every mutation receives a random operation ID. Persistent contract storage records processed operation IDs and rejects duplicates. This prevents a retry after an uncertain network response from applying a financial operation twice.

The retention/TTL policy for these keys must be long enough to cover the MVP demonstration and retry horizon.

### 7.7 Events

Emit typed contract events for:

- Pot creation;
- deposit;
- automatic allocation;
- withdrawal;
- rule configuration.

Events include operation ID, owner, relevant Pot IDs, minor-unit amount, and rule information where applicable. Transaction hash, ledger, status, and timestamp are attached during ingestion.

Ingest confirmed events into PostgreSQL promptly because the public RPC event query window is not a permanent activity store.

### 7.8 Contract lifecycle

Soroban contract code, instance data, and persistent storage have ledger TTLs. Extend relevant TTLs during mutations and provide an operational command or scheduled task for maintenance. Testnet deployment automation must also handle full network resets.

## 8. Transaction consistency and reconciliation

Use the following state machine:

```text
CREATED → SUBMITTED → SUCCESS
                    ↘ FAILED
                    ↘ UNKNOWN → SUCCESS or FAILED after reconciliation
```

Rules:

- insert the operation before contacting Stellar;
- save the transaction hash immediately after submission;
- never update a cached balance merely because a transaction was submitted;
- update balances and completed activity only after confirmation;
- show “Still processing” for a timeout or unknown result;
- never silently convert an unknown result into a retry with a new operation ID;
- reconcile `SUBMITTED` and `UNKNOWN` operations with a small scheduled job;
- permit a bounded user-specific reconciliation during page load.

The reconciler is a module in the same application, not a separate service. It may run through a protected scheduled endpoint or a command invoked by the chosen host.

## 9. Authentication and authorization

Use a development-only phone OTP flow:

1. Normalize the phone number to E.164.
2. Verify the configured development OTP on the server.
3. Create or locate the user.
4. Issue an authenticated session containing the immutable user ID.
5. Provision the Testnet account and demo asset when necessary.

The development OTP must be gated by explicit configuration and documented as unsuitable for production.

Every server query and mutation scopes records by the authenticated user ID. Every contract mutation independently verifies the Stellar owner address. Frontend visibility or disabled buttons are never treated as authorization.

## 10. Repository structure

```text
pesapopote/
├── app/
│   ├── (marketing)/
│   ├── (auth)/
│   ├── (app)/
│   │   ├── home/
│   │   ├── pots/
│   │   ├── activity/
│   │   ├── rules/
│   │   └── profile/
│   └── api/
│       ├── transactions/
│       └── internal/reconcile/
├── src/
│   ├── components/
│   ├── domain/
│   │   ├── money.ts
│   │   ├── pots.ts
│   │   └── rules.ts
│   ├── server/
│   │   ├── auth/
│   │   ├── db/
│   │   ├── pots/
│   │   └── stellar/
│   └── generated/stellar/
├── contracts/
│   └── pot-engine/
│       └── src/
├── drizzle/
├── scripts/
│   ├── setup-testnet.ts
│   ├── deploy-contract.ts
│   └── seed-demo.ts
├── tests/
│   ├── integration/
│   └── e2e/
├── docs/
│   ├── product-spec.md
│   ├── architecture.md
│   ├── demo-runbook.md
│   └── testnet-operations.md
├── Cargo.toml
├── package.json
└── README.md
```

Keep domain, database, and Stellar integration code as modules within the application. Do not create separate packages until a real second consumer exists, except for generated contract bindings if the Stellar tooling requires a package boundary.

## 11. Implementation order (original plan)

### Days 1–3: foundation and risk spikes

- Recover or confirm the missing Instawards SOW.
- Bootstrap Next.js, PostgreSQL, the Rust workspace, CI, and environment validation.
- Confirm the percentage-allocation semantic.
- Prove one signed contract call against the current Testnet.
- Establish tested money and Nairobi-time helpers.

### Days 4–8: contract first

- Implement Pot state, deposits, withdrawals, locks, rules, events, and idempotency.
- Test ownership, early withdrawal, insufficient balance, rounding, duplicate operations, and total-balance invariants.
- Generate the TypeScript bindings.

### Days 9–11: Testnet setup

- Create issuer, distributor, and deployer accounts.
- Issue the demo asset, deploy its SAC, and deploy the Pot Engine.
- Automate user trustline and demo-funding setup.
- Document reset recovery and redeployment.

### Days 12–15: application foundation

- Add development phone OTP and sessions.
- Add the database schema and migrations.
- Add server authorization helpers.
- Add the transaction state machine and reconciler.
- Build the mobile-first application shell.

### Days 16–20: vertical Pot flows

Implement and verify each complete flow against Testnet before starting the next:

1. Flexible Pot creation, deposit, withdrawal, activity, and transaction details.
2. Target Pot and progress calculations.
3. Locked Pot and rejected pre-unlock withdrawal.

### Days 21–23: programmable savings

- Create, enable, and disable the one percentage rule.
- Execute the atomic split deposit.
- Record automatic-allocation activity.
- Test direct invocation and rounding behavior.

### Days 24–26: dashboard and evidence

- Build dashboard totals and Pot cards.
- Add global activity.
- Add transaction verification details and links.
- Add a deterministic Mary demo seed and reset script.

### Days 27–30: hardening and buffer

- Run Playwright acceptance scenarios.
- Test mobile layouts, accessibility, failures, and duplicate submissions.
- Rehearse a fresh Testnet deployment.
- Complete the README, demo runbook, and known limitations.
- Preserve at least two days for Testnet or dependency compatibility problems.

## 12. Test strategy

### 12.1 Contract tests

Contract tests are the critical security suite. They must cover:

- only an owner can create or mutate their state;
- another address cannot withdraw from a Pot;
- a Locked Pot rejects withdrawal before its timestamp;
- the same Locked Pot allows withdrawal at or after its timestamp;
- balances cannot become negative;
- token custody equals the sum of internal Pot balances;
- a failed call commits neither state nor events;
- duplicate operation IDs do not apply twice;
- percentage allocation is deterministic at rounding boundaries;
- source-equals-destination does not allocate twice;
- inactive rules do not allocate.

### 12.2 Server and database tests

Test:

- E.164 normalization and session authorization;
- user-scoped reads and writes;
- precise amount parsing and formatting;
- Nairobi unlock-date conversion;
- transaction state transitions;
- idempotency constraints;
- confirmed-event projection;
- reconciliation after timeout or interrupted submission.

### 12.3 End-to-end tests

Automate the acceptance scenarios in the product specification:

- Flexible Pot create, KES 10,000 deposit, KES 2,000 withdrawal, KES 8,000 balance;
- Target Pot create, KES 30,000 of KES 150,000, 20% progress;
- Locked Pot funding and rejected early withdrawal;
- 10% allocation from a KES 20,000 qualifying deposit;
- transaction details showing a real Testnet hash and contract ID.

Do not fake transaction hashes or blockchain results. Separate fast local tests from a smaller Testnet acceptance suite.

## 13. Operational and demo evidence

Provide scripts and documentation that can reproduce:

1. Testnet accounts and demo asset.
2. The Stellar Asset Contract.
3. The Pot Engine deployment.
4. The sample Mary user and Pots.
5. The percentage rule.
6. Acceptance transactions and their hashes.

The transaction detail screen should show status, network, transaction hash, timestamp, contract ID where applicable, and a link suitable for independent Testnet verification.

Database seed data must never invent completed blockchain activity. Seeding either submits real Testnet transactions or clearly creates non-financial local fixtures for development only.

## 14. Primary risks and mitigations

| Risk | Mitigation |
|---|---|
| Missing Instawards SOW changes deliverables | Recover and review it before implementation decisions are finalized |
| Testnet protocol changes or resets | Pin compatible tooling and maintain a one-command setup/deploy/seed process |
| Custodial Testnet key exposure | Encrypt secrets, separate roles, restrict server access, never log secrets, document non-production status |
| Database and on-chain state diverge | Confirmed-event projections, idempotent operations, transaction state machine, reconciliation |
| Percentage allocation meaning is ambiguous | Decide and document whether allocation is included in or added to the funding amount before coding |
| Money scale or rounding defects | Central integer-only money module and contract boundary tests |
| Locked-date timezone errors | Convert Nairobi midnight to an absolute timestamp once and test DST-independent behavior |
| Contract storage expires | Extend TTL during mutations and schedule maintenance |
| Demo asset is mistaken for real KES | Persistent Testnet and non-redeemable demo notices |
| Transaction polling exceeds a request lifetime | Persist submission state and finish through reconciliation |
| Scope expands beyond 30 days | Keep fixed rules, Pot editing, production OTP, notifications, and advanced wallets outside the critical path |

## 15. Open decisions before implementation

Only the following decisions should block implementation:

1. **Percentage rule semantics:** Does a KES 20,000 funding event split into KES 18,000 plus KES 2,000, or charge KES 22,000 in total?
2. **Missing SOW:** Does `docs/instaward-sow.md` add mandatory technologies, milestones, or evidence?
3. **Hosting target:** Select one Node-compatible deployment environment and managed PostgreSQL provider; do not let the choice alter the modular-monolith design.

Unless the product specification changes, all other choices in this document are suitable defaults for beginning the MVP.

## 16. Reference documentation

- [Stellar SDKs](https://developers.stellar.org/docs/tools/sdks)
- [Stellar software versions](https://developers.stellar.org/docs/networks/software-versions)
- [Smart contract authorization](https://developers.stellar.org/docs/build/guides/auth/contract-authorization)
- [Stellar Asset Contract](https://developers.stellar.org/docs/tokens/stellar-asset-contract)
- [Contract transaction workflow](https://developers.stellar.org/docs/build/guides/transactions)
- [TypeScript contract bindings](https://developers.stellar.org/docs/build/apps/guestbook/bindings)
- [Contract event ingestion](https://developers.stellar.org/docs/build/guides/events/ingest)
- [Contract TTL extension](https://developers.stellar.org/docs/build/guides/conventions/extending-wasm-ttl)
- [Testnet reset automation](https://developers.stellar.org/docs/build/guides/basics/automate-reset-data)

## 17. Final principle

This architecture is intentionally small enough for a 30-day build while still making the essential claims credible:

- balances move using Stellar Testnet infrastructure;
- locked withdrawals are rejected below the frontend;
- percentage savings execute atomically and verifiably;
- the user experiences Pots, Savings, Add Money, Withdraw, and Activity rather than blockchain operations.
