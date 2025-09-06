// Placeholder command for staking pool setup configuration
// Follows BaseCommand pattern but simplified for build compatibility
// Full implementation would extend EnhancedBaseCommand and integrate with staking service

import { PublicKey } from "@solana/web3.js";
import { CRNCH_TOKEN } from "../../../../../../app/constants_devnet";

import { BaseCommand } from "../../../../../shared/commands/base-command";
import { createStakingConfig, StakingConfig } from "../../../../../../lib/services/staking.service";

export class StakingPoolSetupCommand extends BaseCommand {

  async execute(configData: string): Promise<void> {
    try {
      const stakingConfigParsed = JSON.parse(configData);
      
      // Mimic displayAction behavior
      this.displayAction("Setting up staking config");

      const config: StakingConfig =  {
        crnchMint: CRNCH_TOKEN,
        bump: 0,
        stakingAdminAuthority: this.provider.wallet.publicKey,
      }
      
      // Display the configuration data in a structured table (mimicking coordinator pattern)
      console.table(config);

      console.log("Initializing staking config", config);
      await createStakingConfig(this.stakingProgram, this.provider.wallet.payer, config);

      // Mimic displayActionComplete behavior
      this.displayActionComplete("Staking config setup", false);
      
    } catch (error) {
      console.error("❌ Error creating staking config:", error);
      throw error;
    }
  }
}