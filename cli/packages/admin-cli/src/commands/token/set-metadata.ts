import { PublicKey, TransactionInstruction, Transaction } from '@solana/web3.js';
import { 
  createCreateMetadataAccountV3Instruction,
  createUpdateMetadataAccountV2Instruction,
  PROGRAM_ID as TOKEN_METADATA_PROGRAM_ID,
  DataV2,
  UpdateMetadataAccountArgsV2,
  UpdateMetadataAccountV2InstructionAccounts,
  UpdateMetadataAccountV2InstructionArgs
} from '@metaplex-foundation/mpl-token-metadata';
import { BaseCommand } from "../../../../../shared/commands/base-command";

export class SetTokenMetadataCommand extends BaseCommand {
  
  async execute(): Promise<void> {
    try {
      console.log("networkConstants", this.networkConstants);
      const mint = this.networkConstants.CRNCH_TOKEN;
      
      // Define metadata for CRNCH token
      const metadataData = {
        name: "Crunch Protocol123",
        symbol: "CRNCH",
        uri: "https://uploader.irys.xyz/4KDnM3sfEApLmBkSDFYwsmd2C78Mhpb8FYCrRuufKzrA",
        sellerFeeBasisPoints: 0,
        creators: null,
        collection: null,
        uses: null,
      };
      
      this.displayAction("Setting token metadata", metadataData.symbol);
      
      console.table(metadataData);
      
      // Create instructions for setting metadata
      const instructions = await this.createSetMetadataInstructions(new PublicKey("7AShyaZ2YT7fRwSrxkoK8wMUbGLFsUfDTnuyHX7dQ1b7"), metadataData);
      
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
    let createMetadataInstruction: TransactionInstruction;
    try {
      if(false) {
        createMetadataInstruction = createCreateMetadataAccountV3Instruction(
          {
            metadata: metadataPDA,
            mint: mint,
            mintAuthority: this.getSigner(),
            payer: this.provider.wallet.publicKey,
            updateAuthority: this.getSigner(),
          },
          {
            createMetadataAccountArgsV3: {
              collectionDetails: null,
              data: metadataData,
              isMutable: true,
            },
          }
        );
      } else {
        const metadata: UpdateMetadataAccountArgsV2 = {
          data: metadataData,
          updateAuthority: this.getSigner(),
          primarySaleHappened: false,
          isMutable: true,
        }
        const data: UpdateMetadataAccountV2InstructionArgs = {
          updateMetadataAccountArgsV2: metadata
        }
        createMetadataInstruction = createUpdateMetadataAccountV2Instruction(
          {
            metadata: metadataPDA,
            updateAuthority: this.getSigner(),
          },
          data
        )
      }
    } catch (error) {
      console.log("error, updating metadata instead");
      
    }
    

    return [createMetadataInstruction];
  }
}