import { updateClaimExpirySeconds } from "../../../../../lib/services/coordinator.service";
import log from "../../../../../lib/utils/logging";
import { BaseCommand } from "../../../../shared/commands/base-command";

export class UpdateClaimExpiryCommand extends BaseCommand {
  async execute(expiry: string): Promise<void> {
    log.info("Updating config claim expiry", expiry);
    
    try {
      const tx = await updateClaimExpirySeconds(this.program, parseInt(expiry));
      log.info("Coordinator claim expiry updated with transaction:", tx);
    } catch (error) {
      log.error("Error updating coordinator claim expiry:", error);
    }
  }
}