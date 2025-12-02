import { BaseCommand, displayCoordinatorPoolConfig } from "@crunchdao/shared-cli";
import { getCoordinatorPoolConfig } from "@crunchdao/sdk";
import { PublicKey } from "@solana/web3.js";

export class ShowCoordinatorPoolConfigCommand extends BaseCommand {
  async execute(): Promise<void> {
    try {
      // Check if JSON output is requested
      if (this.resolvedOptions.output === "json") {
        const poolConfig = await getCoordinatorPoolConfig(this.coordinatorPoolProgram);

        // Derive the config PDA address
        const [configAddress] = PublicKey.findProgramAddressSync(
          [Buffer.from("coordinator_pool_config")],
          this.coordinatorPoolProgram.programId
        );

        // Format for JSON output
        const output = {
          address: configAddress.toBase58(),
          coordinatorPoolData: poolConfig.coordinatorPoolData.toBase58(),
          rewardProgramAuthority: poolConfig.rewardProgramAuthority.toBase58(),
          proposedRewardProgramAuthority: poolConfig.proposedRewardProgramAuthority
            ? poolConfig.proposedRewardProgramAuthority.toBase58()
            : null,
          crnchMint: poolConfig.crnchMint.toBase58(),
          baseEmission: poolConfig.baseEmission.toString(),
          coordinatorMinActivationSelfstake:
            poolConfig.coordinatorMinActivationSelfstake.toString(),
          coordinatorMinCrunchStake: poolConfig.coordinatorMinCrunchStake.toString(),
          coordinatorMaxEffectiveStake: poolConfig.coordinatorMaxEffectiveStake.toString(),
          coordinatorFundPct: poolConfig.coordinatorFundPct.toString(),
          stakerFundPct: poolConfig.stakerFundPct.toString(),
        };

        this.output(output);
      } else {
        // Use the existing table display
        await displayCoordinatorPoolConfig(this.coordinatorPoolProgram, this.network);
      }
    } catch (error) {
      this.handleError(error);
    }
  }
}
