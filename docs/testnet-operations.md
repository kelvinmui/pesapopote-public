# Pesapopote Testnet Operations

**Network:** Stellar Testnet only. Nothing here touches Mainnet.
**Deployed:** 2026-09-12 with Stellar CLI 26.0.0, Rust 1.95.0, protocol 28.
**Machine source:** `src/server/stellar/testnet.ts` (public addresses/IDs, env-overridable).

## Accounts (keychain identities, secrets never in files)

| Role | Alias | Address |
|---|---|---|
| Issuer | `pesapopote-issuer` | `GDXC6XMB5L2UQ4VQVRVDRODVPHWUDDMK6M5CTCT42AYTIRTVQ4E6WLLF` |
| Distributor | `pesapopote-distributor` | `GAY2PLVMZVZYKDPLBX4MCUQ6XSFVWZQQH27EYHQQCY6NUB5I2YIILIBI` |
| Deployer/admin | `pesapopote-deployer` | `GDYSLHN3VEIMA5AJPHWHWN7TAHTQKADJNUS7MQ3GY3WCUN6UF5P5KN62` |

## Asset

- Code: `KESD` (clearly a demo asset; not real or redeemable KES).
- Distributor holds 10,000,001 KESD for demo funding.
- Trustline: distributor → `KESD:<issuer>`.

## Contracts

| Contract | ID | Evidence |
|---|---|---|
| KESD Stellar Asset Contract | `CCEZBBZSNBGSS6JR2XQ7LSOLRSKPFDZM3FI5YOVRFUFQXEFL2BDMNJRZ` | [deploy tx](https://stellar.expert/explorer/testnet/tx/658e75d7909b452636fcef9263d777152ca493693fee964cfe0bc039bd0a4518) |
| Pot Engine | `CBVUQ7CDI32FRXUN3A54LN4SPZG7WPC5GGXCFS26T4J3SHU33JHDE4HU` | init tx `a0b3ec69bff56ae1665543146800119dab462959fa81cad34f106713c70e070c` |

Engine config: `admin = deployer`, `token = SAC`, `token_scale = 100000`
(100,000 asset base units per KES minor unit). Verified live via a read-only
`get_rule` simulation returning `null` (proves config present, no rule set).

TypeScript bindings: `src/generated/stellar/pot-engine` (SDK v16-compatible
with two documented `override` touch-ups; re-apply after regenerating).

## Reproduce from scratch

```bash
stellar contract build
pnpm stellar:setup
```

The script replays trustline → supply → SAC → engine → initialize, creating
and Friendbot-funding any missing identity. It prints fresh public IDs to
record in `src/server/stellar/testnet.ts`.

## Testnet reset recovery

A reset wipes on-chain state but not local keychain identities:

1. `pnpm stellar:setup` (redeploys everything, prints new IDs);
2. update `src/server/stellar/testnet.ts` or set `KESD_ISSUER`,
   `KESD_DISTRIBUTOR`, `POT_ENGINE_DEPLOYER`, `KESD_SAC_CONTRACT_ID`,
   `POT_ENGINE_CONTRACT_ID`;
3. regenerate bindings for the new engine ID;
4. re-run the Mary demo seed (step 4 of the build plan).

## CLI notes that bit us

- `stellar tx new payment --amount` is in **stroops** (10,000,000 stroops = 1
  whole asset unit). Sending "10,000,000 KESD" needs `--amount 100000000000000`.
- `stellar tx new ...` builds, signs with the source identity, and submits;
  verify classic-asset results via Horizon (`horizon-testnet.stellar.org`),
  since there is no `stellar account` subcommand.
