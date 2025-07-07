import { getCoordinatorConfig, getCoordinatorConfigAddress } from "../../../../../lib/services/coordinator.service";
import { CoordinatorBaseCommand } from "../../../shared";

export class GetConfigCommand extends CoordinatorBaseCommand {
  async execute(): Promise<void> {
    const coordinatorConfig = await getCoordinatorConfig(this.program);
    const output = {
      address: getCoordinatorConfigAddress(this.program).toBase58(),
      bump: coordinatorConfig.bump,
      coordinatorAdminAuthority: coordinatorConfig.coordinatorAdminAuthority.toBase58(),
      rewardProgramAuthority: coordinatorConfig.rewardProgramAuthority.toBase58(),
      slashCustody: coordinatorConfig.slashCustody.toBase58(),
      usdcMint: coordinatorConfig.usdcMint.toBase58(),
      burnMarginPercentage: coordinatorConfig.burnMarginPercentage,
      foundationMarginPercentage: coordinatorConfig.foundationMarginPercentage,
      claimExpirySeconds: coordinatorConfig.claimExpirySeconds,
      foundationWallet: coordinatorConfig.foundationWallet.toBase58(),
      proposedCoordinatorAdminAuthority:
        coordinatorConfig.proposedCoordinatorAdminAuthority?.toBase58(),
    };
    console.log(JSON.stringify(output, null, 2));
  }
}