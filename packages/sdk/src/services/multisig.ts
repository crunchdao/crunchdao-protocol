import {
  Connection,
  PublicKey,
  SendTransactionError,
  Transaction,
  TransactionExpiredBlockheightExceededError,
  TransactionMessage,
  TransactionInstruction,
} from "@solana/web3.js";
import * as multisig from "@sqds/multisig";
import { shortenAddress, log } from "../utils";

// Import Member type from squads multisig types namespace
type SquadsMember = {
  key: PublicKey;
  permissions: { mask: number };
};

/**
 * Permission types for multisig members
 */
export const MultisigPermission = {
  Initiate: 1,
  Vote: 2,
  Execute: 4,
} as const;

export type MultisigPermissionType = (typeof MultisigPermission)[keyof typeof MultisigPermission];

/**
 * Multisig member with parsed permissions
 */
export interface MultisigMember {
  /** The member's wallet public key */
  key: PublicKey;
  /** Raw permissions mask */
  permissionsMask: number;
  /** Whether the member can initiate transactions */
  canInitiate: boolean;
  /** Whether the member can vote on transactions */
  canVote: boolean;
  /** Whether the member can execute transactions */
  canExecute: boolean;
}

/**
 * Full multisig details including members
 */
export interface MultisigDetails {
  address: string;
  vaultAddress: string;
  threshold: number;
  members: MultisigMember[];
  transactionIndex: number;
  timeLock: number;
  configAuthority: string;
}

export interface MultisigProposalResult {
  transactionIndex: bigint;
  multisigPda: PublicKey;
  proposalUrl: string;
  shortUrl?: string;
  signature: string;
}

export interface MultisigBatchResult {
  batchIndex: bigint;
  multisigPda: PublicKey;
  proposalUrl: string;
  shortUrl?: string;
  transactionsAdded: number;
  signature: string;
}

/**
 * Where a batch proposal is, reported before each signature
 */
export interface MultisigBatchProgress {
  step: "create" | "add" | "activate";
  /** 1-based number of the transaction about to be signed */
  current: number;
  /** Number of transactions to sign: the creation, one per vault transaction, and the activation */
  total: number;
  description: string;
}

export interface MultisigDisplayInfo {
  address: string;
  shortAddress: string;
  threshold: number;
  members: number;
  transactionIndex: number;
  formattedTable?: string;
}

export class MultisigService {
  private vaultPDA: PublicKey;

  constructor(
    private connection: Connection,
    private multisigPDA: PublicKey,
    private wallet?: any // Optional wallet for signing transactions
  ) {
    const [vaultPda] = multisig.getVaultPda({
      multisigPda: this.multisigPDA,
      index: 0,
    });
    this.vaultPDA = vaultPda;
  }

  getMultisigPDA(): PublicKey {
    return this.multisigPDA;
  }

  getVaultPDA(): PublicKey {
    return this.vaultPDA;
  }

