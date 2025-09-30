import { acceptCoordinatorAuthorityInstruction } from "../../../../../lib/services/coordinator.service";
import log from "@crunchdao/shared-cli/utils/logging";
import { BaseCommand } from "@crunchdao/shared-cli/commands/base-command";

export class AcceptCoordinatorAuthorityCommand extends BaseCommand {
  async execute(): Promise<void> {
    try {
      this.displayAction("Accepting coordinator authority");
      // This instructions should be allowed to be executed directly or as a proposal in multisig mode
      await this.executeOrProposeInstructions(async () => {
        return [await acceptCoordinatorAuthorityInstruction(this.program, this.getSigner())];
      }, "Accept coordinator authority transfer");
      this.displayActionComplete("Accept coordinator authority", this.isMultisigMode());
    } catch (error) {
      log.error("❌ Error accepting coordinator authority:", error);
      throw error;
    }
  }
}
