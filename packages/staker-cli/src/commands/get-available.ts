import { BaseCommand } from "@crunchdao/shared-cli";
import { StakingClient } from "@crunchdao/sdk";

export class GetAvailableCommand extends BaseCommand {
  async execute(): Promise<void> {
    try {
      const stakingClient = new StakingClient({
        connection: this.provider.connection,
        wallet: this.provider.wallet,
      });

      const available = await stakingClient.getAvailableAmountToStake();

      if (this.resolvedOptions.output === "json") {
        this.output({
          availableAmount: available.toString(),
          formatted: (Number(available) / 1e9).toFixed(9),
        });
      } else {
        console.log(`\nAvailable to stake: ${(Number(available) / 1e9).toFixed(9)} CRNCH`);
        console.log(`Raw amount: ${available.toString()}\n`);
      }
    } catch (error) {
      console.error("❌ Error getting available amount:", error);
      throw error;
    }
  }
}
