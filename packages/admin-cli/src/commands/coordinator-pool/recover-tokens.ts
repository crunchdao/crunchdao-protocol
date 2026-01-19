import { BaseCommand } from "@crunchdao/shared-cli";
import {
  getCoordinatorPoolConfig,
  getCoordinatorPoolConfigPDA,
  formatCrunch,
} from "@crunchdao/sdk";
import { getAssociatedTokenAddressSync, getAccount } from "@solana/spl-token";
import { PublicKey } from "@solana/web3.js";

export class RecoverTokensCommand extends BaseCommand {
  async execute(sourceAccount: string, recoverAll: boolean, amount?: number): Promise<void> {
    try {
      this.displayAction("Recovering tokens from manual account to correct ATA");

      const configPDA = await getCoordinatorPoolConfigPDA(this.coordinatorPoolProgram);
      const config = await getCoordinatorPoolConfig(this.coordinatorPoolProgram);

      console.log(`Coordinator Pool Config: ${configPDA.toBase58()}`);
      console.log(`CRNCH Mint: ${config.crnchMint.toBase58()}`);

      const destinationATA = getAssociatedTokenAddressSync(config.crnchMint, configPDA, true);

      const sourceAccountPubkey = new PublicKey(sourceAccount);

      console.log(`Source Account: ${sourceAccountPubkey.toBase58()}`);
      console.log(`Destination ATA: ${destinationATA.toBase58()}`);

      const sourceAccountInfo = await getAccount(this.provider.connection, sourceAccountPubkey);

      if (sourceAccountInfo.mint.toBase58() !== config.crnchMint.toBase58()) {
        throw new Error("❌ Source account mint does not match CRNCH mint");
      }

      if (sourceAccountInfo.owner.toBase58() !== configPDA.toBase58()) {
        throw new Error("❌ Source account is not owned by CoordinatorPoolConfig PDA");
      }

      const sourceBalance = sourceAccountInfo.amount;

      let amountParam: bigint;
      if (recoverAll) {
        amountParam = BigInt(0);
        console.log(`Recovering all tokens: ${formatCrunch(Number(sourceBalance))} CRNCH`);
      } else {
        if (!amount) {
          throw new Error("❌ Amount is required when --all flag is not set");
        }
        amountParam = BigInt(amount * Math.pow(10, 6));

        if (amountParam > sourceBalance) {
          throw new Error(
            `❌ Insufficient balance. Source has ${formatCrunch(Number(sourceBalance))} CRNCH`
          );
        }
        console.log(`Amount to recover: ${formatCrunch(Number(amountParam))} CRNCH`);
      }

      console.log(`Source balance: ${formatCrunch(Number(sourceBalance))} CRNCH`);

      const signature = await this.coordinatorPoolProgram.methods
        .recoverTokens(amountParam, recoverAll)
        .accounts({
          rewardProgramAuthority: this.provider.wallet.publicKey,
          poolConfig: configPDA,
          sourceTokenAccount: sourceAccountPubkey,
          destinationTokenAccount: destinationATA,
        })
        .rpc();

      this.displayActionComplete(`Tokens recovered: ${signature}`);
      console.log(`Transaction: ${signature}`);

      const amountRecovered = recoverAll ? sourceBalance : amountParam;
      console.log(`✅ Recovered ${formatCrunch(Number(amountRecovered))} CRNCH to correct ATA`);
    } catch (error) {
      console.error("❌ Error recovering tokens:", error);
      throw error;
    }
  }
}
