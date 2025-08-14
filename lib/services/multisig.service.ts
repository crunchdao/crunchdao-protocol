import { Connection, PublicKey, Transaction, TransactionMessage, VersionedTransaction, TransactionInstruction, Keypair, SendTransactionError } from "@solana/web3.js";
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
      console.log(`Creating TransactionMessage with payer: `);
      console.log(`${this.wallet.publicKey.toBase58()}`);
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
        // Partially sign with fee payer if needed
        // if (this.wallet.signTransaction) {
        //   proposalTx.sign(this.wallet);
        // }
        
        // Sign with wallet
        const signedTx = await this.wallet.signTransaction(proposalTx);
        
        // Send the signed transaction
        const signature = await this.connection.sendRawTransaction(signedTx.serialize());
        
        // Wait for confirmation
        const confirmation = await this.connection.confirmTransaction(signature, "confirmed");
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

  /**
   * Execute an approved vault transaction via SDK (bypasses CLI meta quirks)
   * Ensures the outer tx has exactly ONE signer (the member/feePayer).
   */
  async executeTransaction(transactionIndex: bigint | number): Promise<string> {
    if (!this.wallet || !this.wallet.signTransaction) {
      throw new Error("Wallet with signTransaction method is required for executing transactions");
    }

    const member = this.wallet.publicKey;         // ← signer we'll actually use
    const multisigPda = this.multisigAddress;
  
    const { instruction: ix } = await multisig.instructions.vaultTransactionExecute({
      connection: this.connection,
      multisigPda,
      transactionIndex: BigInt(transactionIndex),
      member,                                     // ← must equal signer
    });

    const { blockhash } = await this.connection.getLatestBlockhash();
    const msg = new TransactionMessage({
      payerKey: member,                           // ← must equal signer
      recentBlockhash: blockhash,
      instructions: [ix],
    }).compileToV0Message();
  
    const vtx = new VersionedTransaction(msg);
    
    // Use the wallet's signTransaction method instead of direct signing
    const signedVtx = await this.wallet.signTransaction(vtx);
  
    try {
      const sig = await this.connection.sendRawTransaction(signedVtx.serialize(), { skipPreflight: false });
      await this.connection.confirmTransaction(sig, "confirmed");
      return sig;
    } catch (e: any) {
      console.error(`💥 Transaction execution failed:`, e);
      
      // Check if it's a SendTransactionError for detailed logs
      if (e instanceof SendTransactionError) {
        console.error(`📋 Full transaction logs from SendTransactionError:`);
        try {
          const logs = await e.getLogs(this.connection);
          if (logs && logs.length > 0) {
            logs.forEach((log: string, index: number) => {
              console.error(`  ${index + 1}: ${log}`);
            });
          } else {
            console.error(`  No logs available`);
          }
        } catch (logError) {
          console.error(`  Failed to get logs:`, logError);
        }
        
        // Also log other SendTransactionError properties
        if (e.message) {
          console.error(`❌ Error message: ${e.message}`);
        }
      } else {
        // Fallback for other error types
        if (e?.logs) {
          console.error(`📋 Transaction logs (fallback):`);
          e.logs.forEach((log: string, index: number) => {
            console.error(`  ${index + 1}: ${log}`);
          });
        }
        
        if (e?.message) {
          console.error(`❌ Error message: ${e.message}`);
        }
        
        if (e?.code) {
          console.error(`🔢 Error code: ${e.code}`);
        }
      }
      
      // Re-throw with more context
      throw new Error(`Execute transaction failed: ${e?.message || e}`);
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