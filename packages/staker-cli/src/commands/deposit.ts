import { BaseCommand } from "@crunchdao/shared-cli";
import { StakingClient } from "@crunchdao/sdk";

export class DepositCommand extends BaseCommand {
  async execute(amount: number): Promise<void> {
    try {
      this.displayAction(`Depositing ${amount} CRNCH`);

      const stakingClient = new StakingClient({
        connection: this.provider.connection,
        wallet: this.provider.wallet,
      });

      const signature = await stakingClient.depositAmount(amount);

      this.displayActionComplete(`Deposited ${amount} CRNCH`);
      console.log(`Transaction: ${signature}`);
    } catch (error) {
      console.error("❌ Error depositing tokens:", error);
      throw error;
    }
  }
}
