import { BaseCommand } from "@crunchdao/shared-cli";
import { addCoordinatorToPoolData } from "@crunchdao/sdk";
import { PublicKey } from "@solana/web3.js";

export class AddCoordinatorCommand extends BaseCommand {
  async execute(coordinatorPublicKey: PublicKey): Promise<void> {
    try {
      this.displayAction(`Adding coordinator ${coordinatorPublicKey.toBase58()} to pool data`);

      const signature = await addCoordinatorToPoolData(
        this.coordinatorPoolProgram,
        coordinatorPublicKey
      );

      this.displayActionComplete(`Coordinator added to pool data: ${signature}`);

    } catch (error) {
      console.error("❌ Error adding coordinator to pool data:", error);
      throw error;
    }
  }
}
