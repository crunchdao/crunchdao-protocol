import { BaseCommand } from "@crunchdao/shared-cli";

/**
 * Initialize the seasons account for the coordinator pool
 * This command can only be run once and requires reward program authority
 */
export class InitialiseSeasonsCommand extends BaseCommand {
  async execute(): Promise<void> {
    try {
      this.displayAction("Initializing seasons account");

      const tx = await this.coordinatorPoolProgram.methods.initialiseSeasons().rpc();

      this.displayActionComplete(`Seasons account initialized: ${tx}`);
      console.log(`Transaction: ${tx}`);
    } catch (error) {
      console.error("❌ Error initializing seasons account:", error);
      throw error;
    }
  }
}
