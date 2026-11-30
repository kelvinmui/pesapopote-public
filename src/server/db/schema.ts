import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  check,
  customType,
  date,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

const bytea = customType<{ data: Buffer }>({
  dataType() {
    return "bytea";
  },
});

export const potType = pgEnum("pot_type", ["FLEXIBLE", "TARGET", "LOCKED"]);
export const potStatus = pgEnum("pot_status", ["ACTIVE", "ARCHIVED"]);
export const ruleType = pgEnum("rule_type", ["PERCENTAGE", "FIXED"]);
export const walletTrustlineStatus = pgEnum("wallet_trustline_status", [
  "PENDING",
  "ACTIVE",
  "FAILED",
]);
export const transactionStatus = pgEnum("transaction_status", [
  "CREATED",
  "SUBMITTED",
  "SUCCESS",
  "FAILED",
  "UNKNOWN",
]);
export const activityStatus = pgEnum("activity_status", [
  "PENDING",
  "COMPLETED",
  "FAILED",
]);
export const activityType = pgEnum("activity_type", [
  "POT_CREATED",
  "DEPOSIT",
  "WITHDRAWAL",
  "AUTO_ALLOCATION",
  "WITHDRAWAL_BLOCKED",
  "POT_UNLOCKED",
  "RULE_CREATED",
  "RULE_DISABLED",
  "TOP_UP",
  "CASH_OUT",
  "PAYDAY_DEPOSIT",
]);

const timestamps = {
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
};

export const users = pgTable("users", {
  id: uuid("id").defaultRandom().primaryKey(),
  phoneE164: text("phone_e164").notNull().unique(),
  firstName: text("first_name").notNull(),
  lastName: text("last_name"),
  ...timestamps,
});

export const stellarWallets = pgTable(
  "stellar_wallets",
  {
    userId: uuid("user_id")
      .primaryKey()
      .references(() => users.id, { onDelete: "cascade" }),
    publicKey: text("public_key").notNull().unique(),
    encryptedSecret: bytea("encrypted_secret").notNull(),
    encryptionKeyVersion: integer("encryption_key_version").notNull(),
    trustlineStatus: walletTrustlineStatus("trustline_status")
      .default("PENDING")
      .notNull(),
    demoFundedAt: timestamp("demo_funded_at", { withTimezone: true }),
    ...timestamps,
  },
  (table) => [
    check(
      "stellar_wallets_key_version_positive",
      sql`${table.encryptionKeyVersion} > 0`,
    ),
  ],
);

export const pots = pgTable(
  "pots",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    chainKey: bytea("chain_key").notNull().unique(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    type: potType("type").notNull(),
    targetAmountMinor: bigint("target_amount_minor", { mode: "bigint" }),
    targetDate: date("target_date"),
    unlockAt: timestamp("unlock_at", { withTimezone: true }),
    cachedBalanceMinor: bigint("cached_balance_minor", { mode: "bigint" })
      .default(sql`0`)
      .notNull(),
    lastConfirmedLedger: bigint("last_confirmed_ledger", { mode: "bigint" }),
    status: potStatus("status").default("ACTIVE").notNull(),
    creationTransactionId: uuid("creation_transaction_id"),
    ...timestamps,
  },
  (table) => [
    index("pots_user_id_idx").on(table.userId),
    check("pots_name_not_blank", sql`length(trim(${table.name})) > 0`),
    check(
      "pots_balance_non_negative",
      sql`${table.cachedBalanceMinor} >= 0`,
    ),
    check(
      "pots_valid_shape",
      sql`(
        (${table.type} = 'FLEXIBLE' AND ${table.targetAmountMinor} IS NULL AND ${table.unlockAt} IS NULL)
        OR (${table.type} = 'TARGET' AND ${table.targetAmountMinor} > 0 AND ${table.unlockAt} IS NULL)
        OR (${table.type} = 'LOCKED' AND ${table.unlockAt} IS NOT NULL AND (${table.targetAmountMinor} IS NULL OR ${table.targetAmountMinor} > 0))
      )`,
    ),
  ],
);

