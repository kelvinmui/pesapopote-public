ALTER TYPE "public"."activity_type" ADD VALUE 'PAYDAY_DEPOSIT';--> statement-breakpoint
ALTER TABLE "savings_rules" DROP CONSTRAINT "savings_rules_valid_shape";--> statement-breakpoint
DROP INDEX "savings_rules_one_active_per_user_idx";--> statement-breakpoint
ALTER TABLE "savings_rules" ADD COLUMN "day_of_month" integer;--> statement-breakpoint
ALTER TABLE "savings_rules" ADD COLUMN "last_run_month" text;--> statement-breakpoint
CREATE UNIQUE INDEX "savings_rules_one_active_percentage_per_user_idx" ON "savings_rules" USING btree ("user_id") WHERE "savings_rules"."active" = true AND "savings_rules"."type" = 'PERCENTAGE';--> statement-breakpoint
ALTER TABLE "savings_rules" ADD CONSTRAINT "savings_rules_valid_shape" CHECK ((
        ("savings_rules"."type" = 'PERCENTAGE' AND "savings_rules"."percentage_bps" BETWEEN 1 AND 10000 AND "savings_rules"."fixed_amount_minor" IS NULL AND "savings_rules"."day_of_month" IS NULL)
        OR ("savings_rules"."type" = 'FIXED' AND "savings_rules"."fixed_amount_minor" > 0 AND "savings_rules"."percentage_bps" IS NULL AND "savings_rules"."day_of_month" BETWEEN 1 AND 28)
      ));