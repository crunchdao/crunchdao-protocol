import { PublicKey, TransactionInstruction } from "@solana/web3.js";
import {
  createCreateMetadataAccountV3Instruction,
  createUpdateMetadataAccountV2Instruction,
  PROGRAM_ID as TOKEN_METADATA_PROGRAM_ID,
  DataV2,
  Metadata,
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
        uri: "https://indigo-blank-snail-744.mypinata.cloud/ipfs/bafkreicacy6idaqed4ypj2ridrxz3ngvbhlkemhq44oivd4iobz4lthmle",
        sellerFeeBasisPoints: 0,
        creators: null,
        collection: null,
        uses: null,
      };

      this.displayAction(`Setting token metadata for ${metadataData.symbol} at ${mint.toBase58()}`);

      console.table(metadataData);

      // Create instructions for setting metadata
      //console.log(metadataData);
      //return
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

    // Check if metadata account exists and has proper data
    let metadataExists = false;
    let hasProperData = false;
    try {
      const accountInfo = await this.provider.connection.getAccountInfo(metadataPDA);
      if (accountInfo && accountInfo.data.length > 0) {
        metadataExists = true;
        try {
          const metadata = Metadata.deserialize(accountInfo.data)[0];
          // Check if it has actual data (not just empty/default)
          hasProperData = !!(metadata.data.name || metadata.data.symbol || metadata.data.uri);
          console.log(`📖 Found existing metadata account (hasData: ${hasProperData})`);
        } catch (err) {
          console.log("⚠️  Metadata exists but cannot deserialize", err);
        }
      }
    } catch (error) {
      console.log("⚠️  No existing metadata account found", error);
    }

    // Create the DataV2 structure
    const dataV2: DataV2 = {
      name: metadataData.name,
      symbol: metadataData.symbol,
      uri: metadataData.uri,
      sellerFeeBasisPoints: metadataData.sellerFeeBasisPoints,
      creators: metadataData.creators,
      collection: metadataData.collection,
      uses: metadataData.uses,
    };

    let metadataIx: TransactionInstruction;

    if (metadataExists) {
      // Update existing metadata account (even if it has empty data)
      console.log("📝 Updating existing metadata account");
      metadataIx = createUpdateMetadataAccountV2Instruction(
        {
          metadata: metadataPDA,
          updateAuthority: this.getSigner(),
        },
        {
          updateMetadataAccountArgsV2: {
            data: dataV2,
            updateAuthority: null, // Don't change update authority
            primarySaleHappened: null, // Don't change primary sale
            isMutable: null, // Don't change mutability
          },
        }
      );
    } else {
      // Create new metadata account
      console.log("📝 Creating new metadata account");
      metadataIx = createCreateMetadataAccountV3Instruction(
        {
          metadata: metadataPDA,
          mint: mint,
          mintAuthority: this.getSigner(),
          payer: this.getSigner(),
          updateAuthority: this.getSigner(),
        },
        {
          createMetadataAccountArgsV3: {
            data: dataV2,
            isMutable: true,
            collectionDetails: null,
          },
        }
      );
    }

    return [metadataIx];
  }
}