export const blockchainTransactions = pgTable(
  "blockchain_transactions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    operationId: uuid("operation_id").notNull().unique(),
    idempotencyKey: text("idempotency_key").notNull().unique(),
    requestJson: jsonb("request_json").notNull().default(sql`'{}'::jsonb`),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    potId: uuid("pot_id").references(() => pots.id, { onDelete: "set null" }),
    method: text("method").notNull(),
    transactionHash: text("transaction_hash").unique(),
    contractId: text("contract_id").notNull(),
    network: text("network").default("TESTNET").notNull(),
    status: transactionStatus("status").default("CREATED").notNull(),
    ledgerSequence: bigint("ledger_sequence", { mode: "bigint" }),
    errorCode: text("error_code"),
    submittedAt: timestamp("submitted_at", { withTimezone: true }),
    confirmedAt: timestamp("confirmed_at", { withTimezone: true }),
    ...timestamps,
  },
  (table) => [
    index("blockchain_transactions_user_id_idx").on(table.userId),
    index("blockchain_transactions_status_idx").on(table.status),
    check("blockchain_transactions_testnet_only", sql`${table.network} = 'TESTNET'`),
  ],
);

export const savingsRules = pgTable(
  "savings_rules",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    type: ruleType("type").notNull(),
    destinationPotId: uuid("destination_pot_id")
      .notNull()
      .references(() => pots.id, { onDelete: "cascade" }),
    percentageBps: integer("percentage_bps"),
    fixedAmountMinor: bigint("fixed_amount_minor", { mode: "bigint" }),
    // FIXED rules are payday rules: `fixedAmountMinor` moves from the wallet
    // to the pot on `dayOfMonth` (Africa/Nairobi). `lastRunMonth` ("YYYY-MM")
    // is the scheduler's claim so a rule never deposits twice in one month.
    dayOfMonth: integer("day_of_month"),
    lastRunMonth: text("last_run_month"),
    active: boolean("active").default(true).notNull(),
    chainTransactionId: uuid("chain_transaction_id").references(
      () => blockchainTransactions.id,
      { onDelete: "restrict" },
    ),
    ...timestamps,
  },
  (table) => [
    index("savings_rules_user_id_idx").on(table.userId),
    uniqueIndex("savings_rules_one_active_percentage_per_user_idx")
      .on(table.userId)
      .where(sql`${table.active} = true AND ${table.type} = 'PERCENTAGE'`),
    check(
      "savings_rules_valid_shape",
      sql`(
        (${table.type} = 'PERCENTAGE' AND ${table.percentageBps} BETWEEN 1 AND 10000 AND ${table.fixedAmountMinor} IS NULL AND ${table.dayOfMonth} IS NULL)
        OR (${table.type} = 'FIXED' AND ${table.fixedAmountMinor} > 0 AND ${table.percentageBps} IS NULL AND ${table.dayOfMonth} BETWEEN 1 AND 28)
      )`,
    ),
  ],
);

export const activities = pgTable(
  "activities",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    potId: uuid("pot_id").references(() => pots.id, { onDelete: "set null" }),
    relatedPotId: uuid("related_pot_id").references(() => pots.id, {
      onDelete: "set null",
    }),
    type: activityType("type").notNull(),
    amountMinor: bigint("amount_minor", { mode: "bigint" }),
    status: activityStatus("status").notNull(),
    blockchainTransactionId: uuid("blockchain_transaction_id").references(
      () => blockchainTransactions.id,
      { onDelete: "set null" },
    ),
    occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("activities_user_occurred_at_idx").on(
      table.userId,
      table.occurredAt,
    ),
    check(
      "activities_amount_non_negative",
      sql`${table.amountMinor} IS NULL OR ${table.amountMinor} >= 0`,
    ),
  ],
);
