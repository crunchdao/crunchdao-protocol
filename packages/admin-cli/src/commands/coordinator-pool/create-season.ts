import { BaseCommand } from "@crunchdao/shared-cli";
import BN from "bn.js";

/**
 * Create a new season for the coordinator pool
 * Requires reward program authority
 */
export class CreateSeasonCommand extends BaseCommand {
  async execute(startEpoch: string, endEpoch: string, epochEmission: string): Promise<void> {
    try {
      this.displayAction(`Creating season from epoch ${startEpoch} to ${endEpoch}`);

      const startEpochBN = new BN(startEpoch);
      const endEpochBN = new BN(endEpoch);
      const epochEmissionBN = new BN(epochEmission);

      // Validate inputs
      if (endEpochBN.lte(startEpochBN)) {
        throw new Error("End epoch must be greater than start epoch");
      }

      if (epochEmissionBN.lte(new BN(0))) {
        throw new Error("Epoch emission must be greater than 0");
      }

      const tx = await this.coordinatorPoolProgram.methods
        .createSeason(startEpochBN, endEpochBN, epochEmissionBN)
        .rpc();

      this.displayActionComplete(`Season created: ${tx}`);
      console.log(`\nSeason Details:`);
      console.log(`  Start Epoch: ${startEpoch}`);
      console.log(`  End Epoch: ${endEpoch}`);
      console.log(`  Epoch Emission: ${epochEmission}`);
      console.log(`\nTransaction: ${tx}`);
      console.log(
        `\n💡 Next step: Lock the season with coordinators using 'lock-season' command`
      );
    } catch (error) {
      console.error("❌ Error creating season:", error);
      throw error;
    }
  }
}
