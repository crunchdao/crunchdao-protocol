import { BaseCommand } from "@crunchdao/shared-cli";
import { advanceEpoch } from "@crunchdao/sdk";

/*
    Advance the epoch for the coordinator pool - For now in admin, but this should be available to anybody at one point
*/
export class AdvanceEpochCommand extends BaseCommand {
  async execute(): Promise<void> {
    try {
      this.displayAction(`Advance epoch`);

      const signature = await advanceEpoch(
        this.coordinatorPoolProgram
      );

      this.displayActionComplete(`Successfully advanced epoch: ${signature}`);

    } catch (error) {
      console.error("❌ Error adding coordinator to pool data:", error);
      throw error;
    }
  }
}
