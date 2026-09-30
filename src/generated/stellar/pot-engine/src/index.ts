import { Buffer } from "buffer";
import { Address } from "@stellar/stellar-sdk";
import {
  AssembledTransaction,
  Client as ContractClient,
  ClientOptions as ContractClientOptions,
  MethodOptions,
  Result,
  Spec as ContractSpec,
} from "@stellar/stellar-sdk/contract";
import type {
  u32,
  i32,
  u64,
  i64,
  u128,
  i128,
  u256,
  i256,
  Option,
  Timepoint,
  Duration,
} from "@stellar/stellar-sdk/contract";
export * from "@stellar/stellar-sdk";
export * as contract from "@stellar/stellar-sdk/contract";
export * as rpc from "@stellar/stellar-sdk/rpc";

if (typeof window !== "undefined") {
  //@ts-ignore Buffer exists
  window.Buffer = window.Buffer || Buffer;
}


export const networks = {
  testnet: {
    networkPassphrase: "Test SDF Network ; September 2015",
    contractId: "CBVUQ7CDI32FRXUN3A54LN4SPZG7WPC5GGXCFS26T4J3SHU33JHDE4HU",
  }
} as const


export interface Pot {
  active: boolean;
  balance_minor: i128;
  id: Buffer;
  kind: PotKind;
  owner: string;
  target_amount_minor: Option<i128>;
  unlock_at: Option<u64>;
}

export type PotKind = {tag: "Flexible", values: void} | {tag: "Target", values: void} | {tag: "Locked", values: void};

export const ContractError = {
  1: {message:"AlreadyInitialized"},
  2: {message:"NotInitialized"},
  3: {message:"InvalidTokenScale"},
  4: {message:"InvalidAmount"},
  5: {message:"ArithmeticOverflow"},
  6: {message:"PotAlreadyExists"},
  7: {message:"PotNotFound"},
  8: {message:"NotPotOwner"},
  9: {message:"InvalidTarget"},
  10: {message:"InvalidUnlockTime"},
  11: {message:"InvalidPotShape"},
  12: {message:"InsufficientBalance"},
  13: {message:"PotLocked"},
  14: {message:"DuplicateOperation"},
  15: {message:"InvalidPercentage"},
  16: {message:"RuleDestinationInvalid"}
}


export interface Config {
  admin: string;
  token: string;
  token_scale: i128;
}

export type DataKey = {tag: "Config", values: void} | {tag: "Pot", values: readonly [Buffer]} | {tag: "Rule", values: readonly [string]} | {tag: "ProcessedOperation", values: readonly [Buffer]};


export interface PercentageRule {
  active: boolean;
  destination_pot_id: Buffer;
  owner: string;
  percentage_bps: u32;
}

