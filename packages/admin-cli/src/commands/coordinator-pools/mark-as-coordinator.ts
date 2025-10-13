import { BaseCommand } from "@crunchdao/shared-cli";
import { markStakingAccountAsCoordinator } from "@crunchdao/sdk";
import { PublicKey } from "@solana/web3.js";

export class MarkAsCoordinatorCommand extends BaseCommand {
  async execute(stakingAccountAddress: string): Promise<void> {
    try {
      // Validate staking account address
      let stakingAccount: PublicKey;
      try {
        stakingAccount = new PublicKey(stakingAccountAddress);
      } catch (error) {
        console.error("❌ Invalid staking account address provided");
        throw error;
      }

      // Display action with shortened address for readability
      const shortAddress = stakingAccountAddress.slice(0, 4) + "..." + stakingAccountAddress.slice(-4);
      this.displayAction(`Marking staking account ${shortAddress} as coordinator`);

      console.table({
        stakingAccount: stakingAccount.toBase58(),
        signingAuthority: this.provider.wallet.publicKey.toBase58(),
      });

      // Call SDK function
      const signature = await markStakingAccountAsCoordinator(
        this.stakingProgram,
        stakingAccount
      );

      this.displayActionComplete(`Staking account marked as coordinator: ${signature}`);
    } catch (error) {
      console.error("❌ Error marking staking account as coordinator:", error);
      throw error;
    }
  }
}
