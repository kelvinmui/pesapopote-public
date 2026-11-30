# Pesapopote Instaward: Statement of Work

> Condensed copy of the submitted SOW, for reference in this repository. It leaves out the problem statement, out-of-scope list, budget rationale, weekly plan, checklist, next step, acknowledgements, and the primary contact's email address. Where this copy and the submitted document differ, the submitted document is correct.

## 1. Project and team

| Field | Value |
|---|---|
| Project name | Pesapopote |
| Builder | Kelvin Muiruri Kihara |
| Ambassador Chapter | Kenya |
| Ambassador Chapter Lead | David Ogoegbunem |
| Date submitted | 10/08/2026 |
| Suggested sprint start date | 01/09/2026 |
| Requested budget | $5,000 |

## 3. Objective

Within 30 days, Pesapopote will deliver a working MVP on Stellar that allows a user to create, fund, track, and withdraw from savings Pots while demonstrating programmable savings rules such as target-based and time-locked savings.

The completed sprint will prove that Pesapopote's core programmable savings experience can operate on Stellar while keeping blockchain complexity hidden from the end user.

## 4. Scope of work

### Deliverable 1: Stellar Programmable Pot Engine

Build the core Pesapopote savings infrastructure on Stellar, including the smart-contract/programmatic logic required to create and manage savings Pots. The initial implementation will support:

- Creation of a new savings Pot.
- Unique Pot ownership.
- Pot balance tracking.
- Depositing/funding a Pot.
- Flexible withdrawals.
- Savings target configuration.
- Target progress tracking.
- Time-based locking.
- Unlock-date validation.
- Withdrawal according to Pot conditions.
- On-chain transaction/activity verification.

The sprint will implement three primary Pot behaviours:

- **Flexible Pot:** users can deposit and withdraw freely.
- **Target Pot:** users define a savings target and track progress toward it.
- **Locked Pot:** users define an unlock date and the system enforces the withdrawal condition.

A basic programmable savings rule will also be demonstrated, such as automatically allocating a defined percentage or amount to a selected Pot when a qualifying funding action occurs. Relevant programmable logic will be implemented using Stellar/Soroban infrastructure.

### Deliverable 2: Functional Pesapopote Savings Dashboard + Stellar Integration

Build a functional consumer-facing Pesapopote MVP connected to the Stellar Pot infrastructure. The application will allow a test user to:

- Create/access a Pesapopote account.
- View total savings.
- View existing savings Pots.
- Create a new Pot.
- Name the Pot.
- Select the Pot type.
- Define a savings target.
- Define an unlock date where applicable.
- Fund a Pot using a Stellar test asset.
- View the Pot balance.
- View percentage progress toward a target.
- View recent Pot activity.
- Request withdrawals where the Pot conditions allow them.

The interface will be designed around familiar Kenyan savings terminology and will abstract unnecessary blockchain complexity. The primary experience will show savings in a familiar currency format rather than requiring users to understand wallet addresses, gas fees, smart contracts, or blockchain transaction mechanics.

### Deliverable 3: End-to-End Programmable Savings Demo on Stellar

Deploy and demonstrate the complete Pesapopote MVP flow using Stellar testnet. The demo will show:

Create Pot → Configure Pot → Fund Pot → Track Savings → Apply Pot Conditions → Withdraw → Verify Activity on Stellar

The demonstration will include at least:

- One Flexible Pot.
- One Target Pot.
- One Locked Pot.
- Successful Pot funding.
- Target progress updating after funding.
- A successful permitted withdrawal.
- A demonstration of a Locked Pot preventing an early withdrawal.
- Stellar transaction/contract evidence.
- A short technical document explaining the Pesapopote architecture and how Stellar is used.

## 6. Planned evidence

| Deliverable | Evidence type |
|---|---|
| 1 | Source code repository + Stellar testnet contract/transaction evidence + screenshots |
| 2 | Live demo link + screenshots + short demo video + source code repository |
| 3 | Demo video + Stellar transaction evidence + technical architecture document + repository documentation |
