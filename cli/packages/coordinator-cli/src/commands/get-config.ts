import { getCoordinatorConfig, getCoordinatorConfigAddress } from "../../../../../lib/services/coordinator.service";
import { createTable, formatAddressWithLink } from "../../../../shared/utils";
import log from "../../../../../lib/utils/logging";
import { BaseCommand } from "../../../../shared/index";
import chalk from "chalk";

export class GetConfigCommand extends BaseCommand {
  async execute(): Promise<void> {
    try {
      log.info("Fetching coordinator configuration...");
      const coordinatorConfig = await getCoordinatorConfig(this.program);
      const mainTable = createTable({colWidths: [30, 40]});
    
      // Display as a table
      mainTable.push(
        [chalk.yellow("Config Address"), formatAddressWithLink(getCoordinatorConfigAddress(this.program).toBase58(), this.network)],
        [chalk.yellow("Bump"), coordinatorConfig.bump.toString()],
        [chalk.yellow("Admin Authority"), formatAddressWithLink(coordinatorConfig.coordinatorAdminAuthority.toBase58(), this.network)],
        //[chalk.yellow("Reward Program Authority"), formatAddressWithLink(coordinatorConfig.rewardProgramAuthority.toBase58(), this.network)],
        //[chalk.yellow("Slash Custody"), formatAddressWithLink(coordinatorConfig.slashCustody.toBase58(), this.network)],
        [chalk.yellow("USDC Mint"), formatAddressWithLink(coordinatorConfig.usdcMint.toBase58(), this.network)],
        [chalk.yellow("Burn Margin %"), coordinatorConfig.burnMarginPercentage.toString()],
        [chalk.yellow("Foundation Margin %"), coordinatorConfig.foundationMarginPercentage.toString()],
        [chalk.yellow("Claim Expiry Seconds"), coordinatorConfig.claimExpirySeconds.toString()],
        [chalk.yellow("Foundation Wallet"), formatAddressWithLink(coordinatorConfig.foundationWallet.toBase58(), this.network)],
        [chalk.yellow("Proposed Admin Authority"), coordinatorConfig.proposedCoordinatorAdminAuthority ? formatAddressWithLink(coordinatorConfig.proposedCoordinatorAdminAuthority.toBase58(), this.network) : "None"]
      );

      console.log(mainTable.toString());
    } catch (error) {
      log.error("Error fetching coordinator config:", error);
      this.handleError(error);
    }
  }
}