export interface Client {
  /**
   * Construct and simulate a balance transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  balance: ({pot_id}: {pot_id: Buffer}, options?: MethodOptions) => Promise<AssembledTransaction<Result<i128>>>

  /**
   * Construct and simulate a deposit transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  deposit: ({owner, pot_id, amount_minor, operation_id}: {owner: string, pot_id: Buffer, amount_minor: i128, operation_id: Buffer}, options?: MethodOptions) => Promise<AssembledTransaction<Result<i128>>>

  /**
   * Construct and simulate a get_pot transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  get_pot: ({pot_id}: {pot_id: Buffer}, options?: MethodOptions) => Promise<AssembledTransaction<Result<Pot>>>

  /**
   * Construct and simulate a get_rule transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  get_rule: ({owner}: {owner: string}, options?: MethodOptions) => Promise<AssembledTransaction<Result<Option<PercentageRule>>>>

  /**
   * Construct and simulate a withdraw transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  withdraw: ({owner, pot_id, amount_minor, operation_id}: {owner: string, pot_id: Buffer, amount_minor: i128, operation_id: Buffer}, options?: MethodOptions) => Promise<AssembledTransaction<Result<i128>>>

  /**
   * Construct and simulate a create_pot transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  create_pot: ({owner, pot_id, kind, target_amount_minor, unlock_at, operation_id}: {owner: string, pot_id: Buffer, kind: PotKind, target_amount_minor: Option<i128>, unlock_at: Option<u64>, operation_id: Buffer}, options?: MethodOptions) => Promise<AssembledTransaction<Result<Pot>>>

  /**
   * Construct and simulate a initialize transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  initialize: ({admin, token, token_scale}: {admin: string, token: string, token_scale: i128}, options?: MethodOptions) => Promise<AssembledTransaction<Result<void>>>

  /**
   * Construct and simulate a set_percentage_rule transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  set_percentage_rule: ({owner, destination_pot_id, percentage_bps, active, operation_id}: {owner: string, destination_pot_id: Buffer, percentage_bps: u32, active: boolean, operation_id: Buffer}, options?: MethodOptions) => Promise<AssembledTransaction<Result<PercentageRule>>>

}
// NOTE: `override` modifiers added for compatibility with @stellar/stellar-sdk
// v16 + `noImplicitOverride`. They must be re-applied after regenerating.
export class Client extends ContractClient {
  static override async deploy<T = Client>(
    /** Options for initializing a Client as well as for calling a method, with extras specific to deploying. */
    options: MethodOptions &
      Omit<ContractClientOptions, "contractId"> & {
        /** The hash of the Wasm blob, which must already be installed on-chain. */
        wasmHash: Buffer | string;
        /** Salt used to generate the contract's ID. Passed through to {@link Operation.createCustomContract}. Default: random. */
        salt?: Buffer | Uint8Array;
        /** The format used to decode `wasmHash`, if it's provided as a string. */
        format?: "hex" | "base64";
      }
  ): Promise<AssembledTransaction<T>> {
    return ContractClient.deploy(null, options)
  }
  constructor(public override readonly options: ContractClientOptions) {
    super(
      new ContractSpec([ "AAAAAQAAAAAAAAAAAAAAA1BvdAAAAAAHAAAAAAAAAAZhY3RpdmUAAAAAAAEAAAAAAAAADWJhbGFuY2VfbWlub3IAAAAAAAALAAAAAAAAAAJpZAAAAAAD7gAAACAAAAAAAAAABGtpbmQAAAfQAAAAB1BvdEtpbmQAAAAAAAAAAAVvd25lcgAAAAAAABMAAAAAAAAAE3RhcmdldF9hbW91bnRfbWlub3IAAAAD6AAAAAsAAAAAAAAACXVubG9ja19hdAAAAAAAA+gAAAAG",
        "AAAAAgAAAAAAAAAAAAAAB1BvdEtpbmQAAAAAAwAAAAAAAAAAAAAACEZsZXhpYmxlAAAAAAAAAAAAAAAGVGFyZ2V0AAAAAAAAAAAAAAAAAAZMb2NrZWQAAA==",
        "AAAAAAAAAAAAAAAHYmFsYW5jZQAAAAABAAAAAAAAAAZwb3RfaWQAAAAAA+4AAAAgAAAAAQAAA+kAAAALAAAH0AAAAA1Db250cmFjdEVycm9yAAAA",
        "AAAAAAAAAAAAAAAHZGVwb3NpdAAAAAAEAAAAAAAAAAVvd25lcgAAAAAAABMAAAAAAAAABnBvdF9pZAAAAAAD7gAAACAAAAAAAAAADGFtb3VudF9taW5vcgAAAAsAAAAAAAAADG9wZXJhdGlvbl9pZAAAA+4AAAAgAAAAAQAAA+kAAAALAAAH0AAAAA1Db250cmFjdEVycm9yAAAA",
        "AAAAAAAAAAAAAAAHZ2V0X3BvdAAAAAABAAAAAAAAAAZwb3RfaWQAAAAAA+4AAAAgAAAAAQAAA+kAAAfQAAAAA1BvdAAAAAfQAAAADUNvbnRyYWN0RXJyb3IAAAA=",
        "AAAAAAAAAAAAAAAIZ2V0X3J1bGUAAAABAAAAAAAAAAVvd25lcgAAAAAAABMAAAABAAAD6QAAA+gAAAfQAAAADlBlcmNlbnRhZ2VSdWxlAAAAAAfQAAAADUNvbnRyYWN0RXJyb3IAAAA=",
        "AAAAAAAAAAAAAAAId2l0aGRyYXcAAAAEAAAAAAAAAAVvd25lcgAAAAAAABMAAAAAAAAABnBvdF9pZAAAAAAD7gAAACAAAAAAAAAADGFtb3VudF9taW5vcgAAAAsAAAAAAAAADG9wZXJhdGlvbl9pZAAAA+4AAAAgAAAAAQAAA+kAAAALAAAH0AAAAA1Db250cmFjdEVycm9yAAAA",
        "AAAAAAAAAAAAAAAKY3JlYXRlX3BvdAAAAAAABgAAAAAAAAAFb3duZXIAAAAAAAATAAAAAAAAAAZwb3RfaWQAAAAAA+4AAAAgAAAAAAAAAARraW5kAAAH0AAAAAdQb3RLaW5kAAAAAAAAAAATdGFyZ2V0X2Ftb3VudF9taW5vcgAAAAPoAAAACwAAAAAAAAAJdW5sb2NrX2F0AAAAAAAD6AAAAAYAAAAAAAAADG9wZXJhdGlvbl9pZAAAA+4AAAAgAAAAAQAAA+kAAAfQAAAAA1BvdAAAAAfQAAAADUNvbnRyYWN0RXJyb3IAAAA=",
        "AAAAAAAAAAAAAAAKaW5pdGlhbGl6ZQAAAAAAAwAAAAAAAAAFYWRtaW4AAAAAAAATAAAAAAAAAAV0b2tlbgAAAAAAABMAAAAAAAAAC3Rva2VuX3NjYWxlAAAAAAsAAAABAAAD6QAAAAIAAAfQAAAADUNvbnRyYWN0RXJyb3IAAAA=",
        "AAAAAAAAAAAAAAATc2V0X3BlcmNlbnRhZ2VfcnVsZQAAAAAFAAAAAAAAAAVvd25lcgAAAAAAABMAAAAAAAAAEmRlc3RpbmF0aW9uX3BvdF9pZAAAAAAD7gAAACAAAAAAAAAADnBlcmNlbnRhZ2VfYnBzAAAAAAAEAAAAAAAAAAZhY3RpdmUAAAAAAAEAAAAAAAAADG9wZXJhdGlvbl9pZAAAA+4AAAAgAAAAAQAAA+kAAAfQAAAADlBlcmNlbnRhZ2VSdWxlAAAAAAfQAAAADUNvbnRyYWN0RXJyb3IAAAA=",
        "AAAABAAAAAAAAAAAAAAADUNvbnRyYWN0RXJyb3IAAAAAAAAQAAAAAAAAABJBbHJlYWR5SW5pdGlhbGl6ZWQAAAAAAAEAAAAAAAAADk5vdEluaXRpYWxpemVkAAAAAAACAAAAAAAAABFJbnZhbGlkVG9rZW5TY2FsZQAAAAAAAAMAAAAAAAAADUludmFsaWRBbW91bnQAAAAAAAAEAAAAAAAAABJBcml0aG1ldGljT3ZlcmZsb3cAAAAAAAUAAAAAAAAAEFBvdEFscmVhZHlFeGlzdHMAAAAGAAAAAAAAAAtQb3ROb3RGb3VuZAAAAAAHAAAAAAAAAAtOb3RQb3RPd25lcgAAAAAIAAAAAAAAAA1JbnZhbGlkVGFyZ2V0AAAAAAAACQAAAAAAAAARSW52YWxpZFVubG9ja1RpbWUAAAAAAAAKAAAAAAAAAA9JbnZhbGlkUG90U2hhcGUAAAAACwAAAAAAAAATSW5zdWZmaWNpZW50QmFsYW5jZQAAAAAMAAAAAAAAAAlQb3RMb2NrZWQAAAAAAAANAAAAAAAAABJEdXBsaWNhdGVPcGVyYXRpb24AAAAAAA4AAAAAAAAAEUludmFsaWRQZXJjZW50YWdlAAAAAAAADwAAAAAAAAAWUnVsZURlc3RpbmF0aW9uSW52YWxpZAAAAAAAEA==",
        "AAAAAQAAAAAAAAAAAAAABkNvbmZpZwAAAAAAAwAAAAAAAAAFYWRtaW4AAAAAAAATAAAAAAAAAAV0b2tlbgAAAAAAABMAAAAAAAAAC3Rva2VuX3NjYWxlAAAAAAs=",
        "AAAAAgAAAAAAAAAAAAAAB0RhdGFLZXkAAAAABAAAAAAAAAAAAAAABkNvbmZpZwAAAAAAAQAAAAAAAAADUG90AAAAAAEAAAPuAAAAIAAAAAEAAAAAAAAABFJ1bGUAAAABAAAAEwAAAAEAAAAAAAAAElByb2Nlc3NlZE9wZXJhdGlvbgAAAAAAAQAAA+4AAAAg",
        "AAAAAQAAAAAAAAAAAAAADlBlcmNlbnRhZ2VSdWxlAAAAAAAEAAAAAAAAAAZhY3RpdmUAAAAAAAEAAAAAAAAAEmRlc3RpbmF0aW9uX3BvdF9pZAAAAAAD7gAAACAAAAAAAAAABW93bmVyAAAAAAAAEwAAAAAAAAAOcGVyY2VudGFnZV9icHMAAAAAAAQ=" ]),
      options
    )
  }
  public readonly fromJSON = {
    balance: this.txFromJSON<Result<i128>>,
        deposit: this.txFromJSON<Result<i128>>,
        get_pot: this.txFromJSON<Result<Pot>>,
        get_rule: this.txFromJSON<Result<Option<PercentageRule>>>,
        withdraw: this.txFromJSON<Result<i128>>,
        create_pot: this.txFromJSON<Result<Pot>>,
        initialize: this.txFromJSON<Result<void>>,
        set_percentage_rule: this.txFromJSON<Result<PercentageRule>>
  }
}