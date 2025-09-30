import { PublicKey } from "@solana/web3.js";
import { approveCoordinatorInstruction } from "../../../../../lib/services/coordinator.service";
import log from "@crunchdao/shared-cli/utils/logging";
import { EnhancedBaseCommand } from "@crunchdao/shared-cli/output";

export class ApproveCommand extends EnhancedBaseCommand {
  async execute(coordinatorAuhtorityAddress: string): Promise<void> {
    try {
      // Display action with shortened address for readability
      const shortAddress =
        coordinatorAuhtorityAddress.slice(0, 4) + "..." + coordinatorAuhtorityAddress.slice(-4);
      this.displayAction("Approving coordinator", shortAddress);

      await this.executeOrProposeInstructions(async () => {
        return [
          await approveCoordinatorInstruction(
            this.program,
            new PublicKey(coordinatorAuhtorityAddress),
            this.getSigner()
          ),
        ];
      }, `Approve coordinator ${coordinatorAuhtorityAddress}`);

      this.displayActionComplete("Coordinator approval", this.isMultisigMode());
    } catch (error) {
      log.error("Error approving coordinator:", error);
      this.handleError(error);
    }
  }
}
