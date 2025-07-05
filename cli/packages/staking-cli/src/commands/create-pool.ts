import { PublicKey } from "@solana/web3.js";
import { createStakingPool } from "../../../../../lib/services/staking.service";
import { loadKeypair } from "../../../../../app/utils/keys";
import log from "../../../../../lib/utils/logging";
import { BaseCommand } from "../lib/base-command";

export class CreatePoolCommand extends BaseCommand {
  async execute(stakingAccount: string): Promise<void> {
    try {
      const walletKeypair = (this.provider.wallet as any).payer;
      const tx = await createStakingPool(
        this.program,
        walletKeypair,
        new PublicKey(stakingAccount)
      );
      log.info("Staking pool created with transaction:", tx);
    } catch (error) {
      log.error("Error creating staking pool:", error);
    }
  }
}