process.loadEnvFile(".env.local");

export {};

const { randomBytes } = await import("node:crypto");
const sdk = await import("@stellar/stellar-sdk");
const { and, eq } = await import("drizzle-orm");
const { closeDatabase, getDatabase } = await import("../src/server/db/client.js");
const { pots, stellarWallets, users } = await import("../src/server/db/schema.js");
const { TESTNET_DEPLOYMENT } = await import("../src/server/stellar/testnet.js");
const { formatMinorUnitsKES } = await import("../src/domain/money.js");

/**
 * Locked Pot enforcement proof (spec §55, Testnet).
 *
 * Asks the deployed Pot Engine to withdraw from a Locked Pot directly,
 * bypassing the app and the API, and prints the contract's own answer.
 * Simulation only: nothing is signed or submitted, so no funds can move
 * whatever the outcome. Exits non-zero unless the contract rejects with
 * PotLocked (#13).
 *
 * Usage: pnpm prove:lock [phone]   (defaults to the demo user)
 */

const RPC_URL = process.env.STELLAR_RPC_URL ?? "https://soroban-testnet.stellar.org";
const phone = process.argv[2] ?? "+254712345678";
const out = (line: string) => process.stdout.write(`${line}\n`);

try {
  const [row] = await getDatabase()
    .select({ name: pots.name, chainKey: pots.chainKey, owner: stellarWallets.publicKey })
    .from(pots)
    .innerJoin(users, eq(users.id, pots.userId))
    .innerJoin(stellarWallets, eq(stellarWallets.userId, pots.userId))
    .where(and(eq(users.phoneE164, phone), eq(pots.type, "LOCKED"), eq(pots.status, "ACTIVE")))
    .limit(1);
  if (!row) {
    throw new Error(`No active Locked Pot for ${phone}.`);
  }

  const server = new sdk.rpc.Server(RPC_URL);
  const engine = new sdk.Contract(TESTNET_DEPLOYMENT.potEngineContractId);
  const source = await server.getAccount(row.owner);
  const simulate = (operation: ReturnType<typeof engine.call>) =>
    server.simulateTransaction(
      new sdk.TransactionBuilder(source, { fee: "100", networkPassphrase: sdk.Networks.TESTNET })
        .addOperation(operation)
        .setTimeout(30)
        .build(),
    );
  const potId = sdk.nativeToScVal(Buffer.from(row.chainKey), { type: "bytes" });

  // Read the lock from the chain itself, not from the app database.
  const read = await simulate(engine.call("get_pot", potId));
  if (!sdk.rpc.Api.isSimulationSuccess(read) || !read.result) {
    throw new Error("get_pot failed on Testnet.");
  }
  const pot = sdk.scValToNative(read.result.retval) as { unlock_at?: bigint; balance_minor: bigint };
  const amount = pot.balance_minor > 0n ? pot.balance_minor : 1n;

  out(`Pot:       ${row.name} (owner ${row.owner})`);
  out(`Contract:  ${TESTNET_DEPLOYMENT.potEngineContractId} (Stellar Testnet)`);
  out(`On-chain:  balance ${formatMinorUnitsKES(pot.balance_minor)}, unlocks ${pot.unlock_at ? new Date(Number(pot.unlock_at) * 1000).toISOString() : "never set"}`);
  out(`Attempt:   withdraw ${formatMinorUnitsKES(amount)} by calling the contract directly (no app, no API)`);

  const attempt = await simulate(
    engine.call(
      "withdraw",
      new sdk.Address(row.owner).toScVal(),
      potId,
      sdk.nativeToScVal(amount, { type: "i128" }),
      sdk.nativeToScVal(randomBytes(32), { type: "bytes" }),
    ),
  );
  const error = sdk.rpc.Api.isSimulationError(attempt) ? attempt.error : null;
  const code = error?.match(/Error\(Contract, #\d+\)/)?.[0];
  if (code === "Error(Contract, #13)") {
    out(`Result:    REJECTED by the contract with ${code} = PotLocked`);
    out("           Simulation only: nothing was signed or submitted.");
  } else {
    out(`Result:    NOT rejected as locked (${code ?? error?.slice(0, 200) ?? "simulation succeeded"})`);
    process.exitCode = 1;
  }
  await closeDatabase();
} catch (error) {
  process.stderr.write(`prove:lock failed: ${error instanceof Error ? error.message : String(error)}\n`);
  await closeDatabase().catch(() => undefined);
  process.exit(1);
}
