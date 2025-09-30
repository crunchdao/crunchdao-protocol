import { updateFoundationMarginPercentageInstruction } from "../../../../../lib/services/coordinator.service";
import log from "@crunchdao/shared-cli/utils/logging";
import { BaseCommand } from "@crunchdao/shared-cli/commands/base-command";

export class UpdateFoundationMarginPercentageCommand extends BaseCommand {
  async execute(foundationMarginPercentage: number): Promise<void> {
    try {
      this.displayAction(`Updating foundation margin percentage to ${foundationMarginPercentage}%`);
      // This instruction should be allowed to be executed directly or as a proposal in multisig mode
      await this.executeOrProposeInstructions(async () => {
        return [
          await updateFoundationMarginPercentageInstruction(
            this.program,
            foundationMarginPercentage,
            this.getSigner()
          ),
        ];
      }, `Update foundation margin percentage to ${foundationMarginPercentage}%`);
      this.displayActionComplete("Foundation margin percentage update", this.isMultisigMode());
    } catch (error) {
      log.error("❌ Error updating foundation margin percentage:", error);
      throw error;
    }
  }
}
