import { PublicKey } from "@solana/web3.js";
import { approveCoordinatorInstruction } from "../../../../../lib/services/coordinator.service";
import log from "../../../../../lib/utils/logging";
import { EnhancedBaseCommand } from "../../../../shared/output";

export class ApproveCommand extends EnhancedBaseCommand {
  async execute(coordinatorAddress: string): Promise<void> {
    try {
      // Display action with shortened address for readability
      const shortAddress = coordinatorAddress.slice(0, 4) + "..." + coordinatorAddress.slice(-4);
      this.displayAction("Approving coordinator", shortAddress);
      
      await this.executeOrProposeInstructions(async () => {
        return [await approveCoordinatorInstruction(this.program, new PublicKey(coordinatorAddress), this.getSigner())];
      }, `Approve coordinator ${coordinatorAddress}`);
      
      this.displayActionComplete("Coordinator approval", this.isMultisigMode());
    } catch (error) {
      log.error("Error approving coordinator:", error);
      this.handleError(error);
    }
  }
}