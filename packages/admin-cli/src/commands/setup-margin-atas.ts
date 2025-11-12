import { setupMarginATAs } from "@crunchdao/sdk";
import { log } from "@crunchdao/sdk";
import { BaseCommand } from "@crunchdao/shared-cli";

export class SetupMarginAtasCommand extends BaseCommand {
  async execute(): Promise<void> {
    this.displayAction("Setting up margin ATAs - no multisig required");
    try {
      await setupMarginATAs(this.coordinatorProgram);
      this.displayActionComplete("Setting up margin atas");
    } catch (error) {
      log.error("Error setting up margin atas:", error);
    }
  }
}
