import { Connection, PublicKey, Transaction, TransactionMessage, VersionedTransaction, TransactionInstruction } from "@solana/web3.js";
import * as multisig from "@sqds/multisig";

export interface MultisigProposalResult {
  transactionIndex: bigint;
  multisigPda: PublicKey;
  proposalUrl: string;
}

export class MultisigService {
  constructor(
    private connection: Connection,
    private multisigAddress: PublicKey,
    private feePayer: PublicKey,
    private wallet?: any // Optional wallet for signing transactions
  ) {}

  /**
   * Get the multisig address
   */
  get multisigPda(): PublicKey {
    return this.multisigAddress;
  }

  /**
   * Propose a transaction to the multisig
   */
  async proposeTransaction(
    instructions: TransactionInstruction[],
    vaultIndex: number = 0,
    customSigner?: PublicKey
  ): Promise<MultisigProposalResult> {
    try {
      // Get the multisig account to get the current transaction index
      const multisigAccount = await multisig.accounts.Multisig.fromAccountAddress(
        this.connection,
        this.multisigAddress
      );

      const nextTransactionIndex = BigInt(multisigAccount.transactionIndex.toString()) + 1n;

      // Get vault PDA
      const [vaultPda] = multisig.getVaultPda({
        multisigPda: this.multisigAddress,
        index: vaultIndex,
      });

      // Create transaction message
      const transferMessage = new TransactionMessage({
        // Use the multisig PDA as the payer to avoid adding an extra signer
        // (authority for your accept instruction is also the multisig PDA)
        payerKey: this.multisigAddress,
        recentBlockhash: (await this.connection.getLatestBlockhash()).blockhash,
        instructions: instructions,
      });

      // Create vault transaction
      const createVaultTransactionIx = multisig.instructions.vaultTransactionCreate({
        multisigPda: this.multisigAddress,
        transactionIndex: nextTransactionIndex,
        creator: this.feePayer,
        vaultIndex: vaultIndex,
        ephemeralSigners: 0,
        transactionMessage: transferMessage,
        memo: "Accept coordinator authority via CLI",
      });

      // Create and send the proposal transaction
      const proposalTx = new Transaction().add(createVaultTransactionIx);
      
      // Set transaction properties
      proposalTx.feePayer = this.feePayer;
      proposalTx.recentBlockhash = (await this.connection.getLatestBlockhash()).blockhash;
      
      // Sign and send the proposal transaction
      if (this.wallet && this.wallet.signTransaction) {
        // Sign the transaction with the wallet
        const signedTx = await this.wallet.signTransaction(proposalTx);
        
        // Send the signed transaction
        const signature = await this.connection.sendRawTransaction(signedTx.serialize());
        
        // Wait for confirmation
        await this.connection.confirmTransaction(signature, "confirmed");
      } else {
        throw new Error("No wallet provided for signing the proposal transaction");
      }
      
      const proposalUrl = `https://v4.squads.so/dashboard/${this.multisigAddress.toBase58()}`;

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
  feePayer: PublicKey,
  wallet?: any
): MultisigService {
  return new MultisigService(
    connection,
    new PublicKey(multisigAddress),
    feePayer,
    wallet
  );
}