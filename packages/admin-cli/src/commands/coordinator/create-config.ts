import { PublicKey } from "@solana/web3.js";
import { AnchorProvider, IdlAccounts } from "@coral-xyz/anchor";
import { getConstantIntValue, log } from "@crunchdao/sdk";
import { BaseCommand } from "@crunchdao/shared-cli";
import { Coordinator } from "@crunchdao/programs";
import { createCoordinatorConfig, getCoordinatorConfigAddress } from "@crunchdao/sdk";

type CoordinatorConfig = IdlAccounts<Coordinator>["coordinatorConfig"];

export class CreateConfigCommand extends BaseCommand {
  async execute(configData: string): Promise<void> {
    const walletKeypair = (this.coordinatorProgram.provider as AnchorProvider).wallet;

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

      const maxBurnMarginPercentage = getConstantIntValue(
        this.coordinatorProgram,
        "maxBurnMarginPercentage"
      );

      const maxFoundationMarginPercentage = getConstantIntValue(
        this.coordinatorProgram,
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

      const tx = await createCoordinatorConfig(this.coordinatorProgram, coordinatorConfig);
      log.info("Coordinator config created:");
      log.info("* Address:", getCoordinatorConfigAddress(this.coordinatorProgram).toBase58());
      log.info("* Transaction:", tx);
    } catch (error) {
      log.error("Error creating coordinator config:", error);
    }
  }
}
