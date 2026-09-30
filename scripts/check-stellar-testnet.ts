import { checkStellarTestnetConnectivity } from "../src/server/stellar/network";

try {
  const result = await checkStellarTestnetConnectivity();
  process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
} catch (error) {
  const message = error instanceof Error ? error.message : String(error);
  process.stderr.write(`Stellar Testnet connectivity failed: ${message}\n`);
  process.exitCode = 1;
}
