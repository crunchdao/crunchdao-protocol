import { log, getStakingConfig, updateStakingConfigInstruction } from "@crunchdao/sdk";
import { BaseCommand } from "@crunchdao/shared-cli";
import { PublicKey } from "@solana/web3.js";

export class UpdateStakingConfigCommand extends BaseCommand {
  async execute(options: {
    crnchMint?: string;
    adminAuthority?: string;
    poolAuthority?: string;
    governanceRealm?: string;
  }): Promise<void> {
    try {
      this.displayAction("Updating staking config");

      // Get current config
      const currentConfig = await getStakingConfig(this.stakingProgram);

      // Build updated config - only update fields that were provided
      const updatedConfig = {
        ...currentConfig,
        crnchMint: options.crnchMint
          ? new PublicKey(options.crnchMint)
          : currentConfig.crnchMint,
        stakingAdminAuthority: options.adminAuthority
          ? new PublicKey(options.adminAuthority)
          : currentConfig.stakingAdminAuthority,
        poolAuthority: options.poolAuthority
          ? new PublicKey(options.poolAuthority)
          : currentConfig.poolAuthority,
        crnchGovernanceRealm: options.governanceRealm
          ? new PublicKey(options.governanceRealm)
          : currentConfig.crnchGovernanceRealm,
      };

      // Display what will be updated
      console.log("\nCurrent Config:");
      console.table({
        "CRNCH Mint": currentConfig.crnchMint.toBase58(),
        "Admin Authority": currentConfig.stakingAdminAuthority.toBase58(),
        "Pool Authority": currentConfig.poolAuthority.toBase58(),
        "Governance Realm": currentConfig.crnchGovernanceRealm.toBase58(),
      });

      console.log("\nUpdated Config:");
      console.table({
        "CRNCH Mint": updatedConfig.crnchMint.toBase58(),
        "Admin Authority": updatedConfig.stakingAdminAuthority.toBase58(),
        "Pool Authority": updatedConfig.poolAuthority.toBase58(),
        "Governance Realm": updatedConfig.crnchGovernanceRealm.toBase58(),
      });

      // This instruction should be allowed to be executed directly or as a proposal in multisig mode
      await this.executeOrProposeInstructions(async () => {
        return [
          await updateStakingConfigInstruction(
            this.stakingProgram,
            updatedConfig,
            this.getSigner()
          ),
        ];
      }, "Update staking config");

      this.displayActionComplete("Staking config update", this.isMultisigMode());
    } catch (error) {
      log.error("❌ Error updating staking config:", error);
      throw error;
    }
  }
}
