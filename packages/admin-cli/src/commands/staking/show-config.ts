import { BaseCommand, displayStakingConfig } from "@crunchdao/shared-cli";
import { getStakingConfig } from "@crunchdao/sdk";
import { PublicKey } from "@solana/web3.js";

export class ShowStakingConfigCommand extends BaseCommand {
  async execute(): Promise<void> {
    try {
      
      // Check if JSON output is requested
      if (this.resolvedOptions.output === "json") {
        const stakingConfig = await getStakingConfig(this.stakingProgram);

        // Derive the config PDA address
        const [configAddress] = PublicKey.findProgramAddressSync(
          [Buffer.from("staking_config")],
          this.stakingProgram.programId
        );

        // Format for JSON output
        const output = {
          address: configAddress.toBase58(),
          bump: stakingConfig.bump,
          crnchMint: stakingConfig.crnchMint.toBase58(),
          stakingAdminAuthority: stakingConfig.stakingAdminAuthority.toBase58(),
          proposedStakingAdminAuthority: stakingConfig.proposedStakingAdminAuthority
            ? stakingConfig.proposedStakingAdminAuthority.toBase58()
            : null,
          poolAuthority: stakingConfig.poolAuthority.toBase58(),
          crnchGovernanceRealm: stakingConfig.crnchGovernanceRealm.toBase58(),
        };

        this.output(output);
      } else {
        // Use the existing table display
        await displayStakingConfig(this.stakingProgram, this.network);
      }
    } catch (error) {
      this.handleError(error);
    }
  }
}
