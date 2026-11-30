# Pesapopote Demo Runbook (Instawards MVP)

**Demo user:** Mary · `+254712345678` · dev OTP `123456`
**Network:** Stellar Testnet only. Balances are demo KESD, not real or redeemable KES.
**Seed:** `pnpm api:seed` (real on-chain transactions; prints hashes)

## 1. Start the stack

```bash
# API (port 3001; reads .env.local for DATABASE_URL + demo-wallet keys)
pnpm api:start
# Metro (mobile dev server)
cd mobile && npx react-native start --port 8081
# App (also from mobile/)
npx react-native run-ios
```

## 2. The 8-minute demo journey

Balances below are the ones right after a fresh seed. Seeding deletes Mary's
earlier Pots, rules, Activity and transaction rows.

1. **Sign in** as `+254712345678` / `123456` → dashboard shows
   a Swahili greeting ("Habari za …"), "Mary", TOTAL SAVINGS **KES 126,500**.
2. **Emergency Fund** (Flexible, KES 32,000) → Add Money KES 5,000 →
   balance updates after Testnet confirmation (~5–15 s).
3. **Laptop** (Target, KES 47,500 / 150,000, 32%) → progress bar, remaining
   KES 102,500.
4. **School Fees** (Locked 🔒 until 5 January 2027) → the Pot page
   shows "Opens 5 Jan". Home → Out → School Fees attempts KES 1 → `423` with the lock message,
   audited as `WITHDRAWAL_BLOCKED` (no funds move, even bypassing the app).
   Then bypass the API too: `pnpm prove:lock` → the contract itself rejects
   with `Error(Contract, #13) = PotLocked` (simulation only, nothing submitted).
5. **Autopilot** → "Save 10% of every deposit", into Emergency Fund, On.
   Add KES 20,000 to Laptop → KES 18,000 stays, KES 2,000 auto-allocated
   (one atomic on-chain split; direct contract calls cannot skip it).
6. **Activity** → chronological feed; open any entry → Receipt →
   Verified on Stellar shows Stellar Testnet, the transaction hash, contract
   and a "View on Stellar Expert" link.
7. **Profile** → name, phone, testnet notice, sign out.

## 3. Seeded evidence (2026-09-12, ledgers 4644614–4644620)

| Step | Hash |
|---|---|
| create Emergency Fund | `9fa37d4fae7a2f5f0843dd1d126cb6b6c01ec2cebfd682feddfcade3ffaec845` |
| create Laptop | `501b913044f466bbdccf669ab322175a0b422781efe348b7ec8165c6c7bbb054` |
| create School Fees | `aaf3215048687bba8b9fc0a0e4a084e7530459edef79aa8ccb29de8741f77671` |
| fund Emergency 32,000 | `9e1b86fdab59b97f1ecd350783ba2c9aa13198b43004f9def68beba898bca6ca` |
| fund Laptop 47,500 | `fc2d2d868ed235136116882fd09947c350822c962db267075ef9b3a79781f272` |
| fund School Fees 47,000 | `5bbe3f1174488d0fb27fff31d70b3a331bc25b23ded03dd5c2a52e7c05794f08` |
| activate 10% rule | `a9f1fd3cfeb9562ad47855ed9be7d2bfbe90f0020933bd40d2720a1854baebf9` |

Contracts: engine `CBVUQ7CDI32FRXUN3A54LN4SPZG7WPC5GGXCFS26T4J3SHU33JHDE4HU`,
KESD SAC `CCEZBBZSNBGSS6JR2XQ7LSOLRSKPFDZM3FI5YOVRFUFQXEFL2BDMNJRZ`
(see `docs/testnet-operations.md`). Verify any hash at
`stellar.expert/explorer/testnet`. The reviewer-facing evidence table
(including a withdrawal and an automatic allocation) is in the README.

## 4. Acceptance mapping (live suite `server/src/app.test.ts`, run by hand; there is no CI)

- §53 Flexible: create → +10,000 → −2,000 → 8,000 (real chain).
- §54 Target: 30,000 / 150,000 → 20%.
- §55 Locked: funding OK, early withdrawal rejected below the frontend (423 + audit).
- §56 Programmable: 10% of 20,000 → 2,000 auto-allocation activity.
- §57 Stellar verification: every balance-changing activity carries a confirmed hash.
- Duplicate submissions: idempotency keys return the original result, never double-credit.

Run: `DATABASE_URL=… WALLET_ENCRYPTION_KEY=… DEMO_FUNDER_SECRET=… pnpm vitest run server/src/app.test.ts`
(fast unit suites run without env: `pnpm test`).

## 5. If something goes wrong live

- **"Still processing"**: confirmation exceeded ~25 s. Balances update via
  `pnpm reconcile`, then pull-to-refresh. Never resubmit blindly.
- **Testnet reset**: `pnpm stellar:setup` → update `src/server/stellar/testnet.ts`
  → regenerate bindings → `pnpm api:seed` (see `docs/testnet-operations.md`).
- **Distributor low on KESD**: issuer tops up (same doc, stroops note).
