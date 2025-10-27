import { BN } from "@coral-xyz/anchor";
import { BaseCommand } from "@crunchdao/shared-cli";
import { PublicKey } from "@solana/web3.js";

const COORDINATOR_POOL_CONFIG = "coordinator-pool-config";

export class SetDelegationCommand extends BaseCommand {
  async execute(
    coordinatorIndex: number,
    totalDelegation: number,
    deltaDelegation: number,
    totalSelfDelegation: number,
    deltaSelfDelegation: number
  ): Promise<void> {
    try {
      this.displayAction(
        `Setting delegation for coordinator index ${coordinatorIndex}: ` +
          `del_total=${totalDelegation}, del_delta=${deltaDelegation}, ` +
          `self_del_total=${totalSelfDelegation}, self_del_delta=${deltaSelfDelegation}`
      );

      const tx = await this.coordinatorPoolProgram.methods
        .setDelegation(
          coordinatorIndex,
          new BN(totalDelegation),
          new BN(deltaDelegation),
          new BN(totalSelfDelegation),
          new BN(deltaSelfDelegation)
        )
        .rpc();

      this.displayActionComplete(`Delegation set for coordinator index ${coordinatorIndex}`);
      console.log(`Transaction: ${tx}`);
    } catch (error) {
      console.error("❌ Error setting delegation:", error);
      throw error;
    }
  }
}
