# Pesapopote MVP — Product Specification

**Version:** 1.0  
**Market:** Kenya  
**Platform:** Native Mobile Application (React Native, iOS + Android)  
**Blockchain:** Stellar  
**Environment:** Stellar Testnet  
**MVP Purpose:** Instawards 30-Day Build

---

# 1. Product Overview

## 1.1 What is Pesapopote?

Pesapopote is a blockchain-powered programmable savings application built for the Kenyan market.

It helps users organize their savings into goal-based accounts called **Pots**.

Unlike a traditional savings wallet where users simply deposit and withdraw money, Pesapopote allows users to define rules around their savings.

Examples:

- Save KES 150,000 toward a laptop.
- Lock school-fee savings until January.
- Keep an emergency fund accessible at all times.
- Automatically allocate 10% of qualifying deposits into an Emergency Pot.

The core idea is:

> **Tell your money what to do.**

Pesapopote uses Stellar and programmable blockchain infrastructure underneath while presenting users with a simple consumer-fintech experience.

Users should not need to understand blockchain to use Pesapopote.

---

# 2. Product Vision

Pesapopote should eventually become a programmable money-management platform where Kenyan users can create rules controlling how their money is saved, protected, allocated, and eventually invested.

The long-term product may support:

- M-Pesa deposits and withdrawals;
- KES savings;
- Dollar savings;
- automatic savings;
- salary/income allocation;
- advanced savings rules;
- group savings;
- interest/yield products where appropriate;
- financial insights;
- personal financial automation.

These are future capabilities.

The MVP is intentionally much smaller.

---

# 3. MVP Goal

The MVP exists to prove one hypothesis:

> **Can Pesapopote provide a simple programmable savings experience using Stellar without requiring the user to interact with blockchain complexity?**

The MVP must demonstrate the complete journey:

**Create Account → Create Pot → Configure Pot → Fund Pot → Track Progress → Execute Savings Rule → Enforce Pot Conditions → Withdraw → View Activity → Verify on Stellar**

---

# 4. Target User

## Primary MVP User

A Kenyan adult who wants a better way to save toward specific goals.

Examples include:

- salaried workers;
- freelancers;
- gig workers;
- creators;
- small-business owners;
- young professionals;
- university students with income.

The MVP does not need to optimize separately for each segment.

---

# 5. User Problem

People commonly save toward specific outcomes:

- rent;
- school fees;
- emergency funds;
- electronics;
- travel;
- vehicles;
- business expenses;
- home expenses.

However, saving often requires repeatedly making manual decisions:

"How much should I save?"

"Where should I put it?"

"How much have I saved?"

"Can I afford to withdraw this?"

"Am I on track?"

Users may also spend money they originally intended to save.

Pesapopote addresses this by separating money according to **purpose and rules**.

---

# 6. Core Product Concepts

There are four core concepts in the MVP:

1. **Pots**
2. **Goals**
3. **Locks**
4. **Savings Rules**

---

# 7. Pots

A Pot is a dedicated savings container belonging to a user.

Every Pot has:

- owner;
- name;
- type;
- balance;
- status;
- creation date.

Depending on the Pot type, it may also have:

- target amount;
- target date;
- unlock date.

Example:

**Laptop**

Target Pot

KES 47,500

Goal: KES 150,000

32% complete

---

# 8. Pot Types

The MVP supports exactly three Pot types.

---

## 8.1 Flexible Pot

### Purpose

General-purpose savings where the user wants full access to their money.

Example:

**Emergency Fund**

KES 32,000

### User can:

- create the Pot;
- add money;
- withdraw money;
- view balance;
- view activity.

### Required fields

Pot name.

### Optional fields

None required for MVP.

### Withdrawal behaviour

Withdrawal allowed at any time provided:

- user owns the Pot;
- amount is valid;
- sufficient balance exists.

---

# 9. Target Pot

### Purpose

Savings toward a defined financial goal.

Example:

**Laptop**

KES 47,500 / KES 150,000

32% complete.

### Required fields

- Pot name;
- target amount.

### Optional fields

- target date.

### Calculations

The system must calculate:

**Amount remaining**

Target - Current Balance

Example:

KES 150,000 - KES 47,500

=

KES 102,500 remaining.

**Progress**

Current Balance / Target × 100

Example:

47,500 / 150,000

=

31.67%

Display:

**32%**

### Target completion

When:

balance >= target

show:

**Goal reached 🎉**

The Pot should remain usable.

### Withdrawal

Target Pots are not locked.

The user can withdraw money during MVP.

The UI may warn:

