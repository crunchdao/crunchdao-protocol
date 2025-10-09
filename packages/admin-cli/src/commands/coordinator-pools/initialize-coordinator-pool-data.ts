import { BaseCommand } from "@crunchdao/shared-cli";
import { initializeCoordinatorPool } from "@crunchdao/sdk";
import { Program, BN } from "@coral-xyz/anchor";
import { CoordinatorPool, CoordinatorPoolIDL } from "@crunchdao/programs";
import { PublicKey } from "@solana/web3.js";

export class SetupCoordinatorDataPool extends BaseCommand {
  async execute(rewardProgramAuthority: PublicKey, y: BN): Promise<void> {
    try {
      this.displayAction("Setting up the coordinator pool data");

      // Create CoordinatorPool program instance
      const coordinatorPoolProgram = new Program<CoordinatorPool>(
        CoordinatorPoolIDL,
        this.provider
      );

      // Call the SDK function
      const signature = await initializeCoordinatorPool(
        coordinatorPoolProgram,
        rewardProgramAuthority,
        y
      );

      this.displayActionComplete(`Coordinator pool data initialized: ${signature}`);

    } catch (error) {
      console.error("❌ Error setting up data pool account:", error);
      throw error;
    }
  }
}
