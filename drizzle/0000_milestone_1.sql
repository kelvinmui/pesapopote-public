CREATE TYPE "public"."activity_status" AS ENUM('PENDING', 'COMPLETED', 'FAILED');--> statement-breakpoint
CREATE TYPE "public"."activity_type" AS ENUM('POT_CREATED', 'DEPOSIT', 'WITHDRAWAL', 'AUTO_ALLOCATION', 'WITHDRAWAL_BLOCKED', 'POT_UNLOCKED', 'RULE_CREATED', 'RULE_DISABLED');--> statement-breakpoint
CREATE TYPE "public"."pot_status" AS ENUM('ACTIVE', 'ARCHIVED');--> statement-breakpoint
CREATE TYPE "public"."pot_type" AS ENUM('FLEXIBLE', 'TARGET', 'LOCKED');--> statement-breakpoint
CREATE TYPE "public"."rule_type" AS ENUM('PERCENTAGE', 'FIXED');--> statement-breakpoint
CREATE TYPE "public"."transaction_status" AS ENUM('CREATED', 'SUBMITTED', 'SUCCESS', 'FAILED', 'UNKNOWN');--> statement-breakpoint
CREATE TYPE "public"."wallet_trustline_status" AS ENUM('PENDING', 'ACTIVE', 'FAILED');--> statement-breakpoint
CREATE TABLE "activities" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"pot_id" uuid,
	"related_pot_id" uuid,
	"type" "activity_type" NOT NULL,
	"amount_minor" bigint,
	"status" "activity_status" NOT NULL,
	"blockchain_transaction_id" uuid,
	"occurred_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "activities_amount_non_negative" CHECK ("activities"."amount_minor" IS NULL OR "activities"."amount_minor" >= 0)
);
--> statement-breakpoint
CREATE TABLE "blockchain_transactions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"operation_id" uuid NOT NULL,
	"idempotency_key" text NOT NULL,
	"user_id" uuid NOT NULL,
	"pot_id" uuid,
	"method" text NOT NULL,
	"transaction_hash" text,
	"contract_id" text NOT NULL,
	"network" text DEFAULT 'TESTNET' NOT NULL,
	"status" "transaction_status" DEFAULT 'CREATED' NOT NULL,
	"ledger_sequence" bigint,
	"error_code" text,
	"submitted_at" timestamp with time zone,
	"confirmed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "blockchain_transactions_operation_id_unique" UNIQUE("operation_id"),
	CONSTRAINT "blockchain_transactions_idempotency_key_unique" UNIQUE("idempotency_key"),
	CONSTRAINT "blockchain_transactions_transaction_hash_unique" UNIQUE("transaction_hash"),
	CONSTRAINT "blockchain_transactions_testnet_only" CHECK ("blockchain_transactions"."network" = 'TESTNET')
);
--> statement-breakpoint
CREATE TABLE "pots" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"chain_key" "bytea" NOT NULL,
	"user_id" uuid NOT NULL,
	"name" text NOT NULL,
	"type" "pot_type" NOT NULL,
	"target_amount_minor" bigint,
	"target_date" date,
	"unlock_at" timestamp with time zone,
	"cached_balance_minor" bigint DEFAULT 0 NOT NULL,
	"last_confirmed_ledger" bigint,
	"status" "pot_status" DEFAULT 'ACTIVE' NOT NULL,
	"creation_transaction_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "pots_chain_key_unique" UNIQUE("chain_key"),
	CONSTRAINT "pots_name_not_blank" CHECK (length(trim("pots"."name")) > 0),
	CONSTRAINT "pots_balance_non_negative" CHECK ("pots"."cached_balance_minor" >= 0),
	CONSTRAINT "pots_valid_shape" CHECK ((
        ("pots"."type" = 'FLEXIBLE' AND "pots"."target_amount_minor" IS NULL AND "pots"."unlock_at" IS NULL)
        OR ("pots"."type" = 'TARGET' AND "pots"."target_amount_minor" > 0 AND "pots"."unlock_at" IS NULL)
        OR ("pots"."type" = 'LOCKED' AND "pots"."unlock_at" IS NOT NULL AND ("pots"."target_amount_minor" IS NULL OR "pots"."target_amount_minor" > 0))
      ))
);
--> statement-breakpoint
CREATE TABLE "savings_rules" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"type" "rule_type" NOT NULL,
	"destination_pot_id" uuid NOT NULL,
	"percentage_bps" integer,
	"fixed_amount_minor" bigint,
	"active" boolean DEFAULT true NOT NULL,
	"chain_transaction_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "savings_rules_valid_shape" CHECK ((
        ("savings_rules"."type" = 'PERCENTAGE' AND "savings_rules"."percentage_bps" BETWEEN 1 AND 10000 AND "savings_rules"."fixed_amount_minor" IS NULL)
        OR ("savings_rules"."type" = 'FIXED' AND "savings_rules"."fixed_amount_minor" > 0 AND "savings_rules"."percentage_bps" IS NULL)
      ))
);
--> statement-breakpoint
CREATE TABLE "stellar_wallets" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"public_key" text NOT NULL,
	"encrypted_secret" "bytea" NOT NULL,
	"encryption_key_version" integer NOT NULL,
	"trustline_status" "wallet_trustline_status" DEFAULT 'PENDING' NOT NULL,
	"demo_funded_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "stellar_wallets_public_key_unique" UNIQUE("public_key"),
	CONSTRAINT "stellar_wallets_key_version_positive" CHECK ("stellar_wallets"."encryption_key_version" > 0)
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"phone_e164" text NOT NULL,
	"first_name" text NOT NULL,
	"last_name" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_phone_e164_unique" UNIQUE("phone_e164")
);
--> statement-breakpoint
ALTER TABLE "activities" ADD CONSTRAINT "activities_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "activities" ADD CONSTRAINT "activities_pot_id_pots_id_fk" FOREIGN KEY ("pot_id") REFERENCES "public"."pots"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "activities" ADD CONSTRAINT "activities_related_pot_id_pots_id_fk" FOREIGN KEY ("related_pot_id") REFERENCES "public"."pots"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "activities" ADD CONSTRAINT "activities_blockchain_transaction_id_blockchain_transactions_id_fk" FOREIGN KEY ("blockchain_transaction_id") REFERENCES "public"."blockchain_transactions"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "blockchain_transactions" ADD CONSTRAINT "blockchain_transactions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "blockchain_transactions" ADD CONSTRAINT "blockchain_transactions_pot_id_pots_id_fk" FOREIGN KEY ("pot_id") REFERENCES "public"."pots"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pots" ADD CONSTRAINT "pots_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "savings_rules" ADD CONSTRAINT "savings_rules_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "savings_rules" ADD CONSTRAINT "savings_rules_destination_pot_id_pots_id_fk" FOREIGN KEY ("destination_pot_id") REFERENCES "public"."pots"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "savings_rules" ADD CONSTRAINT "savings_rules_chain_transaction_id_blockchain_transactions_id_fk" FOREIGN KEY ("chain_transaction_id") REFERENCES "public"."blockchain_transactions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stellar_wallets" ADD CONSTRAINT "stellar_wallets_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "activities_user_occurred_at_idx" ON "activities" USING btree ("user_id","occurred_at");--> statement-breakpoint
CREATE INDEX "blockchain_transactions_user_id_idx" ON "blockchain_transactions" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "blockchain_transactions_status_idx" ON "blockchain_transactions" USING btree ("status");--> statement-breakpoint
CREATE INDEX "pots_user_id_idx" ON "pots" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "savings_rules_user_id_idx" ON "savings_rules" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "savings_rules_one_active_per_user_idx" ON "savings_rules" USING btree ("user_id") WHERE "savings_rules"."active" = true;