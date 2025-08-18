import { updateClaimExpirySecondsInstruction } from "../../../../../lib/services/coordinator.service";
import log from "../../../../../lib/utils/logging";
import { BaseCommand } from "../../../../shared/commands/base-command";

export class UpdateClaimExpiryCommand extends BaseCommand {
  async execute(expiry: string): Promise<void> {
    try {
      const expirySeconds = parseInt(expiry);
      log.info(`Updating claim expiry to ${expirySeconds} seconds`);
      // This instruction should be allowed to be executed directly or as a proposal in multisig mode
      await this.executeOrProposeInstructions(async () => {
        return [await updateClaimExpirySecondsInstruction(this.program, expirySeconds, this.getSigner())];
      });
    } catch (error) {
      log.error("❌ Error updating claim expiry:", error);
      throw error;
    }
  }
}