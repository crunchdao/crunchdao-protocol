import { Connection, PublicKey, Transaction, TransactionMessage, VersionedTransaction, TransactionInstruction, Keypair, SendTransactionError } from "@solana/web3.js";
import * as multisig from "@sqds/multisig";
import CoordinatorIDL from "../../target/idl/coordinator.json";
import * as anchor from "@coral-xyz/anchor";
import { Coordinator } from "../../target/types/coordinator";
import { ConfigManager } from "../../cli/shared/config";
import { createAnchorProvider } from "../../cli/shared/providers";

export interface MultisigProposalResult {
  transactionIndex: bigint;
  multisigPda: PublicKey;
  proposalUrl: string;
}

export class MultisigService {
  private vaultAddress: PublicKey;
  
  constructor(
    private connection: Connection,
    private multisigAddress: PublicKey,
    private wallet?: any // Optional wallet for signing transactions
  ) {
    // Get vault PDA
    const [vaultPda] = multisig.getVaultPda({
      multisigPda: this.multisigAddress,
      index: 0,
    });
    this.vaultAddress = vaultPda;
  }

  /**
   * Get the multisig address
   */
  get multisigPda(): PublicKey {
    return this.multisigAddress;
  }

  get vaultPda(): PublicKey {
    return this.vaultPda;
  }

  /**
   * Propose a transaction to the multisig
   */
  async proposeTransaction(
    instructions: TransactionInstruction[],
    vaultIndex: number = 0,
  ): Promise<MultisigProposalResult> {

    try {
      // Get the multisig account to get the current transaction index
      const multisigAccount = await multisig.accounts.Multisig.fromAccountAddress(
        this.connection,
        this.multisigAddress
      );

      const nextTransactionIndex = BigInt(multisigAccount.transactionIndex.toString()) + 1n;
  
      const message = new TransactionMessage({
        payerKey: this.wallet.publicKey,
        recentBlockhash: (await this.connection.getLatestBlockhash()).blockhash,
        instructions: instructions,
      });

      // Create vault transaction
      const createVaultTransactionIx = multisig.instructions.vaultTransactionCreate({
        multisigPda: this.multisigAddress,
        transactionIndex: nextTransactionIndex,
        creator: this.wallet.publicKey,
        vaultIndex: vaultIndex,
        ephemeralSigners: 0,
        transactionMessage: message,
        memo: "Accept coordinator authority via CLI",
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
      
      const proposalUrl = `https://v4.squads.so/dashboard/${this.multisigAddress.toBase58()}`;

      console.log("Transaction message:", message.compileToV0Message().staticAccountKeys.map(k => k.toBase58()));
      console.log("Vault transaction instruction:", createVaultTransactionIx.keys.map(k => k.pubkey.toBase58()));

      return {
        transactionIndex: nextTransactionIndex,
        multisigPda: this.multisigAddress,
        proposalUrl,
      };
    } catch (error) {
      throw new Error(`Failed to propose transaction to multisig: ${error}`);
    }
  }

  /**
   * Get multisig info for display
   */
  async getMultisigInfo(): Promise<{
    address: string;
    threshold: number;
    members: number;
    transactionIndex: number;
  }> {
    try {
      const multisigAccount = await multisig.accounts.Multisig.fromAccountAddress(
        this.connection,
        this.multisigAddress
      );

      return {
        address: this.multisigAddress.toBase58(),
        threshold: multisigAccount.threshold,
        members: multisigAccount.members.length,
        transactionIndex: Number(multisigAccount.transactionIndex),
      };
    } catch (error) {
      throw new Error(`Failed to get multisig info: ${error}`);
    }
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