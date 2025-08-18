import { PublicKey } from "@solana/web3.js";
import { approveCoordinatorInstruction } from "../../../../../lib/services/coordinator.service";
import log from "../../../../../lib/utils/logging";
import { EnhancedBaseCommand } from "../../../../shared/output";

export class ApproveCommand extends EnhancedBaseCommand {
  async execute(coordinatorAddress: string): Promise<void> {
    log.info("Approving coordinator", coordinatorAddress);
    
    try {
      await this.executeOrProposeInstructions(async () => {
        return [await approveCoordinatorInstruction(this.program, new PublicKey(coordinatorAddress), this.getSigner())];
      });
      log.info("Coordinator approval transaction completed or proposed");
    } catch (error) {
      log.error("Error approving coordinator:", error);
      this.handleError(error);
    }
  }
}