  /**
   * Propose a transaction to the multisig
   * Handles taking an instruction and creating a vault transaction proposal that
   * Will be voted on and executed by the multisig.
   */
  async proposeTransaction(
    instructions: TransactionInstruction[],
    memo: string,
    vaultIndex: number = 0,
    options?: { createProposal?: boolean }
  ): Promise<MultisigProposalResult> {
    try {
      // Get the multisig account to get the current transaction index
      const multisigAccount = await multisig.accounts.Multisig.fromAccountAddress(
        this.connection,
        this.multisigPDA
      );

      const nextTransactionIndex = BigInt(multisigAccount.transactionIndex.toString()) + 1n;

      const message = new TransactionMessage({
        payerKey: this.vaultPDA,
        recentBlockhash: (await this.connection.getLatestBlockhash()).blockhash,
        instructions: instructions,
      });

      // Create vault transaction
      const createVaultTransactionIx = multisig.instructions.vaultTransactionCreate({
        multisigPda: this.multisigPDA,
        transactionIndex: nextTransactionIndex,
        creator: this.wallet.publicKey,
        vaultIndex: vaultIndex,
        ephemeralSigners: 0,
        transactionMessage: message,
        memo: memo,
      });

      // Create and send the proposal transaction
      const proposalTx = new Transaction().add(createVaultTransactionIx);

      // Optionally create an on-chain proposal account (Active status)
      // so the proposal status can be polled programmatically.
      // When not set, the proposal can still be approved/executed via the Squads UI.
      if (options?.createProposal) {
        const proposalCreateIx = multisig.instructions.proposalCreate({
          multisigPda: this.multisigPDA,
          transactionIndex: nextTransactionIndex,
          creator: this.wallet.publicKey,
          isDraft: false,
        });
        proposalTx.add(proposalCreateIx);
      }

      // Set transaction properties
      proposalTx.feePayer = this.wallet.publicKey;
      proposalTx.recentBlockhash = (await this.connection.getLatestBlockhash()).blockhash;

      // Sign and send the proposal transaction
      let signature: string;
      if (this.wallet && this.wallet.signTransaction) {
        const signedTx = await this.wallet.signTransaction(proposalTx);
        signature = await this.connection.sendRawTransaction(signedTx.serialize());
        await this.connection.confirmTransaction(signature, "confirmed");
      } else {
        throw new Error("No wallet provided for signing the proposal transaction");
      }

      const { proposalUrl, shortUrl } = this.getProposalUrls(nextTransactionIndex);

      return {
        transactionIndex: nextTransactionIndex,
        multisigPda: this.multisigPDA,
        proposalUrl,
        shortUrl,
        signature,
      };
    } catch (error) {
      if (error instanceof Error) {
        throw new Error(`Multisig proposal failed: ${error.message}`);
      } else {
        throw new Error(`Multisig proposal failed: ${error}`);
      }
    }
  }

