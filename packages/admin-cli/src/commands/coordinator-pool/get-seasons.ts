import { BaseCommand } from "@crunchdao/shared-cli";
import { PublicKey } from "@solana/web3.js";
import { SEASONS_SEED, getNetworkConstants } from "@crunchdao/sdk";

/**
 * Get and display all seasons from the seasons account
 */
export class GetSeasonsCommand extends BaseCommand {
  async execute(): Promise<void> {
    try {
      this.displayAction("Fetching seasons account");

      // Derive seasons PDA
      const [seasonsPDA] = PublicKey.findProgramAddressSync(
        [Buffer.from(SEASONS_SEED)],
        this.coordinatorPoolProgram.programId
      );

      console.log(`Seasons Account: ${seasonsPDA.toBase58()}`);

      // Fetch the seasons account
      const seasonsAccount = await this.coordinatorPoolProgram.account.seasons.fetch(seasonsPDA);

      console.log(`\nBump: ${seasonsAccount.bump}`);
      console.log(`Total Seasons: ${seasonsAccount.seasons.length}\n`);

      // Get current epoch for comparison (same logic as the program)
      const { EPOCH_DURATION } = getNetworkConstants(this.network);
      const slot = await this.provider.connection.getSlot();
      const blockTime = await this.provider.connection.getBlockTime(slot);
      const currentEpoch = blockTime ? Math.floor(blockTime / Number(EPOCH_DURATION)) : 0;

      console.log(`Current Epoch: ${currentEpoch}\n`);

      // Display each season
      seasonsAccount.seasons.forEach((season: any, index: number) => {
        const isActive = season.startEpoch <= currentEpoch && season.endEpoch >= currentEpoch;
        const status = isActive ? "✅ ACTIVE" : "  ";

        console.log(`${status} Season ${index}:`);
        console.log(`  Start Epoch: ${season.startEpoch}`);
        console.log(`  End Epoch: ${season.endEpoch}`);
        console.log(`  Epoch Emission: ${season.epochEmission}`);
        console.log(
          `  Coordinators: [${season.coordinators.join(", ")}]${
            season.coordinators.length === 0 ? " (UNLOCKED)" : ""
          }`
        );
        console.log();
      });

      this.displayActionComplete("Seasons fetched successfully");
    } catch (error) {
      console.error("❌ Error fetching seasons:", error);
      throw error;
    }
  }
}
