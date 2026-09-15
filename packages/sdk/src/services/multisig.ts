import {
  Connection,
  PublicKey,
  Transaction,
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

      // Create a more descriptive URL for the specific proposal
      const proposalUrl = `https://app.squads.so/squads/${this.vaultPDA.toBase58()}/transactions/${nextTransactionIndex}`;
      const shortUrl = `squads.so/...${shortenAddress(
        this.vaultPDA.toBase58()
      )}/tx-${nextTransactionIndex}`;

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
   * Creates a batch that couples multiple vault transactions under a single proposal
   * Automatically handles transaction size limits by splitting into multiple transactions
   *
   * @param instructions - Either a flat array of instructions (each becomes its own transaction)
   *                      or an array of instruction arrays (each inner array becomes one transaction)
   * @param memo - Description for the batch
   * @param vaultIndex - Vault index to use
   */
  async proposeBatch(
    instructions: TransactionInstruction[] | TransactionInstruction[][],
    memo: string,
    vaultIndex: number = 0
  ): Promise<MultisigBatchResult> {
    try {
      // Get the multisig account to get the current transaction index
      const multisigAccount = await multisig.accounts.Multisig.fromAccountAddress(
        this.connection,
        this.multisigPDA
      );

      const batchIndex = BigInt(multisigAccount.transactionIndex.toString()) + 1n;
      const recentBlockhash = (await this.connection.getLatestBlockhash()).blockhash;

      // Step 1: Create batch and proposal in first transaction
      const batchCreateIx = multisig.instructions.batchCreate({
        multisigPda: this.multisigPDA,
        batchIndex: batchIndex,
        creator: this.wallet.publicKey,
        vaultIndex: vaultIndex,
        memo: memo,
      });

      const proposalCreateIx = multisig.instructions.proposalCreate({
        multisigPda: this.multisigPDA,
        transactionIndex: batchIndex,
        creator: this.wallet.publicKey,
        isDraft: true,
      });

      // Send batch creation transaction
      const initTx = new Transaction().add(batchCreateIx, proposalCreateIx);
      initTx.feePayer = this.wallet.publicKey;
      initTx.recentBlockhash = recentBlockhash;

      if (this.wallet && this.wallet.signTransaction) {
        const signedInitTx = await this.wallet.signTransaction(initTx);
        const initSignature = await this.connection.sendRawTransaction(signedInitTx.serialize());
        const initSig = await this.connection.confirmTransaction(initSignature, "confirmed");
        log.debug("proposeBatch:initSig:", initSig);
      } else {
        throw new Error("No wallet provided for signing the batch transaction");
      }

      // Step 2: Add transactions to batch in multiple transactions if needed
      const batchAddInstructions: TransactionInstruction[] = [];

      // Normalize instructions to array of arrays
      const instructionGroups: TransactionInstruction[][] =
        instructions.length === 0
          ? []
          : Array.isArray(instructions[0])
          ? (instructions as TransactionInstruction[][])
          : (instructions as TransactionInstruction[]).map((ix) => [ix]);

      for (let i = 0; i < instructionGroups.length; i++) {
        const instructionGroup = instructionGroups[i];
        const transactionIndex = i + 1; // Batch transaction index starts at 1

        const message = new TransactionMessage({
          payerKey: this.vaultPDA,
          recentBlockhash: recentBlockhash, // do we need to fetch this again?
          instructions: instructionGroup,
        });

        const batchAddIx = multisig.instructions.batchAddTransaction({
          multisigPda: this.multisigPDA,
          batchIndex: batchIndex,
          vaultIndex: vaultIndex,
          transactionIndex: transactionIndex,
          member: this.wallet.publicKey,
          transactionMessage: message,
          ephemeralSigners: 0,
        });

        batchAddInstructions.push(batchAddIx);
      }

      // Split batchAdd instructions into chunks that fit within transaction limits
      const instructionChunks = this.chunkInstructionsForTransaction(batchAddInstructions);

      // Step 3: Activate the proposal (built now so we can batch-sign everything)
      const proposalActivateIx = multisig.instructions.proposalActivate({
        multisigPda: this.multisigPDA,
        transactionIndex: batchIndex,
        member: this.wallet.publicKey,
      });

      // Build all remaining transactions (batchAdd chunks + activate) up-front
      // so they can be signed in a single wallet prompt via signAllTransactions.
      const { blockhash: batchBlockhash } = await this.connection.getLatestBlockhash();

      const chunkTxs: Transaction[] = [];
      for (const chunk of instructionChunks) {
        const tx = new Transaction().add(...chunk);
        tx.feePayer = this.wallet.publicKey;
        tx.recentBlockhash = batchBlockhash;
        chunkTxs.push(tx);
      }

      const activateTx = new Transaction().add(proposalActivateIx);
      activateTx.feePayer = this.wallet.publicKey;
      activateTx.recentBlockhash = batchBlockhash;

      const allTxs = [...chunkTxs, activateTx];

      // Sign all at once — single wallet popup when signAllTransactions is
      // supported (e.g. Phantom), sequential fallback otherwise.
      let signedTxs: Transaction[];
      if (this.wallet.signAllTransactions) {
        signedTxs = await this.wallet.signAllTransactions(allTxs);
      } else {
        signedTxs = [];
        for (const tx of allTxs) {
          signedTxs.push(await this.wallet.signTransaction(tx));
        }
      }

      // Send batchAdd transactions sequentially (order matters for indices)
      for (let i = 0; i < signedTxs.length - 1; i++) {
        const sig = await this.connection.sendRawTransaction(signedTxs[i].serialize());
        await this.connection.confirmTransaction(sig, "confirmed");
        log.debug("proposeBatch:instructionTx:", i, sig);
      }

      // Send activate transaction last
      const activateSignature = await this.connection.sendRawTransaction(
        signedTxs[signedTxs.length - 1].serialize()
      );
      const finalConfirmation = await this.connection.confirmTransaction(activateSignature);
      log.debug("proposeBatch:Final confirmation:", finalConfirmation);

      // Create URL for the batch proposal
      const proposalUrl = `https://app.squads.so/squads/${this.vaultPDA.toBase58()}/transactions/${batchIndex}`;
      const shortUrl = `squads.so/...${shortenAddress(this.vaultPDA.toBase58())}/tx-${batchIndex}`;

      return {
        batchIndex: batchIndex,
        multisigPda: this.multisigPDA,
        proposalUrl,
        shortUrl,
        transactionsAdded: instructionGroups.length,
        signature: activateSignature,
      };
    } catch (error) {
      if (error instanceof Error) {
        throw new Error(`Multisig batch proposal failed: ${error.message}`);
      } else {
        throw new Error(`Multisig batch proposal failed: ${error}`);
      }
    }
  }

  /**
   * Chunk instructions into groups that fit within Solana transaction limits
   * Uses conservative chunking - one batchAdd instruction per transaction to avoid size issues
   * We can update this here to be more efficient if we want later.
   */
  private chunkInstructionsForTransaction(
    instructions: TransactionInstruction[]
  ): TransactionInstruction[][] {
    // For maximum safety and simplicity, put each batchAdd instruction in its own transaction
    // This ensures we never hit transaction size limits while still being efficient
    return instructions.map((ix) => [ix]);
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
