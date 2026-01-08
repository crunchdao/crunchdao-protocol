/**
 * TypeScript types for Helius Webhook payloads
 * Configured for CrunchDAO Coordinator Program
 */

/**
 * CrunchDAO Coordinator Program ID
 */
export const COORDINATOR_PROGRAM_ID = "CRGhjZGv6ttKt8AiqEZd2ZBW7Kp14zXUKjUykoR29LbN";

/**
 * CrunchDAO Staking Program ID
 */
export const STAKING_PROGRAM_ID = "H27C7y9p3rrotWJUULg6prrp8fCqxbFhNqdfeapHEvHc";

/**
 * Coordinator Program Instructions
 * Based on the Coordinator program in programs/coordinator/src/lib.rs
 */
export enum CoordinatorInstruction {
  // Admin Instructions
  INIT_CONFIG = "initConfig",
  PROPOSE_COORDINATOR_AUTHORITY = "proposeCoordinatorAuthority",
  ACCEPT_COORDINATOR_AUTHORITY = "acceptCoordinatorAuthority",
  UPDATE_BURN_MARGIN_PERCENTAGE = "updateBurnMarginPercentage",
  UPDATE_FOUNDATION_MARGIN_PERCENTAGE = "updateFoundationMarginPercentage",
  UPDATE_FOUNDATION_WALLET = "updateFoundationWallet",
  UPDATE_BURN_WALLET = "updateBurnWallet",
  UPDATE_CLAIM_EXPIRY_SECONDS = "updateClaimExpirySeconds",
  INIT_CRUNCH_REGISTRATION_STATE = "initCrunchRegistrationState",
  RESET_CRUNCH_CRUNCHERS = "resetCrunchCrunchers",

  // Coordinator Instructions
  REGISTER_COORDINATOR = "registerCoordinator",
  APPROVE_COORDINATOR = "approveCoordinator",
  REJECT_COORDINATOR = "rejectCoordinator",
  COORDINATOR_FOUNDATION_TAKEOVER = "coordinatorFoundationTakeover",
  DRAIN_USDC = "drainUsdc",

  // Cruncher Instructions
  CREATE_CRUNCHER = "createCruncher",
  RESET_HOTKEY = "resetHotkey",

  // Crunch Instructions
  CREATE_CRUNCH = "createCrunch",
  START_CRUNCH = "startCrunch",
  END_CRUNCH = "endCrunch",
  REGISTER_CRUNCHER = "registerCruncher",
  PAYOUT_MARGIN = "payoutMargin",

  // Model Instructions
  SETUP_CRUNCH_MODELS = "setupCrunchModels",
  SETUP_CRUNCH_MODELS_ZEROCOPY = "setupCrunchModelsZerocopy",
  ADD_MODEL = "addModel",
  ADD_OR_UPDATE_MODEL = "addOrUpdateModel",
  UPSERT_MODEL = "upsertModel",

  // Checkpoint Instructions
  CHECKPOINT_INITIALIZE = "checkpointInitialize",
  CHECKPOINT_ADD_PRIZES = "checkpointAddPrizes",
  CHECKPOINT_CLAIM = "checkpointClaim",

  // Unknown
  UNKNOWN = "unknown",
}

/**
 * Coordinator Program Events
 * Based on events.rs
 */
export enum CoordinatorEvent {
  CRUNCH_UPDATED = "CrunchUpdated",
  CRUNCH_STARTED = "CrunchStarted",
  CRUNCH_ENDED = "CrunchEnded",
  CRUNCH_PAIDOUT = "CrunchPaidout",
  CRUNCHER_WALLET_PAIDOUT = "CruncherWalletPaidout",
  CRUNCHER_MARGINS_PAIDOUT = "CruncherMarginsPaidout",
}

/**
 * Raw transaction metadata
 */
export interface TransactionMeta {
  err: any | null;
  fee: number;
  innerInstructions: InnerInstruction[];
  loadedAddresses?: {
    readonly: string[];
    writable: string[];
  };
  logMessages: string[];
  postBalances: number[];
  postTokenBalances: TokenBalance[];
  preBalances: number[];
  preTokenBalances: TokenBalance[];
  rewards: Reward[];
  status: { Ok: null } | { Err: any };
}

/**
 * Inner instruction data
 */
export interface InnerInstruction {
  index: number;
  instructions: CompiledInstruction[];
}

/**
 * Compiled instruction
 */
export interface CompiledInstruction {
  programIdIndex: number;
  accounts: number[];
  data: string;
}

/**
 * Token balance information
 */
export interface TokenBalance {
  accountIndex: number;
  mint: string;
  owner?: string;
  programId?: string;
  uiTokenAmount: {
    amount: string;
    decimals: number;
    uiAmount: number | null;
    uiAmountString: string;
  };
}

/**
 * Block reward information
 */
export interface Reward {
  pubkey: string;
  lamports: number;
  postBalance: number;
  rewardType: string | null;
  commission: number | null;
}

/**
 * Transaction message
 */
export interface TransactionMessage {
  accountKeys: string[];
  header: {
    numReadonlySignedAccounts: number;
    numReadonlyUnsignedAccounts: number;
    numRequiredSignatures: number;
  };
  instructions: CompiledInstruction[];
  recentBlockhash: string;
  addressTableLookups?: AddressTableLookup[];
}

/**
 * Address table lookup (for versioned transactions)
 */
export interface AddressTableLookup {
  accountKey: string;
  readonlyIndexes: number[];
  writableIndexes: number[];
}

/**
 * Transaction data
 */
export interface Transaction {
  message: TransactionMessage;
  signatures: string[];
}

/**
 * Raw webhook payload
 * Contains unfiltered raw transaction data
 */
export interface RawWebhookPayload {
  blockTime: number;
  indexWithinBlock: number;
  meta: TransactionMeta;
  slot: number;
  transaction: Transaction;
  decodedInstruction?: {
    name: CoordinatorInstruction;
    data: any;
  };
}

/**
 * Webhook configuration
 */
export interface WebhookConfig {
  webhookID: string;
  wallet: string;
  webhookURL: string;
  accountAddresses: string[];
  authHeader?: string;
}

/**
 * Webhook handler function type
 */
export type WebhookHandler = (payload: RawWebhookPayload) => Promise<void> | void;

/**
 * Instruction-specific handler function type
 */
export type InstructionHandler = (payload: RawWebhookPayload) => Promise<void> | void;
