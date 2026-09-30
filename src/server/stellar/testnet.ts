/**
 * Public Stellar Testnet deployment facts for the Pesapopote MVP.
 *
 * Everything here is on-chain public information (addresses, contract IDs) —
 * no secrets. Override via environment after a Testnet reset redeploys.
 *
 * Deployed 2026-09-12 (see docs/testnet-operations.md):
 * - issuer / distributor / deployer: dedicated `pesapopote-*` keychain identities
 * - asset: KESD (non-redeemable demo asset, 10,000,001 funded to distributor)
 * - SAC + Pot Engine initialized with token_scale 100_000
 */

function str(name: string, fallback: string): string {
  const value = process.env[name];
  return value === undefined || value === "" ? fallback : value;
}

export const TESTNET_DEPLOYMENT = {
  network: "TESTNET" as const,
  assetCode: "KESD",
  issuer: str(
    "KESD_ISSUER",
    "GDXC6XMB5L2UQ4VQVRVDRODVPHWUDDMK6M5CTCT42AYTIRTVQ4E6WLLF",
  ),
  distributor: str(
    "KESD_DISTRIBUTOR",
    "GAY2PLVMZVZYKDPLBX4MCUQ6XSFVWZQQH27EYHQQCY6NUB5I2YIILIBI",
  ),
  deployer: str(
    "POT_ENGINE_DEPLOYER",
    "GDYSLHN3VEIMA5AJPHWHWN7TAHTQKADJNUS7MQ3GY3WCUN6UF5P5KN62",
  ),
  sacContractId: str(
    "KESD_SAC_CONTRACT_ID",
    "CCEZBBZSNBGSS6JR2XQ7LSOLRSKPFDZM3FI5YOVRFUFQXEFL2BDMNJRZ",
  ),
  potEngineContractId: str(
    "POT_ENGINE_CONTRACT_ID",
    "CBVUQ7CDI32FRXUN3A54LN4SPZG7WPC5GGXCFS26T4J3SHU33JHDE4HU",
  ),
  /** Stellar asset base units per KES minor unit (7-decimal asset, 2-decimal display). */
  tokenScale: 100_000n,
  initializeTransaction:
    "a0b3ec69bff56ae1665543146800119dab462959fa81cad34f106713c70e070c",
} as const;

export function kesdAssetId(): string {
  return `${TESTNET_DEPLOYMENT.assetCode}:${TESTNET_DEPLOYMENT.issuer}`;
}
