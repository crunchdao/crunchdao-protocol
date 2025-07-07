import { PublicKey } from "@solana/web3.js";
import { BaseCommand } from "../../../../shared/index";
import { CruncherServiceWithContext } from "../../../../../lib/services/cruncher.service";
import { signRemotePayer } from "../../../../../tests/spec.utils";
import log from "../../../../../lib/utils/logging";

export class ClaimCommand extends BaseCommand {
  private getCruncherService() {
    const getPriorityFee = async () => 0;
    return CruncherServiceWithContext({
      program: this.program,
      CRUNCH_FEE_RELAYER_WALLET: new PublicKey("4xnqERu669swTYSTn37XU5ou44Bn9B8HrKXt2XfjcDvj"),
      remoteSigner: signRemotePayer,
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

  async execute(crunchName: string, checkpointIndex: string): Promise<void> {
    try {
      const cruncherService = this.getCruncherService();
      
      log.info("Claiming prize for checkpoint", checkpointIndex, "in crunch", crunchName);
      const tx = await cruncherService.claimCheckpoints(crunchName);
      
      console.log("claim_prize tx", tx);
    } catch (error) {
      log.error("Error claiming prize:", error);
    }
  }
}