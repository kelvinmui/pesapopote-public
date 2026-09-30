import { Networks } from "@stellar/stellar-sdk";
import { z } from "zod";

export const TESTNET_RPC_URL = "https://soroban-testnet.stellar.org";
export const TESTNET_NETWORK_PASSPHRASE = Networks.TESTNET;

const serverEnvSchema = z.object({
  DATABASE_URL: z.url().optional(),
  STELLAR_RPC_URL: z.url().default(TESTNET_RPC_URL),
  STELLAR_NETWORK_PASSPHRASE: z
    .literal(TESTNET_NETWORK_PASSPHRASE)
    .default(TESTNET_NETWORK_PASSPHRASE),
});

export type ServerEnv = z.infer<typeof serverEnvSchema>;

export function readServerEnv(
  source: Record<string, string | undefined> = process.env,
): ServerEnv {
  return serverEnvSchema.parse({
    DATABASE_URL: source.DATABASE_URL || undefined,
    STELLAR_RPC_URL: source.STELLAR_RPC_URL || undefined,
    STELLAR_NETWORK_PASSPHRASE:
      source.STELLAR_NETWORK_PASSPHRASE || undefined,
  });
}
