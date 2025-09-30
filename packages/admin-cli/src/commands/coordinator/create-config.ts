import { PublicKey } from "@solana/web3.js";
import { AnchorProvider, IdlAccounts } from "@coral-xyz/anchor";
import log from "@crunchdao/shared-cli/utils/logging";
import { getConstantIntValue } from "@crunchdao/shared-cli/utils/idlutils";
import { BaseCommand } from "@crunchdao/shared-cli/commands/base-command";
import { Coordinator } from "../../../../../../target/types/coordinator";
import {
  createCoordinatorConfig,
  getCoordinatorConfigAddress,
} from "../../../../../../lib/services/coordinator.service";

type CoordinatorConfig = IdlAccounts<Coordinator>["coordinatorConfig"];

export class CreateConfigCommand extends BaseCommand {
  async execute(configData: string): Promise<void> {
    const walletKeypair = (this.program.provider as AnchorProvider).wallet;

    try {
      const coordinatorConfigParsed = JSON.parse(configData);

      log.info("Creating coordinator config...");

      // Display the configuration data in a structured table
      console.table({
        walletPublicKey: walletKeypair.publicKey.toBase58(),
        foundationWallet: coordinatorConfigParsed.foundationWallet,
        burnWallet: coordinatorConfigParsed.burnWallet,
        usdcMint: coordinatorConfigParsed.usdcMint,
        burnMarginPercentage: coordinatorConfigParsed.burnMarginPercentage,
        foundationMarginPercentage: coordinatorConfigParsed.foundationMarginPercentage,
        claimExpirySeconds: coordinatorConfigParsed.claimExpirySeconds,
      });

      if (!coordinatorConfigParsed.foundationWallet || !coordinatorConfigParsed.burnWallet) {
        log.error("Foundation wallet or burn wallet is not provided");
        return;
      }

      const maxBurnMarginPercentage = getConstantIntValue(this.program, "maxBurnMarginPercentage");

      const maxFoundationMarginPercentage = getConstantIntValue(
        this.program,
        "maxFoundationMarginPercentage"
      );

      if (
        coordinatorConfigParsed.burnMarginPercentage > maxBurnMarginPercentage ||
        coordinatorConfigParsed.foundationMarginPercentage > maxFoundationMarginPercentage
      ) {
        log.error("Burn margin percentage or foundation margin percentage is too high");
        return;
      }

      const coordinatorConfig: CoordinatorConfig = {
        bump: 0,
        coordinatorAdminAuthority: walletKeypair.publicKey,
        proposedCoordinatorAdminAuthority: null,
        rewardProgramAuthority: walletKeypair.publicKey,
        slashCustody: walletKeypair.publicKey,
        usdcMint: new PublicKey(coordinatorConfigParsed.usdcMint),
        burnMarginPercentage: coordinatorConfigParsed.burnMarginPercentage,
        foundationMarginPercentage: coordinatorConfigParsed.foundationMarginPercentage,
        foundationWallet: new PublicKey(coordinatorConfigParsed.foundationWallet),
        burnWallet: new PublicKey(coordinatorConfigParsed.burnWallet),
        claimExpirySeconds: coordinatorConfigParsed.claimExpirySeconds,
      };

      const tx = await createCoordinatorConfig(this.program, coordinatorConfig);
      log.info("Coordinator config created:");
      log.info("* Address:", getCoordinatorConfigAddress(this.program).toBase58());
      log.info("* Transaction:", tx);
    } catch (error) {
      log.error("Error creating coordinator config:", error);
    }
  }
}
