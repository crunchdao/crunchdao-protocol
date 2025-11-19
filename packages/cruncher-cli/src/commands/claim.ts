import { BaseCommand } from "@crunchdao/shared-cli";
import { CruncherServiceWithContext } from "@crunchdao/sdk";
import { log } from "@crunchdao/sdk";

export class ClaimCommand extends BaseCommand {
  private getCruncherService() {
    const getPriorityFee = async () => 0;
    return CruncherServiceWithContext({
      program: this.coordinatorProgram,
      getPriorityFee: getPriorityFee,
    });
  }

  async getClaimableCheckpoints(crunchName: string): Promise<void> {
    try {
      const cruncherService = this.getCruncherService();
      const checkpoints = await cruncherService.getClaimableCheckpoints(crunchName);
      console.log(JSON.stringify(checkpoints, null, 2));
    } catch (error) {
      log.error("Error getting claimable checkpoints:", error);
    }
  }

  async claimCheckpoints(crunchName: string): Promise<void> {
    try {
      const cruncherService = this.getCruncherService();
      const checkpoints = await cruncherService.claimCheckpoints(crunchName);
      console.log(JSON.stringify(checkpoints, null, 2));
    } catch (error) {
      log.error("Error claiming checkpoints:", error);
    }
  }
}
