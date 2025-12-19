import { PublicKey, TransactionInstruction } from "@solana/web3.js";
import {
  createUpdateMetadataAccountV2Instruction,
  PROGRAM_ID as TOKEN_METADATA_PROGRAM_ID,
  UpdateMetadataAccountArgsV2,
  UpdateMetadataAccountV2InstructionArgs,
} from "@metaplex-foundation/mpl-token-metadata";
import { BaseCommand } from "@crunchdao/shared-cli";

export class SetTokenMetadataCommand extends BaseCommand {
  async execute(): Promise<void> {
    try {
      const mint = this.networkConstants.CRNCH_TOKEN;

      // Define metadata for CRNCH token
      const metadataData = {
        name: "Crunch Protocol",
        symbol: "CRNCH",
        uri: "https://indigo-blank-snail-744.mypinata.cloud/ipfs/bafkreify3ssdok7bwar7sy4tezmhjb7jgqkdc6iuveyp6xasodxeskxhky",
        sellerFeeBasisPoints: 0,
        creators: null,
        collection: null,
        uses: null,
      };

      this.displayAction(`Setting token metadata for ${metadataData.symbol} at ${mint.toBase58()}`);

      console.table(metadataData);

      // Create instructions for setting metadata
      const instructions = await this.createSetMetadataInstructions(mint, metadataData);

      // Execute or propose instructions
      await this.executeOrProposeInstructions(
        async () => instructions,
        `Set metadata for ${metadataData.name} (${metadataData.symbol})`
      );

      this.displayActionComplete("Token metadata set", this.isMultisigMode());
    } catch (error) {
      console.error("❌ Error setting token metadata:", error);
      throw error;
    }
  }

  private async createSetMetadataInstructions(
    mint: PublicKey,
    metadataData: any
  ): Promise<TransactionInstruction[]> {
    // Derive metadata PDA
    const [metadataPDA] = PublicKey.findProgramAddressSync(
      [Buffer.from("metadata"), TOKEN_METADATA_PROGRAM_ID.toBuffer(), mint.toBuffer()],
      TOKEN_METADATA_PROGRAM_ID
    );

    // Create metadata account instruction
    let createMetadataInstruction: TransactionInstruction | undefined;
    try {
      const metadata: UpdateMetadataAccountArgsV2 = {
        data: metadataData,
        updateAuthority: this.getSigner(),
        primarySaleHappened: false,
        isMutable: true,
      };
      const data: UpdateMetadataAccountV2InstructionArgs = {
        updateMetadataAccountArgsV2: metadata,
      };
      createMetadataInstruction = createUpdateMetadataAccountV2Instruction(
        {
          metadata: metadataPDA,
          updateAuthority: this.getSigner(),
        },
        data
      );
    } catch {
      console.log("error, updating metadata instead");
    }

    if (!createMetadataInstruction) {
      throw new Error("Failed to create metadata instruction.");
    }

    return [createMetadataInstruction];
  }
}
