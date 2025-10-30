import { BaseCommand } from "@crunchdao/shared-cli";
import { createCoordinatorPoolDataAccount } from "@crunchdao/sdk";

export class CreateCoordinatorPoolDataCommand extends BaseCommand {
  async execute(): Promise<void> {
    try {
      this.displayAction("Creating a fresh CoordinatorPoolData account");

      const { signature, poolDataPublicKey } = await createCoordinatorPoolDataAccount(
        this.coordinatorPoolProgram
      );

      this.displayActionComplete(
        `CoordinatorPoolData account created: ${poolDataPublicKey.toBase58()} (tx: ${signature})`
      );
    } catch (error) {
      console.error("❌ Error creating CoordinatorPoolData account:", error);
      throw error;
    }
  }
}
