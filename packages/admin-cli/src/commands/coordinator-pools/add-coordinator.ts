import { BaseCommand } from "@crunchdao/shared-cli";
import { addCoordinatorToPoolData } from "@crunchdao/sdk";
import { Program } from "@coral-xyz/anchor";
import { CoordinatorPool, CoordinatorPoolIDL } from "@crunchdao/programs";
import { PublicKey } from "@solana/web3.js";

export class AddCoordinatorCommand extends BaseCommand {
  async execute(coordinatorPublicKey: PublicKey): Promise<void> {
    try {
      this.displayAction(`Adding coordinator ${coordinatorPublicKey.toBase58()} to pool data`);

      // Create CoordinatorPool program instance
      const coordinatorPoolProgram = new Program<CoordinatorPool>(
        CoordinatorPoolIDL,
        this.provider
      );

      // Call the SDK function
      const signature = await addCoordinatorToPoolData(
        coordinatorPoolProgram,
        coordinatorPublicKey
      );

      this.displayActionComplete(`Coordinator added to pool data: ${signature}`);

    } catch (error) {
      console.error("❌ Error adding coordinator to pool data:", error);
      throw error;
    }
  }
}
