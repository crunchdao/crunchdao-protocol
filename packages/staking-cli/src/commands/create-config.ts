import { PublicKey } from "@solana/web3.js";
import { IdlAccounts } from "@coral-xyz/anchor";
import { Staking } from "../../../../target/types/staking";
import { createStakingConfig } from "../../../../lib/services/staking.service";
import { loadKeypair } from "../../../../app/utils/keys";
import log from "../../../../lib/utils/logging";
import { BaseCommand } from "../lib/base-command";

type StakingConfig = IdlAccounts<Staking>["stakingConfig"];

export class CreateConfigCommand extends BaseCommand {
  async execute(configData: string): Promise<void> {
    try {
      const configParsed = JSON.parse(configData);
      const stakingConfigParsed: StakingConfig = {
        bump: 255,
        crnchMint: new PublicKey(configParsed.crnchMint),
        stakingAdminAuthority: new PublicKey(configParsed.stakingAdminAuthority),
      };

      log.info("Creating staking config", configData);

      const walletKeypair = loadKeypair(this.provider.wallet.publicKey.toString());
      const tx = await createStakingConfig(this.program, walletKeypair, stakingConfigParsed);
      log.info("Staking config created with transaction:", tx);
    } catch (error) {
      log.error("Error creating staking config:", error);
    }
  }
}