"Withdrawing will move you further away from your goal."

But withdrawal remains permitted.

---

# 10. Locked Pot

### Purpose

Help users protect savings from premature withdrawal.

Example:

**School Fees**

KES 84,000

🔒 Locked until 5 January 2027.

### Required fields

- Pot name;
- unlock date.

### Optional

- target amount.

### Behaviour

Before unlock date:

withdrawal prohibited.

After unlock date:

withdrawal permitted.

### Critical security requirement

The lock MUST NOT exist only in the frontend.

This must fail:

User → Direct API → Withdraw

And this must fail where applicable:

User → Direct contract invocation → Withdraw before unlock

The trusted backend/blockchain layer must enforce the restriction.

### Error message

Display:

**Your School Fees Pot is locked until 5 January 2027.**

---

# 11. Programmable Savings Rules

Programmable savings is the signature Pesapopote feature.

The MVP must implement at least:

## Percentage Allocation Rule

Example:

> Whenever I add money, save 10% into my Emergency Fund.

Rule:

**Trigger**

Qualifying internal funding event.

**Allocation**

10%

**Destination**

Emergency Fund.

Example:

Funding event:

KES 20,000

Rule:

10%

Allocation:

KES 2,000.

The activity system should record:

**KES 2,000 automatically allocated to Emergency Fund.**

---

# 12. Fixed Allocation Rule

Implement if reasonably achievable during the MVP.

Example:

> Whenever I add money, save KES 2,000 into Laptop.

The architecture should support this even if Percentage Allocation is the only rule demonstrated for Instawards.

---

# 13. Rule Management

User should be able to view:

**Savings Rules**

Example:

Save 10% of deposits

→ Emergency Fund

**Active**

User should be able to:

- create a rule;
- activate/deactivate a rule;
- view destination Pot.

Rule editing can remain basic.

---

# 14. Currency

Primary display currency:

**KES**

Formatting:

KES 1,000

KES 25,500

KES 1,250,000

Do not use floating-point arithmetic for money.

Internally represent money using safe integer minor units or another appropriate precise representation.

---

# 15. MVP Asset Disclaimer

The MVP does NOT process real KES.

It operates using Stellar testnet assets.

The UI represents the intended KES savings experience for demonstration purposes.

The application must not imply that the MVP test asset represents regulated, redeemable KES.

Production KES settlement and M-Pesa infrastructure are future work.

---

# 16. Blockchain Philosophy

Blockchain is infrastructure, not the product interface.

The user should interact with:

**Add Money**

not:

"Submit Blockchain Transaction."

The user should interact with:

**Withdraw**

not:

"Invoke Soroban Contract."

The user should see:

**Activity**

not:

"Ledger Events."

---

# 17. Technical Blockchain Information

Blockchain information should be available for transparency and Instawards verification.

A transaction detail view can display:

- transaction status;
- transaction hash;
- Stellar network;
- timestamp;
- contract identifier where relevant;
- link/reference suitable for blockchain verification.

This should be secondary information.

---

# 18. Authentication

MVP authentication should be simple.

Preferred experience:

**Phone Number → Verification → Account**

Production SMS OTP is not required.

A development OTP or suitable authentication provider can be used.

A user must only access their own Pots and rules.

---

# 19. Landing Page

The landing page should communicate Pesapopote immediately.

## Hero

**Pesapopote**

### Save smarter. Automatically.

Create savings Pots for your goals and let Pesapopote help you stay on track.

Primary CTA:

**Get Started**

Secondary information can explain:

- Goal-based saving
- Locked savings
- Automatic savings

Avoid technical blockchain marketing on the primary hero.

---

# 20. Onboarding

Keep onboarding short.

### Screen 1

Phone number.

### Screen 2

Verification.

### Screen 3

Basic profile.

Possible fields:

- first name;
- last name optional.

Then:

**Start Saving**

No long financial questionnaire is required.

---

# 21. Empty Dashboard

For a new user:

**Good morning, Mary**

### TOTAL SAVINGS

KES 0

### YOUR POTS

You haven't created a Pot yet.

Create your first Pot and start working toward something that matters.

**Create Pot**

---

# 22. Active Dashboard

For an existing user:

**Good morning, Mary**

### TOTAL SAVINGS

**KES 126,500**

### YOUR POTS

**Emergency Fund**

Flexible

KES 32,000

---

**Laptop**

Target

KES 47,500 / KES 150,000

32%

---

**School Fees**

Locked

KES 47,000

🔒 Until 5 January

### QUICK ACTION

**+ Create Pot**

---

# 23. Navigation

