import { updateBurnMarginPercentageInstruction } from "../../../../../lib/services/coordinator.service";
import log from "../../../../../lib/utils/logging";
import { BaseCommand } from "../../../../shared/commands/base-command";


export class UpdateBurnMarginPercentageCommand extends BaseCommand {
  async execute(burnMarginPercentage: number): Promise<void> {
    try {
      log.info(`Updating burn margin percentage to ${burnMarginPercentage}%`);
      // This instruction should be allowed to be executed directly or as a proposal in multisig mode
      await this.executeOrProposeInstructions(async () => {
        return [await updateBurnMarginPercentageInstruction(this.program, burnMarginPercentage, this.getSigner())];
      });
    } catch (error) {
      log.error("❌ Error updating burn margin percentage:", error);
      throw error;
    }
  }
}