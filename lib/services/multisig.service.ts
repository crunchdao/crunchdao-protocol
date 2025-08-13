import { Connection, PublicKey, Transaction, TransactionMessage, VersionedTransaction } from "@solana/web3.js";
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
    private feePayer: PublicKey
  ) {}

  /**
   * Propose a transaction to the multisig
   */
  async proposeTransaction(
    instructions: any[],
    vaultIndex: number = 1
  ): Promise<MultisigProposalResult> {
    try {
      // Get the multisig account to get the current transaction index
      const multisigAccount = await multisig.accounts.Multisig.fromAccountAddress(
        this.connection,
        this.multisigAddress
      );

      const nextTransactionIndex = BigInt(Number(multisigAccount.transactionIndex) + 1);

      // Get vault PDA
      const [vaultPda] = multisig.getVaultPda({
        multisigPda: this.multisigAddress,
        index: vaultIndex,
      });

      // Create transaction message
      const transferMessage = new TransactionMessage({
        payerKey: vaultPda,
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
      
      // Note: In a real implementation, you'd need to sign and send this
      // For now, we'll return the information needed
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
  feePayer: PublicKey
): MultisigService {
  return new MultisigService(
    connection,
    new PublicKey(multisigAddress),
    feePayer
  );
}