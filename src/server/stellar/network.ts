import { Networks, rpc } from "@stellar/stellar-sdk";

import { readServerEnv, type ServerEnv } from "@/src/server/config/env";

type HealthResponse = {
  latestLedger: number;
  status: string;
};

type NetworkResponse = {
  passphrase: string;
  protocolVersion: string | number;
};

export type StellarRpcTransport = {
  getHealth(): Promise<HealthResponse>;
  getNetwork(): Promise<NetworkResponse>;
};

export type StellarTestnetHealth = {
  network: "TESTNET";
  rpcUrl: string;
  status: "healthy";
  latestLedger: number;
  protocolVersion: number;
  elapsedMs: number;
};

export function createStellarRpcServer(
  config: ServerEnv = readServerEnv(),
): rpc.Server {
  return new rpc.Server(config.STELLAR_RPC_URL, { timeout: 10_000 });
}

export async function checkStellarTestnetConnectivity(
  transport: StellarRpcTransport = createStellarRpcServer(),
  config: ServerEnv = readServerEnv(),
): Promise<StellarTestnetHealth> {
  const startedAt = performance.now();
  const [health, network] = await Promise.all([
    transport.getHealth(),
    transport.getNetwork(),
  ]);

  if (health.status !== "healthy") {
    throw new Error(`Stellar RPC is not healthy: ${health.status}`);
  }
  if (
    network.passphrase !== Networks.TESTNET ||
    config.STELLAR_NETWORK_PASSPHRASE !== Networks.TESTNET
  ) {
    throw new Error("Refusing to connect to a non-Testnet Stellar network");
  }
  const protocolVersion = Number(network.protocolVersion);
  if (!Number.isSafeInteger(protocolVersion) || protocolVersion <= 0) {
    throw new Error("Stellar RPC returned an invalid protocol version");
  }

  return {
    network: "TESTNET",
    rpcUrl: config.STELLAR_RPC_URL,
    status: "healthy",
    latestLedger: health.latestLedger,
    protocolVersion,
    elapsedMs: Math.round(performance.now() - startedAt),
  };
}
