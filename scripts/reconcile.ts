process.loadEnvFile(".env.local");

export {};

const { reconcilePendingOperations } = await import("../src/server/stellar/transactions.js");
const { closeDatabase } = await import("../src/server/db/client.js");

/**
 * Finish interrupted Stellar submissions (architecture §8).
 *
 * Re-checks SUBMITTED/UNKNOWN operations against Testnet, replays stored
 * projections for confirmed ones, and expires stale CREATED rows.
 *
 * Usage: pnpm reconcile
 */

try {
  if (!process.env.DATABASE_URL) {
    throw new Error("DATABASE_URL is required.");
  }
  const summary = await reconcilePendingOperations();
  process.stdout.write(`reconcile: ${JSON.stringify(summary)}\n`);
  await closeDatabase();
} catch (error) {
  const message = error instanceof Error ? error.message : String(error);
  process.stderr.write(`reconcile failed: ${message}\n`);
  try {
    await closeDatabase();
  } catch {
    // ignore cleanup errors
  }
  process.exit(1);
}