Mobile navigation should contain:

**Home**

**Pots**

**Activity**

**Profile**

A prominent Create Pot action should be easily accessible.

---

# 24. Create Pot Flow

Creating a Pot should be a short guided process.

## Screen 1 — Purpose

Question:

**What are you saving for?**

Options:

- Emergency
- Rent
- School Fees
- Travel
- Gadget
- Car
- Home
- Business
- Just Save
- Custom

Selecting a category can suggest a Pot name.

User can change the name.

---

# 25. Select Pot Type

Question:

**How do you want to save?**

### Flexible

Save and withdraw whenever you want.

### Target

Set an amount you're working toward.

### Locked

Keep your savings untouched until a date.

---

# 26. Configure Flexible Pot

Fields:

**Pot Name**

Example:

Emergency Fund

CTA:

**Continue**

---

# 27. Configure Target Pot

Fields:

**Pot Name**

**Target Amount**

Optional:

**Target Date**

Example:

Laptop

KES 150,000

15 March 2027

---

# 28. Configure Locked Pot

Fields:

**Pot Name**

**Unlock Date**

Optional:

**Target Amount**

Unlock date must be in the future.

---

# 29. Pot Review

Before creation show:

**Review your Pot**

Laptop

Target Pot

Goal

KES 150,000

Target Date

15 March 2027

CTA:

**Create Pot**

---

# 30. Creation Success

After successful creation:

**Your Laptop Pot is ready. 🎯**

CTA:

**Add Money**

Secondary:

**View Pot**

---

# 31. Pot Detail — Flexible

Example:

**Emergency Fund**

FLEXIBLE POT

### KES 32,000

Buttons:

**Add Money**

**Withdraw**

Then:

### Recent Activity

KES 5,000 added

KES 2,000 added

KES 1,000 withdrawn.

---

# 32. Pot Detail — Target

Example:

**Laptop**

TARGET POT

### KES 47,500

of KES 150,000

**32% saved**

Progress bar.

Remaining:

KES 102,500

Target:

15 March 2027

If feasible:

Recommended pace:

KES X/week

Buttons:

**Add Money**

**Withdraw**

---

# 33. Pot Detail — Locked

Example:

**School Fees**

LOCKED POT

### KES 47,000

🔒 **Locked**

Available:

5 January 2027

Primary button:

**Add Money**

Withdrawal button:

Disabled before unlock.

Label:

**Available 5 Jan**

After unlock, enable:

**Withdraw**

---

# 34. Add Money

User selects:

**Add Money**

Screen:

### Add money to Laptop

Amount

KES [________]

Funding method:

**Stellar Test Wallet**

Development/Testnet

CTA:

**Continue**

Review:

You're adding:

KES 5,000

To:

Laptop

CTA:

**Confirm**

---

# 35. Funding States

During operation:

**Adding money...**

Then:

**KES 5,000 added successfully.**

If failed:

**We couldn't add your money. Please try again.**

Do not silently fail.

---

# 36. Withdrawal

User selects:

**Withdraw**

Screen:

Available:

KES 32,000

Amount:

KES [________]

CTA:

**Continue**

Review:

Withdraw

KES 5,000

From

Emergency Fund

CTA:

**Confirm Withdrawal**

---

# 37. Withdrawal Validation

Reject:

- zero;
- negative amount;
- malformed amount;
- amount greater than balance;
- unauthorized Pot;
- Locked Pot before unlock.

---

# 38. Withdrawal Success

Display:

**Withdrawal successful**

KES 5,000 withdrawn from Emergency Fund.

Update balance and activity immediately after confirmed completion.

---

# 39. Locked Withdrawal Attempt

If a withdrawal is attempted before unlock:

**Your savings are still locked 🔒**

Your School Fees Pot is locked until 5 January 2027.

No withdrawal should occur.

---

# 40. Savings Rules Page

Page heading:

**Savings Rules**

Description:

Automate how you save.

Example rule:

### Save 10% automatically

Whenever you add money

10%

→ Emergency Fund

**Active**

CTA:

**Create Rule**

---

# 41. Create Savings Rule

Question:

**How should Pesapopote save automatically?**

Options:

### Percentage

Save a percentage.

### Fixed Amount

Save the same amount.

For percentage:

**Percentage**

[10] %

**Save into**

[Emergency Fund]

CTA:

**Continue**

Review:

Whenever you add money, Pesapopote will allocate:

**10%**

to:

**Emergency Fund**

CTA:

**Activate Rule**

---

# 42. Activity Page

Show chronological activity across all Pots.

Example:

### Today

