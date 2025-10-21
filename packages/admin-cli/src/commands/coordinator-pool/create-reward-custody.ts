import { BaseCommand } from "@crunchdao/shared-cli";
import { createRewardCustodyAccount, getRewardCustodyAddress } from "@crunchdao/sdk";

export class CreateRewardCustodyCommand extends BaseCommand {
  async execute(): Promise<void> {
    try {
      this.displayAction("Creating coordinator pool reward custody token account");

      const rewardCustodyAddress = await getRewardCustodyAddress(this.coordinatorPoolProgram);
      console.log(`Reward Custody ATA: ${rewardCustodyAddress.toBase58()}`);

      const signature = await createRewardCustodyAccount(this.coordinatorPoolProgram);

      if (signature) {
        this.displayActionComplete(`Reward custody created: ${signature}`);
        console.log(`ATA Address: ${rewardCustodyAddress.toBase58()}`);
      } else {
        console.log("✅ Reward custody account already exists");
      }

    } catch (error) {
      console.error("❌ Error creating reward custody account:", error);
      throw error;
    }
  }
}