  /**
   * Propose a batch of transactions to the multisig
   * Creates a batch that couples multiple vault transactions under a single proposal.
   * Each step is its own transaction, signed one after the other: the creation of the batch,
   * one per vault transaction, then the activation of the proposal.
   *
   * Network and server errors of the RPC are retried, so a single failed request does not
   * stop a long batch.
   *
   * @param instructions - Either a flat array of instructions (each becomes its own transaction)
   *                      or an array of instruction arrays (each inner array becomes one transaction)
   * @param memo - Description for the batch
   * @param vaultIndex - Vault index to use
   * @param options.onProgress - Called before each signature, to show where the batch is
   */
  async proposeBatch(
    instructions: TransactionInstruction[] | TransactionInstruction[][],
    memo: string,
    vaultIndex: number = 0,
    options?: { onProgress?: (progress: MultisigBatchProgress) => void }
  ): Promise<MultisigBatchResult> {
    if (!this.wallet?.signTransaction) {
      throw new Error(
        "Multisig batch proposal failed: no wallet provided for signing the batch transaction"
      );
    }

    const instructionGroups: TransactionInstruction[][] =
      instructions.length === 0
        ? []
        : Array.isArray(instructions[0])
        ? (instructions as TransactionInstruction[][])
        : (instructions as TransactionInstruction[]).map((ix) => [ix]);

    const total = instructionGroups.length + 2;
    let progress: MultisigBatchProgress | null = null;
    let batchIndex: bigint | null = null;

    const report = (step: MultisigBatchProgress["step"], current: number, description: string) => {
      progress = { step, current, total, description };
      options?.onProgress?.(progress);
    };

    try {
      const multisigAccount = await this.withRetry(() =>
        multisig.accounts.Multisig.fromAccountAddress(this.connection, this.multisigPDA)
      );

      batchIndex = BigInt(multisigAccount.transactionIndex.toString()) + 1n;

      // Step 1: create the batch and its proposal, as a draft
      report("create", 1, "Creating the batch");
      await this.sendAndConfirm(
        new Transaction().add(
          multisig.instructions.batchCreate({
            multisigPda: this.multisigPDA,
            batchIndex,
            creator: this.wallet.publicKey,
            vaultIndex,
            memo,
          }),
          multisig.instructions.proposalCreate({
            multisigPda: this.multisigPDA,
            transactionIndex: batchIndex,
            creator: this.wallet.publicKey,
            isDraft: true,
          })
        )
      );

      // the blockhash of a vault transaction message is not used when it is executed
      const { blockhash: messageBlockhash } = await this.withRetry(() =>
        this.connection.getLatestBlockhash()
      );

      // Step 2: add each vault transaction, one per transaction to stay under the size limit
      for (const [index, instructionGroup] of instructionGroups.entries()) {
        report("add", index + 2, `Adding transaction ${index + 1} of ${instructionGroups.length}`);

        await this.sendAndConfirm(
          new Transaction().add(
            multisig.instructions.batchAddTransaction({
              multisigPda: this.multisigPDA,
              batchIndex,
              vaultIndex,
              transactionIndex: index + 1, // Batch transaction index starts at 1
              member: this.wallet.publicKey,
              transactionMessage: new TransactionMessage({
                payerKey: this.vaultPDA,
                recentBlockhash: messageBlockhash,
                instructions: instructionGroup,
              }),
              ephemeralSigners: 0,
            })
          )
        );
      }

      // Step 3: activate the proposal, so it can be voted on
      report("activate", total, "Activating the proposal");
      const activateSignature = await this.sendAndConfirm(
        new Transaction().add(
          multisig.instructions.proposalActivate({
            multisigPda: this.multisigPDA,
            transactionIndex: batchIndex,
            member: this.wallet.publicKey,
          })
        )
      );

      const { proposalUrl, shortUrl } = this.getProposalUrls(batchIndex);

      return {
        batchIndex,
        multisigPda: this.multisigPDA,
        proposalUrl,
        shortUrl,
        transactionsAdded: instructionGroups.length,
        signature: activateSignature,
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      const failedProgress = progress as MultisigBatchProgress | null;

      // past its creation, the batch stays as a draft: it must never be activated, a retry creates a new one
      let location = "";
      if (failedProgress) {
        const description = failedProgress.description.toLowerCase();
        location = ` at step ${failedProgress.current} of ${total} (${description})`;

        if (failedProgress.step !== "create" && batchIndex !== null) {
          location += `, batch #${batchIndex} is left as a draft`;
        }
      }

      throw new Error(`Multisig batch proposal failed${location}: ${message}`);
    }
  }

  /** The Squads app finds a proposal by the address of its account, no longer by its number. */
  private getProposalUrls(transactionIndex: bigint): { proposalUrl: string; shortUrl: string } {
    const [proposalPda] = multisig.getProposalPda({
      multisigPda: this.multisigPDA,
      transactionIndex,
    });

    const vault = this.vaultPDA.toBase58();
    const proposal = proposalPda.toBase58();

    return {
      proposalUrl: `https://app.squads.so/squads/${vault}/transactions/${proposal}`,
      shortUrl: `squads.so/...${shortenAddress(vault)}/tx-${shortenAddress(proposal)}`,
    };
  }

  /**
   * Sign a transaction once, then send and confirm it, retrying the RPC errors.
   * A transaction rejected by the program is not retried.
   */
  private async sendAndConfirm(transaction: Transaction): Promise<string> {
    const { blockhash, lastValidBlockHeight } = await this.withRetry(() =>
      this.connection.getLatestBlockhash()
    );

    transaction.feePayer = this.wallet.publicKey;
    transaction.recentBlockhash = blockhash;

    const signed: Transaction = await this.wallet.signTransaction(transaction);
    const serialized = signed.serialize();

    // the preflight catches the program errors, a resend skips it as the first send may have landed
    let attempt = 0;
    const signature = await this.withRetry(() =>
      this.connection.sendRawTransaction(serialized, { skipPreflight: attempt++ > 0 })
    );

    const confirmation = await this.withRetry(() =>
      this.connection.confirmTransaction(
        { signature, blockhash, lastValidBlockHeight },
        "confirmed"
      )
    );

    if (confirmation.value.err) {
      throw new Error(`transaction ${signature} failed: ${JSON.stringify(confirmation.value.err)}`);
    }

    return signature;
  }

  /** Retry an RPC call on network and server errors: 1, 2 then 4 seconds apart. */
  private async withRetry<T>(call: () => Promise<T>): Promise<T> {
    const delays = [1000, 2000, 4000];

    for (let attempt = 0; ; attempt++) {
      try {
        return await call();
      } catch (error) {
        const retryable =
          !(error instanceof SendTransactionError) &&
          !(error instanceof TransactionExpiredBlockheightExceededError);

        if (!retryable || attempt >= delays.length) {
          throw error;
        }

        log.debug("multisig: retrying after an RPC error:", error);
        await new Promise((resolve) => setTimeout(resolve, delays[attempt]));
      }
    }
  }

  /**
   * Get multisig info for display
   */
  async getMultisigInfo(): Promise<{
    address: string;
    shortAddress: string;
    threshold: number;
    members: number;
    transactionIndex: number;
  }> {
    try {
      const multisigAccount = await multisig.accounts.Multisig.fromAccountAddress(
        this.connection,
        this.multisigPDA
      );

      const address = this.multisigPDA.toBase58();
      return {
        address,
        shortAddress: shortenAddress(address),
        threshold: multisigAccount.threshold,
        members: multisigAccount.members.length,
        transactionIndex: Number(multisigAccount.transactionIndex),
      };
    } catch (error) {
      if (error instanceof Error) {
        throw new Error(`Unable to fetch multisig info: ${error.message}`);
      } else {
        throw new Error(`Unable to fetch multisig info: ${error}`);
      }
    }
  }

  /**
   * Get all members of the multisig with their permissions
   * @returns Array of MultisigMember objects with parsed permissions
   */
  async getMembers(): Promise<MultisigMember[]> {
    try {
      const multisigAccount = await multisig.accounts.Multisig.fromAccountAddress(
        this.connection,
        this.multisigPDA
      );

      return parseMultisigMembers(multisigAccount.members);
    } catch (error) {
      if (error instanceof Error) {
        throw new Error(`Unable to fetch multisig members: ${error.message}`);
      } else {
        throw new Error(`Unable to fetch multisig members: ${error}`);
      }
    }
  }

  /**
   * Get the public keys of all multisig members
   * @returns Array of PublicKey objects for each member
   */
  async getMemberKeys(): Promise<PublicKey[]> {
    const members = await this.getMembers();
    return members.map((m) => m.key);
  }

  /**
   * Check if a wallet is a member of this multisig
   * @param walletAddress The wallet address to check (PublicKey or string)
   * @returns true if the wallet is a member, false otherwise
   */
  async isMember(walletAddress: PublicKey | string): Promise<boolean> {
    const pubkey = typeof walletAddress === "string" ? new PublicKey(walletAddress) : walletAddress;
    const members = await this.getMembers();
    return members.some((m) => m.key.equals(pubkey));
  }

  /**
   * Get member details for a specific wallet if they are a member
   * @param walletAddress The wallet address to look up (PublicKey or string)
   * @returns MultisigMember if found, null otherwise
   */
  async getMember(walletAddress: PublicKey | string): Promise<MultisigMember | null> {
    const pubkey = typeof walletAddress === "string" ? new PublicKey(walletAddress) : walletAddress;
    const members = await this.getMembers();
    return members.find((m) => m.key.equals(pubkey)) || null;
  }

  /**
   * Get full multisig details including all members
   * @returns MultisigDetails object with complete multisig information
   */
  async getMultisigDetails(): Promise<MultisigDetails> {
    try {
      const multisigAccount = await multisig.accounts.Multisig.fromAccountAddress(
        this.connection,
        this.multisigPDA
      );

      return {
        address: this.multisigPDA.toBase58(),
        vaultAddress: this.vaultPDA.toBase58(),
        threshold: multisigAccount.threshold,
        members: parseMultisigMembers(multisigAccount.members),
        transactionIndex: Number(multisigAccount.transactionIndex),
        timeLock: multisigAccount.timeLock,
        configAuthority: multisigAccount.configAuthority.toBase58(),
      };
    } catch (error) {
      if (error instanceof Error) {
        throw new Error(`Unable to fetch multisig details: ${error.message}`);
      } else {
        throw new Error(`Unable to fetch multisig details: ${error}`);
      }
    }
  }
}

/**
 * Parse raw squads members into MultisigMember format with parsed permissions
 */
function parseMultisigMembers(members: SquadsMember[]): MultisigMember[] {
  return members.map((member) => {
    const mask = member.permissions.mask;
    return {
      key: member.key,
      permissionsMask: mask,
      canInitiate: (mask & MultisigPermission.Initiate) !== 0,
      canVote: (mask & MultisigPermission.Vote) !== 0,
      canExecute: (mask & MultisigPermission.Execute) !== 0,
    };
  });
}

/**
 * Create a multisig service instance
 */
export function createMultisigService(
  connection: Connection,
  multisigAddress: string,
  wallet: any
): MultisigService {
  return new MultisigService(connection, new PublicKey(multisigAddress), wallet);
}

/**
 * Get the vault PDA for a multisig address
 * @param multisigAddress The multisig PDA address
 * @param vaultIndex The vault index (default: 0)
 * @returns The vault PDA public key
 */
export function getMultisigVaultPda(
  multisigAddress: PublicKey | string,
  vaultIndex: number = 0
): PublicKey {
  const multisigPda =
    typeof multisigAddress === "string" ? new PublicKey(multisigAddress) : multisigAddress;
  const [vaultPda] = multisig.getVaultPda({
    multisigPda,
    index: vaultIndex,
  });
  return vaultPda;
}

/**
 * Fetch multisig members directly without creating a full service
 * Useful for checking membership without needing to sign transactions
 *
 * @param connection Solana connection
 * @param multisigAddress The multisig PDA address (PublicKey or string)
 * @returns Array of MultisigMember objects
 */
export async function fetchMultisigMembers(
  connection: Connection,
  multisigAddress: PublicKey | string
): Promise<MultisigMember[]> {
  const multisigPda =
    typeof multisigAddress === "string" ? new PublicKey(multisigAddress) : multisigAddress;

  try {
    const multisigAccount = await multisig.accounts.Multisig.fromAccountAddress(
      connection,
      multisigPda
    );

    return parseMultisigMembers(multisigAccount.members);
  } catch (error) {
    if (error instanceof Error) {
      throw new Error(`Unable to fetch multisig members: ${error.message}`);
    } else {
      throw new Error(`Unable to fetch multisig members: ${error}`);
    }
  }
}

/**
 * Check if a wallet is a member of a multisig
 * Standalone function that doesn't require creating a MultisigService
 *
 * @param connection Solana connection
 * @param multisigAddress The multisig PDA address (PublicKey or string)
 * @param walletAddress The wallet to check (PublicKey or string)
 * @returns true if the wallet is a member, false otherwise
 */
export async function isMultisigMember(
  connection: Connection,
  multisigAddress: PublicKey | string,
  walletAddress: PublicKey | string
): Promise<boolean> {
  const walletPubkey =
    typeof walletAddress === "string" ? new PublicKey(walletAddress) : walletAddress;
  const members = await fetchMultisigMembers(connection, multisigAddress);
  return members.some((m) => m.key.equals(walletPubkey));
}

/**
 * Fetch full multisig details including all members
 * Standalone function that doesn't require creating a MultisigService
 *
 * @param connection Solana connection
 * @param multisigAddress The multisig PDA address (PublicKey or string)
 * @returns MultisigDetails object with complete multisig information
 */
export async function fetchMultisigDetails(
  connection: Connection,
  multisigAddress: PublicKey | string
): Promise<MultisigDetails> {
  const multisigPda =
    typeof multisigAddress === "string" ? new PublicKey(multisigAddress) : multisigAddress;
  const vaultPda = getMultisigVaultPda(multisigPda);

  try {
    const multisigAccount = await multisig.accounts.Multisig.fromAccountAddress(
      connection,
      multisigPda
    );

    return {
      address: multisigPda.toBase58(),
      vaultAddress: vaultPda.toBase58(),
      threshold: multisigAccount.threshold,
      members: parseMultisigMembers(multisigAccount.members),
      transactionIndex: Number(multisigAccount.transactionIndex),
      timeLock: multisigAccount.timeLock,
      configAuthority: multisigAccount.configAuthority.toBase58(),
    };
  } catch (error) {
    if (error instanceof Error) {
      throw new Error(`Unable to fetch multisig details: ${error.message}`);
    } else {
      throw new Error(`Unable to fetch multisig details: ${error}`);
    }
  }
}
