import { setupMarginATAs } from "@crunchdao/apk";
import { log } from "@crunchdao/apk";
import { BaseCommand } from "@crunchdao/shared-cli";

export class SetupMarginAtasCommand extends BaseCommand {
  async execute(): Promise<void> {
    this.displayAction("Setting up margin ATAs - no multisig required");
    try {
      await setupMarginATAs(this.program);
      this.displayActionComplete("Setting up margin atas");
    } catch (error) {
      log.error("Error setting up margin atas:", error);
    }
  }
}
