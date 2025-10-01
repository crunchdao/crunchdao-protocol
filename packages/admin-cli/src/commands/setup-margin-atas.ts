import { setupMarginATAs } from "@crunchdao/crunch-client";
import { log } from "@crunchdao/crunch-client";
import { BaseCommand } from "@crunchdao/shared-cli/commands/base-command";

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
