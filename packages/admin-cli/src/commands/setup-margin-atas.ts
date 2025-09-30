import { setupMarginATAs } from "../../../../../lib/services/coordinator.service";
import log from "../../../../../lib/utils/logging";
import { BaseCommand } from "../../../../shared/commands/base-command";

export class SetupMarginAtasCommand extends BaseCommand {
  async execute(): Promise<void> {
    this.displayAction("Setting up margin ATAs - no multisig required");
    try {
      const tx = await setupMarginATAs(this.program);
      this.displayActionComplete("Setting up margin atas");
    } catch (error) {
      log.error("Error setting up margin atas:", error);
    }
  }
}