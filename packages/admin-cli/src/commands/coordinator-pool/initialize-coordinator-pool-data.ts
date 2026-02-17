import { BaseCommand } from "@crunchdao/shared-cli";
import { initializeCoordinatorPool } from "@crunchdao/sdk";
import { BN } from "@coral-xyz/anchor";
import { PublicKey } from "@solana/web3.js";

interface InitializePoolOptions {
  rewardAuthority: PublicKey;
  baseEmission: BN;
  coordinatorMinActivationSelfstake: BN;
  coordinatorMinActiveStake: BN;
  coordinatorMaxEffectiveStake: BN;
  coordinatorFundPct: BN;
  stakerFundPct: BN;
  slashCustody: PublicKey;
  maxDelegatorSlashRatio: BN;
}

export class SetupCoordinatorDataPool extends BaseCommand {
  async execute(options: InitializePoolOptions): Promise<void> {
    try {
      this.displayAction("Setting up the coordinator pool data");

      const poolOptions = {
        rewardAuthority: options.rewardAuthority,
        base_emission: options.baseEmission,
        coordinatorMinActivationSelfstake: options.coordinatorMinActivationSelfstake,
        coordinatorMinActiveStake: options.coordinatorMinActiveStake,
        coordinatorMaxEffectiveStake: options.coordinatorMaxEffectiveStake,
        coordinatorFundPct: options.coordinatorFundPct,
        stakerFundPct: options.stakerFundPct,
        slashCustody: options.slashCustody,
        maxDelegatorSlashRatio: options.maxDelegatorSlashRatio,
      };

      // Call the SDK function
      const signature = await initializeCoordinatorPool(this.coordinatorPoolProgram, poolOptions);

      this.displayActionComplete(`Coordinator pool data initialized: ${signature}`);
    } catch (error) {
      console.error("❌ Error setting up data pool account:", error);
      throw error;
    }
  }
}
