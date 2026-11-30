# Instaward evidence

Recorded on 30 November 2026 in the iOS Simulator with scripted taps, against Stellar Testnet. Explorer times are UTC (29 November, 22:37 to 22:57). Waiting time is cut from the videos, and they have no voiceover. KESD is a test asset, not real or redeemable KES.

## Deliverable 1: Stellar Programmable Pot Engine

- Contract history on Stellar Expert: [screenshot](screenshots/13-explorer-contract.png), [live page](https://stellar.expert/explorer/testnet/contract/CBVUQ7CDI32FRXUN3A54LN4SPZG7WPC5GGXCFS26T4J3SHU33JHDE4HU). Contract created 12 September 2026.
- All 13 Testnet transactions from this run: [`transactions.csv`](transactions.csv). Each was found on Horizon as successful, at the ledger number the app stored.
- Lock refused by the contract itself: [`terminal/prove-lock.txt`](terminal/prove-lock.txt) (simulation, nothing submitted).
- Tests: [contract, 23 passed](terminal/contract-tests.txt); [unit, 41 passed and 20 skipped because they need `.env.local` values](terminal/unit-tests.txt); [live Testnet acceptance, 9 passed](terminal/live-acceptance-tests.txt).
- Deposit split by the contract: [screenshot](screenshots/14-explorer-auto-allocation.png). 2000000 is KES 20,000.00 in; 4800000 is the Laptop Pot's new balance, KES 48,000.00.

## Deliverable 2: savings dashboard

- Video: [`video/A-dashboard-demo.mp4`](video/A-dashboard-demo.mp4) (2:22).
- Live demo link: none yet. Nothing is hosted.

| Capability | Screenshot |
|---|---|
| New account | [00](screenshots/00-new-account.png) |
| Total savings and Pots | [01](screenshots/01-dashboard.png) |
| Create, name and choose a Pot type | [02](screenshots/02-create-pot.png) |
| Fund a Pot | [03](screenshots/03-funding-confirmation.png) |
| Flexible Pot | [03b](screenshots/03b-flexible-pot.png) |
| Target, with progress | [04](screenshots/04-target-progress.png) |
| Locked Pot and unlock date | [05](screenshots/05-locked-pot.png) |
| Withdraw | [08](screenshots/08-withdrawal.png), [balance after](screenshots/08b-after-withdrawal.png) |
| Activity | [10](screenshots/10-activity.png) |

## Deliverable 3: end-to-end demo

Video: [`video/B-end-to-end-demo.mp4`](video/B-end-to-end-demo.mp4) (4:03). Architecture: [`../architecture.md`](../architecture.md).

| SOW requirement | Evidence |
|---|---|
| Flexible, Target and Locked Pots, all funded | [01](screenshots/01-dashboard.png), transactions 1 to 9 |
| 10% rule switched on | [06](screenshots/06-rule.png), [06b](screenshots/06b-rule-active.png), transaction 10 |
| Rule applied: KES 18,000 and KES 2,000 | [07](screenshots/07-autopilot-split.png), [07b](screenshots/07b-auto-allocation.png), transaction 12 |
| Target progress updates, 20% to 32% | [before](screenshots/04-target-progress.png), [after](screenshots/07c-target-updated.png) |
| Dashboard after the rule ran | [07d](screenshots/07d-dashboard-after-rule.png) |
| Permitted withdrawal | [08](screenshots/08-withdrawal.png), transaction 13 |
| Locked Pot refuses an early withdrawal | [09](screenshots/09-blocked-withdrawal.png), [09b](screenshots/09b-blocked-receipt.png), [contract refusal](terminal/prove-lock.txt) |
| Verify on Stellar | [11](screenshots/11-receipt-verified.png), [12](screenshots/12-explorer-in-app.png) |

The refused attempt shows KES 1 because choosing a Locked Pot makes the app attempt a KES 1 withdrawal. A Locked Pot opening is not filmed: the shortest lock the app offers is 42 days. The contract test `locked_pot_withdraws_at_unlock_boundary` covers it.
