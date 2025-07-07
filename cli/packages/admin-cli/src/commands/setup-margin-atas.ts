import { setupMarginATAs } from "../../../../../lib/services/coordinator.service";
import log from "../../../../../lib/utils/logging";
import { BaseCommand } from "../../../../shared/commands/base-command";

export class SetupMarginAtasCommand extends BaseCommand {
  async execute(): Promise<void> {
    log.info("Setting up margin atas");
    
    try {
      const tx = await setupMarginATAs(this.program);
      log.info("Margin atas setup with transaction:", tx);
    } catch (error) {
      log.error("Error setting up margin atas:", error);
    }
  }
}