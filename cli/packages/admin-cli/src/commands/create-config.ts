import { PublicKey } from "@solana/web3.js";
import { AnchorProvider, IdlAccounts } from "@coral-xyz/anchor";
import { Coordinator } from "../../../../../target/types/coordinator";
import { createCoordinatorConfig, getCoordinatorConfigAddress } from "../../../../../lib/services/coordinator.service";
import { loadKeypair } from "../../../../../app/utils/keys";
import { getConstantIntValue } from "../../../../../lib/utils/idlutils";
import log from "../../../../../lib/utils/logging";
import { BaseCommand } from "../../../../shared/commands/base-command";

type CoordinatorConfig = IdlAccounts<Coordinator>["coordinatorConfig"];

export class CreateConfigCommand extends BaseCommand {
  async execute(configData: string): Promise<void> {
    const walletKeypair = (this.program.provider as AnchorProvider).wallet;
    
    try {
      const coordinatorConfigParsed = JSON.parse(configData);
      
      log.info(
        "Creating coordinator config",
        configData,
        walletKeypair.publicKey.toBase58(),
        coordinatorConfigParsed.foundationWallet,
        coordinatorConfigParsed.burnWallet,
        coordinatorConfigParsed.usdcMint,
        coordinatorConfigParsed.claimExpirySeconds
      );

      if (!coordinatorConfigParsed.foundationWallet || !coordinatorConfigParsed.burnWallet) {
        log.error("Foundation wallet or burn wallet is not provided");
        return;
      }

      const maxBurnMarginPercentage = getConstantIntValue(
        this.program,
        "maxBurnMarginPercentage"
      );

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
        foundationWallet: loadKeypair(coordinatorConfigParsed.foundationWallet).publicKey,
        burnWallet: loadKeypair(coordinatorConfigParsed.burnWallet).publicKey,
        claimExpirySeconds: coordinatorConfigParsed.claimExpirySeconds,
      };

      const tx = await createCoordinatorConfig(this.program, coordinatorConfig);
      log.info("Coordinator config created with transaction:", tx);
      log.info(
        "Coordinator config created on address:",
        getCoordinatorConfigAddress(this.program).toBase58()
      );
    } catch (error) {
      log.error("Error creating coordinator config:", error);
    }
  }
}