import { PublicKey } from "@solana/web3.js";
import { approveCoordinator } from "../../../../../lib/services/coordinator.service";
import log from "../../../../../lib/utils/logging";
import { BaseCommand } from "../../../../shared/commands/base-command";

export class ApproveCommand extends BaseCommand {
  async execute(coordinatorAddress: string): Promise<void> {
    log.info("Approving coordinator", coordinatorAddress);
    
    try {
      const tx = await approveCoordinator(this.program, new PublicKey(coordinatorAddress));
      log.info("Coordinator approved with transaction:", tx);
    } catch (error) {
      log.error("Error approving coordinator:", error);
    }
  }
}