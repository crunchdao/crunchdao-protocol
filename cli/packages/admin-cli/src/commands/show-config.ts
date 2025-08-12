import { PublicKey } from "@solana/web3.js";
import { AnchorProvider, IdlAccounts } from "@coral-xyz/anchor";
import { Coordinator } from "../../../../../target/types/coordinator";
import { getCoordinatorConfig, getCoordinatorConfigAddress } from "../../../../../lib/services/coordinator.service";
import log from "../../../../../lib/utils/logging";
import { BaseCommand } from "../../../../shared/commands/base-command";

type CoordinatorConfig = IdlAccounts<Coordinator>["coordinatorConfig"];

export class ShowConfigCommand extends BaseCommand {
  async execute(): Promise<void> {
    try {
      const config = await getCoordinatorConfig(this.program);
      
      log.info("Coordinator config address:", getCoordinatorConfigAddress(this.program).toBase58());
      
      // Display config in a structured table format
      console.table({
        bump: config.bump.toString(),
        coordinatorAdminAuthority: config.coordinatorAdminAuthority.toBase58(),
        proposedAdminAuthority: config.proposedCoordinatorAdminAuthority?.toBase58() || 'None',
        rewardProgramAuthority: config.rewardProgramAuthority.toBase58(),
        slashCustody: config.slashCustody.toBase58(),
        usdcMint: config.usdcMint.toBase58(),
        burnMarginPercentage: config.burnMarginPercentage.toString(),
        foundationMarginPercentage: config.foundationMarginPercentage.toString(),
        foundationWallet: config.foundationWallet.toBase58(),
        burnWallet: config.burnWallet.toBase58(),
        claimExpirySeconds: config.claimExpirySeconds.toString()
      });
      
      // Also log the raw config for debugging purposes
      log.debug("Raw config object:", config);
    } catch (error) {
      log.error("Error getting coordinator config:", error);
    }
  }
}