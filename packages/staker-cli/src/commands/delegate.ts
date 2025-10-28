import { BaseCommand } from "@crunchdao/shared-cli";
import { formatCrunch, parseCrunch } from "@crunchdao/sdk";
import { PublicKey } from "@solana/web3.js";
import BN from "bn.js";

export class DelegateCommand extends BaseCommand {
  async execute(coordinator: PublicKey, amount: number): Promise<void> {
    try {
      const formattedAmount = formatCrunch(parseCrunch(amount));
      this.displayAction(`Delegating ${formattedAmount} CRNCH to ${coordinator.toBase58()}`);

      const amountBN = new BN(parseCrunch(amount).toString());

      const signature = await this.coordinatorPoolProgram.methods
        .delegate(amountBN)
        .accounts({
          coordinator,
        })
        .rpc();

      this.displayActionComplete(`Delegated ${formattedAmount} CRNCH`);
      console.log(`Transaction: ${signature}`);
    } catch (error) {
      console.error("❌ Error delegating tokens:", error);
      throw error;
    }
  }
}