**KES 5,000 added**

Laptop

10:42 AM

---

**KES 2,000 automatically saved**

Emergency Fund

9:15 AM

---

### Yesterday

**KES 1,500 withdrawn**

Emergency Fund

4:32 PM

---

**Laptop Pot created**

Each blockchain-backed activity can have:

**View Details**

---

# 43. Transaction Details

Example:

**Transaction Details**

Type:

Deposit

Amount:

KES 5,000 equivalent

Pot:

Laptop

Status:

Completed

Network:

Stellar Testnet

Transaction:

ABC...XYZ

Timestamp:

10 August 2026, 10:42 AM

Optional:

**View on Stellar**

This page exists primarily for transparency and demonstration.

---

# 44. Profile

MVP Profile should contain:

- user name;
- phone number;
- settings;
- development/testnet notice;
- sign out.

No complicated financial profile is required.

---

# 45. Notifications

Full push notifications are out of scope.

In-app success/error notifications are required.

Examples:

**Pot created successfully.**

**KES 5,000 added to Laptop.**

**Your withdrawal is complete.**

**Automatic savings rule executed.**

---

# 46. Core Data Entities

The application requires at minimum:

## User

- id
- firstName
- phone
- createdAt
- updatedAt

## Pot

- id
- userId
- name
- type
- targetAmount
- targetDate
- unlockTimestamp
- status
- blockchainReference
- createdAt
- updatedAt

## SavingsRule

- id
- userId
- ruleType
- destinationPotId
- percentage
- fixedAmount
- active
- createdAt
- updatedAt

## Activity

- id
- userId
- potId
- type
- amount
- status
- blockchainTransactionId
- createdAt

## BlockchainTransaction

- id
- userId
- potId
- transactionHash
- contractId
- network
- status
- createdAt

Exact implementation can vary where justified.

---

# 47. Pot Statuses

Support sensible statuses such as:

ACTIVE

LOCKED

COMPLETED

ARCHIVED

Not all statuses require extensive UI during MVP.

---

# 48. Activity Types

Potential activity types:

POT_CREATED

DEPOSIT

WITHDRAWAL

AUTO_ALLOCATION

WITHDRAWAL_BLOCKED

POT_UNLOCKED

RULE_CREATED

RULE_DISABLED

---

# 49. Financial Calculations

All financial calculations must use precise arithmetic.

Never store:

1500.50

as an unsafe floating-point number.

Use:

minor units

or a safe decimal representation.

Percent allocation must use deterministic rounding.

Document rounding behaviour.

---

# 50. Security Requirements

Every protected action must verify the authenticated user.

A user cannot:

- view another user's private Pot;
- modify another user's Pot;
- withdraw another user's funds;
- create rules for another user's Pot;
- view another user's private activity.

Locked Pot restrictions must exist below the UI.

Secrets must never be committed.

---

# 51. Stellar Requirements

The MVP must use Stellar testnet.

The implementation must produce verifiable Stellar evidence for core operations.

Soroban should be used where programmable enforcement is appropriate.

At minimum, Locked Pot logic must have meaningful programmatic enforcement.

Smart-contract authorization must prevent unauthorized withdrawal.

---

# 52. MVP Demo Scenario

The final demo should use a sample user.

Example:

**Mary**

Starting dashboard:

Emergency Fund

KES 32,000

Laptop

KES 47,500 / KES 150,000

School Fees

KES 47,000

Locked.

---

# 53. Acceptance Scenario — Flexible

Mary creates:

**Holiday**

Flexible Pot.

Mary adds:

KES 10,000 equivalent test value.

Balance:

KES 10,000.

Mary withdraws:

KES 2,000.

Balance:

KES 8,000.

PASS if the complete flow works and relevant Stellar activity is verifiable.

---

# 54. Acceptance Scenario — Target

Mary creates:

**New Laptop**

Target:

KES 150,000.

Mary adds:

KES 30,000.

Application displays:

KES 30,000 / KES 150,000.

20%.

PASS if balance and progress are correct.

---

# 55. Acceptance Scenario — Locked

Mary creates:

**School Fees 2027**

Unlock:

future date.

Mary adds funds.

Mary attempts withdrawal.

Contract/trusted infrastructure rejects withdrawal.

UI displays lock explanation.

PASS only if bypassing the frontend cannot bypass the restriction.

---

# 56. Acceptance Scenario — Programmable Savings

Mary has:

Emergency Fund.

Rule:

Allocate 10% of qualifying deposits to Emergency Fund.

Qualifying funding event:

KES 20,000.

Expected allocation:

