import { BaseCommand } from "@crunchdao/shared-cli";
import { initializeCoordinatorPool } from "@crunchdao/sdk";
import {  BN } from "@coral-xyz/anchor";
import { PublicKey } from "@solana/web3.js";

export class SetupCoordinatorDataPool extends BaseCommand {
  async execute(rewardProgramAuthority: PublicKey, y: BN): Promise<void> {
    try {
      this.displayAction("Setting up the coordinator pool data");

      // Call the SDK function
      const signature = await initializeCoordinatorPool(
        this.coordinatorPoolProgram,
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
