import { PublicKey, TransactionInstruction } from '@solana/web3.js';
import { 
  createSetAuthorityInstruction,
  AuthorityType,
  TOKEN_PROGRAM_ID
} from '@solana/spl-token';
import { BaseCommand } from "../../../../../shared/commands/base-command";

export class TransferTokenAuthorityCommand extends BaseCommand {
  
  async execute(newAuthority: string): Promise<void> {
    try {
      const mint = this.networkConstants.CRNCH_TOKEN;
      
      // Determine the new authority - use provided address or multisig vault
      console.log("sdf", newAuthority);
      const newAuthorityPubkey = new PublicKey(newAuthority);
      
      this.displayAction("Transferring token authority", `to ${newAuthorityPubkey}`);
      
      console.table({
        "Token Mint": mint.toBase58(),
        "Current Authority": this.getSigner().toBase58(),
        "New Authority": newAuthorityPubkey.toBase58(),
        "Authority Type": "Mint & Freeze"
      });

      // Create instructions for transferring authorities
      const instructions = await this.createTransferAuthorityInstructions(
        mint, 
        newAuthorityPubkey
      );
      
      // Execute or propose instructions
      await this.executeOrProposeInstructions(
        async () => instructions,
        `Transfer mint and freeze authority to ${newAuthorityPubkey}`
      );
      
      this.displayActionComplete("Token authorities transferred", this.isMultisigMode());
      
    } catch (error) {
      console.error("❌ Error transferring token authority:", error);
      throw error;
    }
  }

  private async createTransferAuthorityInstructions(
    mint: PublicKey,
    newAuthority: PublicKey | null
  ): Promise<TransactionInstruction[]> {
    const instructions: TransactionInstruction[] = [];
    const currentAuthority = this.getSigner();

    // Transfer mint authority
    const transferMintAuthorityIx = createSetAuthorityInstruction(
      mint,                    // mint
      currentAuthority,        // current authority
      AuthorityType.MintTokens,// authority type
      newAuthority,            // new authority
      [],                      // multi signers (empty for single signer)
      TOKEN_PROGRAM_ID         // program ID
    );

    // Transfer freeze authority  
    const transferFreezeAuthorityIx = createSetAuthorityInstruction(
      mint,                      // mint
      currentAuthority,          // current authority
      AuthorityType.FreezeAccount,// authority type
      newAuthority,              // new authority
      [],                        // multi signers (empty for single signer)
      TOKEN_PROGRAM_ID           // program ID
    );

    instructions.push(transferMintAuthorityIx);
    instructions.push(transferFreezeAuthorityIx);

    console.log(`📝 Created ${instructions.length} authority transfer instructions:`);
    console.log(`   1. Transfer mint authority`);
    console.log(`   2. Transfer freeze authority`);

    return instructions;
  }

  /**
   * Alternative method to transfer only mint authority (not freeze)
   */
  async executeMintAuthorityOnly(newAuthority?: string): Promise<void> {
    try {
      const mint = this.networkConstants.CRNCH_TOKEN;
      
      let newAuthorityPubkey: PublicKey | null;
      let authorityDescription: string;
      
      if (newAuthority) {
        newAuthorityPubkey = new PublicKey(newAuthority);
        authorityDescription = newAuthority;
      } else if (this.isMultisigMode()) {
        newAuthorityPubkey = this.multisigService!.getVaultPDA();
        authorityDescription = `Multisig Vault (${newAuthorityPubkey.toBase58()})`;
      } else {
        throw new Error("No new authority specified. Provide an address or use --multisig mode.");
      }
      
      this.displayAction("Transferring mint authority only", `to ${authorityDescription}`);
      
      // Create instruction for transferring only mint authority
      const transferMintAuthorityIx = createSetAuthorityInstruction(
        mint,
        this.getSigner(),
        AuthorityType.MintTokens,
        newAuthorityPubkey,
        [],
        TOKEN_PROGRAM_ID
      );
      
      // Execute or propose instruction
      await this.executeOrProposeInstructions(
        async () => [transferMintAuthorityIx],
        `Transfer mint authority to ${authorityDescription}`
      );
      
      this.displayActionComplete("Mint authority transferred", this.isMultisigMode());
      
    } catch (error) {
      console.error("❌ Error transferring mint authority:", error);
      throw error;
    }
  }

  /**
   * Method to revoke authority completely (set to null)
   */
  async revokeAuthority(authorityType: 'mint' | 'freeze' | 'both' = 'both'): Promise<void> {
    try {
      const mint = this.networkConstants.CRNCH_TOKEN;
      const instructions: TransactionInstruction[] = [];
      
      if (authorityType === 'mint' || authorityType === 'both') {
        const revokeMintIx = createSetAuthorityInstruction(
          mint,
          this.getSigner(),
          AuthorityType.MintTokens,
          null, // Setting to null revokes the authority
          [],
          TOKEN_PROGRAM_ID
        );
        instructions.push(revokeMintIx);
      }
      
      if (authorityType === 'freeze' || authorityType === 'both') {
        const revokeFreezeIx = createSetAuthorityInstruction(
          mint,
          this.getSigner(),
          AuthorityType.FreezeAccount,
          null, // Setting to null revokes the authority
          [],
          TOKEN_PROGRAM_ID
        );
        instructions.push(revokeFreezeIx);
      }
      
      this.displayAction("Revoking token authority", `${authorityType} authority`);
      
      await this.executeOrProposeInstructions(
        async () => instructions,
        `Revoke ${authorityType} authority for token ${mint.toBase58()}`
      );
      
      this.displayActionComplete(`${authorityType} authority revoked`, this.isMultisigMode());
      
    } catch (error) {
      console.error("❌ Error revoking token authority:", error);
      throw error;
    }
  }
}