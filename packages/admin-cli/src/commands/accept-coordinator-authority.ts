import { acceptCoordinatorAuthorityInstruction, log } from "@crunchdao/sdk";
import { BaseCommand } from "@crunchdao/shared-cli";

export class AcceptCoordinatorAuthorityCommand extends BaseCommand {
  async execute(): Promise<void> {
    try {
      this.displayAction("Accepting coordinator authority");
      // This instructions should be allowed to be executed directly or as a proposal in multisig mode
      await this.executeOrProposeInstructions(async () => {
        return [
          await acceptCoordinatorAuthorityInstruction(this.coordinatorprogram, this.getSigner()),
        ];
      }, "Accept coordinator authority transfer");
      this.displayActionComplete("Accept coordinator authority", this.isMultisigMode());
    } catch (error) {
      log.error("❌ Error accepting coordinator authority:", error);
      throw error;
    }
  }
}
