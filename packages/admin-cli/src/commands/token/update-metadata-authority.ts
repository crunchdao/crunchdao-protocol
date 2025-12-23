import { PublicKey, TransactionInstruction } from "@solana/web3.js";
import {
  createUpdateMetadataAccountV2Instruction,
  PROGRAM_ID as TOKEN_METADATA_PROGRAM_ID,
} from "@metaplex-foundation/mpl-token-metadata";
import { BaseCommand } from "@crunchdao/shared-cli";

export class UpdateMetadataAuthorityCommand extends BaseCommand {
  /**
   * Transfer metadata update authority to a new authority
   */
  async execute(newAuthority: string): Promise<void> {
    try {
      const mint = this.networkConstants.CRNCH_TOKEN;
      const newAuthorityPubkey = new PublicKey(newAuthority);

      this.displayAction(
        "Transferring metadata update authority",
        `to ${newAuthorityPubkey.toBase58()}`
      );

      console.table({
        "Token Mint": mint.toBase58(),
        "Current Update Authority": this.getSigner().toBase58(),
        "New Update Authority": newAuthorityPubkey.toBase58(),
      });

      // Create instruction for transferring metadata authority
      const instructions = await this.createTransferMetadataAuthorityInstructions(
        mint,
        newAuthorityPubkey
      );

      // Execute or propose instructions
      await this.executeOrProposeInstructions(
        async () => instructions,
        `Transfer metadata update authority to ${newAuthorityPubkey.toBase58()}`
      );

      this.displayActionComplete("Metadata update authority transferred", this.isMultisigMode());
    } catch (error) {
      console.error("❌ Error transferring metadata update authority:", error);
      throw error;
    }
  }

  private async createTransferMetadataAuthorityInstructions(
    mint: PublicKey,
    newAuthority: PublicKey
  ): Promise<TransactionInstruction[]> {
    // Derive metadata PDA
    const [metadataPDA] = PublicKey.findProgramAddressSync(
      [Buffer.from("metadata"), TOKEN_METADATA_PROGRAM_ID.toBuffer(), mint.toBuffer()],
      TOKEN_METADATA_PROGRAM_ID
    );

    // Create update metadata instruction - only updating the authority field
    const updateMetadataIx = createUpdateMetadataAccountV2Instruction(
      {
        metadata: metadataPDA,
        updateAuthority: this.getSigner(),
      },
      {
        updateMetadataAccountArgsV2: {
          data: null, // Don't update metadata content
          updateAuthority: newAuthority, // Transfer to new authority
          primarySaleHappened: null, // Don't change this field
          isMutable: null, // Don't change this field
        },
      }
    );

    console.log("📝 Created metadata authority transfer instruction");

    return [updateMetadataIx];
  }
}
