import { BaseCommand } from "../../../../shared/index";
import { CruncherServiceWithContext } from "../../../../../lib/services/cruncher.service";
import log from "../../../../../lib/utils/logging";

export class ClaimCommand extends BaseCommand {
  private getCruncherService() {
    const getPriorityFee = async () => 0;
    return CruncherServiceWithContext({
      program: this.program,
      CRUNCH_FEE_RELAYER_WALLET: this.cruncherFeePayerPublicKey,
      remoteSigner: this.createSignRemotePayer(),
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
