import { BaseCommand } from "@crunchdao/shared-cli";
import { createStakingConfig, StakingConfig } from "@crunchdao/sdk";

export class InitConfigCommand extends BaseCommand {
  async execute(): Promise<void> {
    try {
      this.displayAction("Initializing staking configuration");

      const config: StakingConfig = {
        crnchMint: this.networkConstants.CRNCH_TOKEN,
        bump: 0,
        stakingAdminAuthority: this.provider.wallet.publicKey,
        crnchGovernanceRealm: this.networkConstants.GOVERNANCE_ADDRESS,
      };

      // Display the configuration data in a structured table
      console.table(config);

      console.log("Creating staking config...", config);
      if (!this.provider.wallet.payer) {
        throw new Error("Wallet payer is undefined.");
      }

      const signature = await createStakingConfig(
        this.stakingProgram,
        this.provider.wallet.payer,
        config
      );

      console.log(`✅ Staking config created successfully!`);
      console.log(`Transaction: ${signature}`);

      this.displayActionComplete("Staking config initialization", false);
    } catch (error) {
      console.error("❌ Error creating staking config:", error);
      throw error;
    }
  }
}
