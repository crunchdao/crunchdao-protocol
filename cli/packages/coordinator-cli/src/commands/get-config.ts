import { getCoordinatorConfig, getCoordinatorConfigAddress } from "../../../../../lib/services/coordinator.service";
import { formatAddressWithLink } from "../../../../shared/utils";
import log from "../../../../../lib/utils/logging";
import { BaseCommand } from "../../../../shared/index";

export class GetConfigCommand extends BaseCommand {
  async execute(): Promise<void> {
    try {
      log.info("Fetching coordinator configuration...");
      const coordinatorConfig = await getCoordinatorConfig(this.program);
      
      // Convert to key-value pairs for table display
      const configData = [
        { property: "Config Address", value: formatAddressWithLink(getCoordinatorConfigAddress(this.program).toBase58()) },
        { property: "Bump", value: coordinatorConfig.bump.toString() },
        { property: "Admin Authority", value: formatAddressWithLink(coordinatorConfig.coordinatorAdminAuthority.toBase58()) },
        { property: "Reward Program Authority", value: formatAddressWithLink(coordinatorConfig.rewardProgramAuthority.toBase58()) },
        { property: "Slash Custody", value: formatAddressWithLink(coordinatorConfig.slashCustody.toBase58()) },
        { property: "USDC Mint", value: formatAddressWithLink(coordinatorConfig.usdcMint.toBase58()) },
        { property: "Burn Margin %", value: coordinatorConfig.burnMarginPercentage.toString() },
        { property: "Foundation Margin %", value: coordinatorConfig.foundationMarginPercentage.toString() },
        { property: "Claim Expiry Seconds", value: coordinatorConfig.claimExpirySeconds.toString() },
        { property: "Foundation Wallet", value: formatAddressWithLink(coordinatorConfig.foundationWallet.toBase58()) },
        { property: "Proposed Admin Authority", value: coordinatorConfig.proposedCoordinatorAdminAuthority ? formatAddressWithLink(coordinatorConfig.proposedCoordinatorAdminAuthority.toBase58()) : "None" }
      ];

      // Display as a table
      console.table(configData);
    } catch (error) {
      log.error("Error fetching coordinator config:", error);
      this.handleError(error);
    }
  }
}