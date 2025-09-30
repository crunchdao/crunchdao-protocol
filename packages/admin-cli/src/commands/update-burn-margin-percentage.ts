import log from "@crunchdao/shared-cli/utils/logging";
import { BaseCommand } from "@crunchdao/shared-cli/commands/base-command";
import { updateBurnMarginPercentageInstruction } from "../../../../../lib/services/coordinator.service";

export class UpdateBurnMarginPercentageCommand extends BaseCommand {
  async execute(burnMarginPercentage: number): Promise<void> {
    try {
      this.displayAction("Updating burn margin percentage", `to ${burnMarginPercentage}%`);

      // This instruction should be allowed to be executed directly or as a proposal in multisig mode
      await this.executeOrProposeInstructions(async () => {
        return [
          await updateBurnMarginPercentageInstruction(
            this.program,
            burnMarginPercentage,
            this.getSigner()
          ),
        ];
      }, `Update burn margin percentage to ${burnMarginPercentage}%`);

      this.displayActionComplete("Burn margin percentage update", this.isMultisigMode());
    } catch (error) {
      log.error("❌ Error updating burn margin percentage:", error);
      throw error;
    }
  }
}
