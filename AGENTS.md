# AGENTS.md — Pesapopote

Pesapopote is a Kenyan programmable savings fintech MVP built on Stellar.

Before making architectural or product decisions, read:

- `docs/product-spec.md`
- `docs/architecture.md`
- `docs/instaward-sow.md`

Core product principle:

**Pots + Programmable Savings + Stellar + Invisible Blockchain UX**

## MVP priorities

1. Flexible Pot
2. Target Pot
3. Locked Pot
4. Percentage-based programmable savings rule
5. Stellar testnet integration
6. Consumer-friendly dashboard
7. Verifiable demo evidence

Do not expand scope into:

- M-Pesa production integration
- mainnet
- real customer money
- lending
- remittance
- crypto trading
- DeFi yield
- NFTs
- Pesapopote token
- cards

## Engineering rules

- Inspect existing code before modifying it.
- Preserve working code unless change is necessary.
- Use TypeScript strictness where applicable.
- Never use floating-point arithmetic for money.
- Validate authorization server-side and on-chain where applicable.
- Locked Pot restrictions must not rely only on frontend validation.
- Never commit secrets.
- Use Stellar testnet only.
- Verify Stellar SDK/Soroban APIs against current official documentation.
- Run tests, typecheck, lint and build after meaningful changes.
- Never claim something works unless it has actually been tested.
- Never fake transaction hashes or test output.

## UX

The user should feel they are using a Kenyan savings application, not a crypto wallet.

Use terminology such as:

- Add Money
- Withdraw
- Pots
- Savings
- Activity

Hide blockchain terminology unless the user explicitly opens technical transaction details.

## Completion

Read the acceptance criteria in `docs/product-spec.md`.

A feature is not complete merely because its UI exists. Complete the entire vertical flow, including backend/blockchain behaviour and tests.