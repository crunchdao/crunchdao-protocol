import { BaseCommand } from "@crunchdao/shared-cli";

export class SetupCoordinatorDataPool extends BaseCommand {
  async execute(): Promise<void> {
    try {
      this.displayAction("Setting up the coordinator pool data");

      this.displayActionComplete(`Crnch Token Created`);
      
    } catch (error) {
      console.error("❌ Error setting up data pool account:", error);
      throw error;
    }
  }
}
