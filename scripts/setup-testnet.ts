import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

/**
 * Reproducible Testnet setup for the Pesapopote MVP.
 *
 * Replays the exact deployment in docs/testnet-operations.md using the
 * `stellar` CLI and local keychain identities (secrets never touch files):
 *
 *   pnpm stellar:setup
 *
 * Behaviour:
 * - creates + Friendbot-funds pesapopote-issuer/distributor/deployer if absent;
 * - ensures the distributor KESD trustline and distributor supply;
 * - deploys the KESD Stellar Asset Contract and the Pot Engine;
 * - initializes the engine unless already initialized;
 * - prints the new public IDs to record in src/server/stellar/testnet.ts.
 *
 * A Testnet reset wipes on-chain state but not keychain identities; rerunning
 * this script redeploys and prints fresh contract IDs.
 */

const ISSUER_ALIAS = "pesapopote-issuer";
const DISTRIBUTOR_ALIAS = "pesapopote-distributor";
const DEPLOYER_ALIAS = "pesapopote-deployer";
const ASSET_CODE = "KESD";
const DISTRIBUTOR_SUPPLY_STROOPS = "100000000000000"; // 10,000,001 KESD incl. existing
const TOKEN_SCALE = "100000";

async function stellar(args: string[]): Promise<string> {
  const { stdout } = await execFileAsync("stellar", args, { maxBuffer: 16 << 20 });
  return stdout.trim();
}

async function addressOf(alias: string): Promise<string | null> {
  try {
    return await stellar(["keys", "address", alias]);
  } catch {
    return null;
  }
}

async function ensureIdentity(alias: string): Promise<string> {
  const existing = await addressOf(alias);
  if (existing) {
    process.stdout.write(`${alias} exists: ${existing}\n`);
    return existing;
  }
  await stellar(["keys", "generate", "--network", "testnet", "--fund", alias]);
  const address = (await addressOf(alias)) ?? "";
  process.stdout.write(`${alias} created + funded: ${address}\n`);
  return address;
}

async function lastLine(output: string): Promise<string> {
  const lines = output.split("\n").map((line) => line.trim()).filter(Boolean);
  const last = lines[lines.length - 1];
  if (!last) {
    throw new Error("stellar CLI produced no output");
  }
  return last;
}

try {
  const issuer = await ensureIdentity(ISSUER_ALIAS);
  const distributor = await ensureIdentity(DISTRIBUTOR_ALIAS);
  const deployer = await ensureIdentity(DEPLOYER_ALIAS);
  const asset = `${ASSET_CODE}:${issuer}`;

  await stellar([
    "tx",
    "new",
    "change-trust",
    "--network",
    "testnet",
    "--source-account",
    DISTRIBUTOR_ALIAS,
    "--line",
    asset,
  ]);
  process.stdout.write("distributor KESD trustline ensured\n");

  await stellar([
    "tx",
    "new",
    "payment",
    "--network",
    "testnet",
    "--source-account",
    ISSUER_ALIAS,
    "--destination",
    distributor,
    "--asset",
    asset,
    "--amount",
    DISTRIBUTOR_SUPPLY_STROOPS,
  ]);
  process.stdout.write("distributor KESD supply funded\n");

  const sac = await lastLine(
    await stellar([
      "contract",
      "asset",
      "deploy",
      "--network",
      "testnet",
      "--source-account",
      DEPLOYER_ALIAS,
      "--asset",
      asset,
    ]),
  );
  process.stdout.write(`SAC: ${sac}\n`);

  const engine = await lastLine(
    await stellar([
      "contract",
      "deploy",
      "--network",
      "testnet",
      "--source-account",
      DEPLOYER_ALIAS,
      "--wasm",
      "target/wasm32v1-none/release/pesapopote_pot_engine.wasm",
    ]),
  );
  process.stdout.write(`Pot Engine: ${engine}\n`);

  try {
    await stellar([
      "contract",
      "invoke",
      "--network",
      "testnet",
      "--source-account",
      DEPLOYER_ALIAS,
      "--id",
      engine,
      "--",
      "initialize",
      "--admin",
      deployer,
      "--token",
      sac,
      "--token_scale",
      TOKEN_SCALE,
    ]);
    process.stdout.write("Pot Engine initialized\n");
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (message.includes("AlreadyInitialized") || message.includes("#1")) {
      process.stdout.write("Pot Engine was already initialized; keeping existing config\n");
    } else {
      throw error;
    }
  }

  process.stdout.write(
    `\nRecord in src/server/stellar/testnet.ts (or env overrides):\n` +
      `  issuer=${issuer}\n  distributor=${distributor}\n  deployer=${deployer}\n` +
      `  sacContractId=${sac}\n  potEngineContractId=${engine}\n`,
  );
} catch (error) {
  const message = error instanceof Error ? error.message : String(error);
  process.stderr.write(`stellar:setup failed: ${message}\n`);
  process.exit(1);
}
