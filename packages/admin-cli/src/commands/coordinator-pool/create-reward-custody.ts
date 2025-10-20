import { BaseCommand } from "@crunchdao/shared-cli";
import { getCoordinatorPoolConfig, getCoordinatorPoolConfigPDA } from "@crunchdao/sdk";
import { getAssociatedTokenAddressSync, createAssociatedTokenAccountInstruction } from "@solana/spl-token";
import { Transaction } from "@solana/web3.js";

export class CreateRewardCustodyCommand extends BaseCommand {
  async execute(): Promise<void> {
    try {
      this.displayAction("Creating coordinator pool reward custody token account");

      // Get the coordinator pool config
      const configPDA = await getCoordinatorPoolConfigPDA(this.coordinatorPoolProgram);
      const config = await getCoordinatorPoolConfig(this.coordinatorPoolProgram);

      console.log(`Coordinator Pool Config: ${configPDA.toBase58()}`);
      console.log(`CRNCH Mint: ${config.crnchMint.toBase58()}`);

      // Derive the ATA for the coordinator pool config
      const rewardCustodyATA = getAssociatedTokenAddressSync(
        config.crnchMint,
        configPDA,
        true // allowOwnerOffCurve - PDA can be owner
      );

      console.log(`Reward Custody ATA: ${rewardCustodyATA.toBase58()}`);

      // Check if account already exists
      const accountInfo = await this.provider.connection.getAccountInfo(rewardCustodyATA);

      if (accountInfo) {
        console.log("✅ Reward custody account already exists");
        return;
      }

      // Create the associated token account
      const createATAIx = createAssociatedTokenAccountInstruction(
        this.provider.wallet.publicKey, // payer
        rewardCustodyATA, // ata
        configPDA, // owner (the config PDA)
        config.crnchMint // mint
      );

      const transaction = new Transaction().add(createATAIx);
      const signature = await this.provider.sendAndConfirm(transaction);

      this.displayActionComplete(`Reward custody created: ${signature}`);
      console.log(`ATA Address: ${rewardCustodyATA.toBase58()}`);

    } catch (error) {
      console.error("❌ Error creating reward custody account:", error);
      throw error;
    }
  }
}
