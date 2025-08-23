import { Connection, PublicKey, Transaction, TransactionMessage, VersionedTransaction, TransactionInstruction, Keypair, SendTransactionError } from "@solana/web3.js";
import * as multisig from "@sqds/multisig";
import CoordinatorIDL from "../../target/idl/coordinator.json";
import * as anchor from "@coral-xyz/anchor";
import { Coordinator } from "../../target/types/coordinator";
import { ConfigManager } from "../../cli/shared/config";
import { createAnchorProvider } from "../../cli/shared/providers";
import { shortenAddress } from "../../cli/shared/utils/address-utils";
import chalk from "chalk";
import Table from "cli-table3";

export interface MultisigProposalResult {
  transactionIndex: bigint;
  multisigPda: PublicKey;
  proposalUrl: string;
  shortUrl?: string;
}

export interface MultisigBatchResult {
  batchIndex: bigint;
  multisigPda: PublicKey;
  proposalUrl: string;
  shortUrl?: string;
  transactionsAdded: number;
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
   * Propose a batch of transactions to the multisig
   * Creates a batch that couples multiple vault transactions under a single proposal
   */
  async proposeBatch(
    instructionSets: TransactionInstruction[][],
    memo: string,
    vaultIndex: number = 0,
  ): Promise<MultisigBatchResult> {
    try {
      // Get the multisig account to get the current transaction index
      const multisigAccount = await multisig.accounts.Multisig.fromAccountAddress(
        this.connection,
        this.multisigPDA
      );

      const batchIndex = BigInt(multisigAccount.transactionIndex.toString()) + 1n;

      // Step 1: Create batch
      const batchCreateIx = multisig.instructions.batchCreate({
        multisigPda: this.multisigPDA,
        batchIndex: batchIndex,
        creator: this.wallet.publicKey,
        vaultIndex: vaultIndex,
        memo: memo,
      });

      // Step 2: Create proposal as draft
      const proposalCreateIx = multisig.instructions.proposalCreate({
        multisigPda: this.multisigPDA,
        transactionIndex: batchIndex,
        creator: this.wallet.publicKey,
        isDraft: true,
      });

      // Step 3: Add transactions to batch
      const batchAddInstructions: TransactionInstruction[] = [];
      for (let i = 0; i < instructionSets.length; i++) {
        const instructions = instructionSets[i];
        const transactionIndex = i + 1; // Batch transaction index starts at 1

        const message = new TransactionMessage({
          payerKey: this.vaultPDA,
          recentBlockhash: (await this.connection.getLatestBlockhash()).blockhash,
          instructions: instructions,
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

      // Step 4: Activate the proposal
      const proposalActivateIx = multisig.instructions.proposalActivate({
        multisigPda: this.multisigPDA,
        transactionIndex: batchIndex,
        member: this.wallet.publicKey,
      });

      // Create and send all instructions in a single transaction
      const allInstructions = [
        batchCreateIx,
        proposalCreateIx,
        ...batchAddInstructions,
        proposalActivateIx
      ];

      const batchTx = new Transaction().add(...allInstructions);
      
      // Set transaction properties
      batchTx.feePayer = this.wallet.publicKey;
      batchTx.recentBlockhash = (await this.connection.getLatestBlockhash()).blockhash;
      
      // Sign and send the batch transaction
      if (this.wallet && this.wallet.signTransaction) {
        const signedTx = await this.wallet.signTransaction(batchTx);
        const signature = await this.connection.sendRawTransaction(signedTx.serialize());
        await this.connection.confirmTransaction(signature, "confirmed");
      } else {
        throw new Error("No wallet provided for signing the batch transaction");
      }
      
      // Create URL for the batch proposal
      const proposalUrl = `https://app.squads.so/squads/${this.vaultPDA.toBase58()}/transactions/${batchIndex}`;
      const shortUrl = `squads.so/...${shortenAddress(this.vaultPDA.toBase58())}/tx-${batchIndex}`;
      
      return {
        batchIndex: batchIndex,
        multisigPda: this.multisigPDA,
        proposalUrl,
        shortUrl,
        transactionsAdded: instructionSets.length,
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
   * Propose a transaction to the multisig
   * Handles taking an instruction and creating a vault transaction proposal that 
   * Will be voted on and executed by the multisig.
   */
  async proposeTransaction(
    instructions: TransactionInstruction[],
    memo: string,
    vaultIndex: number = 0,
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
      
      // Set transaction properties
      proposalTx.feePayer = this.wallet.publicKey;
      proposalTx.recentBlockhash = (await this.connection.getLatestBlockhash()).blockhash;
      
      // Sign and send the proposal transaction
      if (this.wallet && this.wallet.signTransaction) {
        const signedTx = await this.wallet.signTransaction(proposalTx);
        const signature = await this.connection.sendRawTransaction(signedTx.serialize());
        await this.connection.confirmTransaction(signature, "confirmed");
      } else {
        throw new Error("No wallet provided for signing the proposal transaction");
      }
      
      // Create a more descriptive URL for the specific proposal
      const proposalUrl = `https://app.squads.so/squads/${this.vaultPDA.toBase58()}/transactions/${nextTransactionIndex}`;
      const shortUrl = `squads.so/...${shortenAddress(this.vaultPDA.toBase58())}/tx-${nextTransactionIndex}`;
      
      return {
        transactionIndex: nextTransactionIndex,
        multisigPda: this.multisigPDA,
        proposalUrl,
        shortUrl,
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
   * Create a formatted table display for multisig information
   */
  createMultisigInfoTable(info: MultisigDisplayInfo, network: string = 'mainnet'): string {
    const table = new Table({
      chars: { 'top': '', 'top-mid': '', 'top-left': '', 'top-right': '', 'bottom': '', 'bottom-mid': '', 'bottom-left': '', 'bottom-right': '', 'left': '', 'left-mid': '', 'mid': '', 'mid-mid': '', 'right': '', 'right-mid': '', 'middle': ' ' },
      style: { 'padding-left': 2, 'padding-right': 0, border: [], head: [] }
    });
    
    table.push(
      [chalk.yellow('Address:'), shortenAddress(info.address)],
      [chalk.yellow('Threshold:'), chalk.white(`${info.threshold}/${info.members} signatures`)],
      [chalk.yellow('Next TX:'), chalk.white(`#${info.transactionIndex + 1}`)]
    );
    
    return table.toString();
  }
}

/**
 * Create a multisig service instance
 */
export function createMultisigService(
  connection: Connection,
  multisigAddress: string,
  wallet: any
): MultisigService {
  return new MultisigService(
    connection,
    new PublicKey(multisigAddress),
    wallet
  );
}