KES 2,000.

Activity:

**KES 2,000 automatically saved to Emergency Fund.**

PASS if calculation, balance and activity are correct.

---

# 57. Acceptance Scenario — Stellar Verification

A reviewer opens Transaction Details.

Reviewer can identify:

- Stellar testnet;
- successful transaction;
- transaction identifier;
- contract information where relevant.

PASS if blockchain activity can independently be verified.

---

# 58. Performance Expectations

This is an MVP, not a high-scale production system.

However:

- navigation should feel responsive;
- loading states must exist;
- duplicate submission should be prevented;
- transaction processing should clearly communicate state;
- failed blockchain operations must not produce false successful balances.

---

# 59. Accessibility

Use:

- readable font sizes;
- sufficient contrast;
- labelled inputs;
- keyboard-accessible controls;
- clear errors;
- buttons with meaningful text.

Do not communicate financial state solely using colour.

---

# 60. Responsive Requirements

Primary design target:

Mobile (native phone).

Minimum width:

375pt.

Also support larger phones cleanly.

---

# 61. Product Tone

Pesapopote should sound:

- simple;
- supportive;
- confident;
- financially responsible;
- human.

Avoid:

- crypto jargon;
- exaggerated financial promises;
- guaranteed returns;
- speculative language.

---

# 62. Visual Direction

The product should resemble a polished consumer fintech application.

Use:

- clean surfaces;
- strong typography;
- clear financial numbers;
- progress indicators;
- simple iconography;
- generous spacing;
- restrained animation.

Avoid:

- candlestick charts;
- cryptocurrency logos everywhere;
- neon cyberpunk design;
- excessive gradients;
- casino-like visuals.

---

# 63. Explicitly Out of Scope

The MVP does NOT include:

- production M-Pesa;
- real KES deposits;
- real KES withdrawals;
- production custody;
- mainnet customer funds;
- cross-border remittance;
- crypto exchange;
- trading;
- Bitcoin investing;
- DeFi yield;
- lending;
- BNPL;
- credit scoring;
- debit cards;
- virtual cards;
- stocks;
- NFTs;
- Pesapopote token;
- DAO;
- social feed;
- group savings;
- referrals;
- complete regulatory infrastructure.

Do not add these features during MVP development.

---

# 64. Future Product Direction

After the MVP successfully validates programmable savings on Stellar, likely development areas include:

## Phase 2

M-Pesa integration.

KES funding and withdrawal rails.

Production wallet/account architecture.

KYC/AML.

Security hardening.

Kenyan user testing.

## Phase 3

Dollar Pots.

More programmable rules.

Recurring savings.

Income-triggered savings.

Savings recommendations.

## Later

Group Pots.

Yield-bearing products where appropriate.

Investments where appropriate.

Advanced financial automation.

These should NOT influence MVP scope beyond ensuring reasonable extensibility.

---

# 65. MVP Success Criteria

The MVP is successful when we can demonstrate:

1. A Kenyan-style savings interface.
2. User authentication.
3. Flexible Pots.
4. Target Pots.
5. Locked Pots.
6. Deposits using Stellar testnet infrastructure.
7. Withdrawals.
8. Locked withdrawal enforcement.
9. Target progress.
10. At least one programmable savings rule.
11. Activity history.
12. Verifiable Stellar activity.
13. Responsive mobile UX.
14. Automated tests for critical financial logic.
15. Clear technical documentation.

---

# 66. Instawards Deliverable Mapping

## Deliverable 1

**Stellar Programmable Pot Engine**

Demonstrated by:

- Pot creation;
- funding;
- withdrawal;
- balances;
- Target logic;
- Locked logic;
- programmable savings;
- Stellar testnet evidence.

## Deliverable 2

**Functional Pesapopote Savings Dashboard**

Demonstrated by:

- authentication;
- dashboard;
- Create Pot;
- Pot detail;
- Add Money;
- Withdraw;
- Savings Rules;
- Activity.

## Deliverable 3

**End-to-End Programmable Savings Demo**

Demonstrated through:

Create
→ Configure
→ Fund
→ Track
→ Automate
→ Enforce
→ Withdraw
→ Verify on Stellar.

---

# 67. Product North Star

When making an MVP product decision, use this question:

> **Does this help a Kenyan user create, automate, protect, or understand their savings?**

If not, it probably does not belong in this version of Pesapopote.

---

# 68. Final MVP Principle

Pesapopote should prove that blockchain can make savings programmable **without making saving feel like using crypto.**

The blockchain belongs underneath the experience.

The user's goals belong at the center of it.