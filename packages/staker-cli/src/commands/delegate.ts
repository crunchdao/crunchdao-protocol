import { BaseCommand } from "@crunchdao/shared-cli";
import { PublicKey } from "@solana/web3.js";
import BN from "bn.js";
import { parseCrunch } from "../utils/format";

export class DelegateCommand extends BaseCommand {
  async execute(coordinator: PublicKey, amount: number): Promise<void> {
    try {
      this.displayAction(`Delegating ${amount} CRNCH to ${coordinator.toBase58()}`);

      const amountBN = new BN(parseCrunch(amount).toString());

      const signature = await this.coordinatorPoolProgram.methods
        .delegate(amountBN)
        .accounts({
          coordinator,
        })
        .rpc();

      this.displayActionComplete(`Delegated ${amount} CRNCH`);
      console.log(`Transaction: ${signature}`);
    } catch (error) {
      console.error("❌ Error delegating tokens:", error);
      throw error;
    }
  }
}
