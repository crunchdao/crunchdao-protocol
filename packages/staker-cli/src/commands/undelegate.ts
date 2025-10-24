import { BaseCommand } from "@crunchdao/shared-cli";
import { StakingClient, PositionState } from "@crunchdao/sdk";
import { PublicKey } from "@solana/web3.js";
import { parseCrunch } from "../utils/format";

export class UndelegateCommand extends BaseCommand {
  async execute(coordinator: PublicKey, amount: number, stateStr: string): Promise<void> {
    try {
      this.displayAction(`Undelegating ${amount} CRNCH from ${coordinator.toBase58()}`);

      const stakingClient = new StakingClient({
        connection: this.provider.connection,
        wallet: this.provider.wallet,
      });

      // Parse state
      const state =
        stateStr.toLowerCase() === "locking" ? PositionState.LOCKING : PositionState.LOCKED;

      const amountBigInt = parseCrunch(amount);

      const signature = await stakingClient.unstakeFromCoordinator(
        coordinator,
        state,
        amountBigInt
      );

      this.displayActionComplete(`Undelegated ${amount} CRNCH`);
      console.log(`Transaction: ${signature}`);
    } catch (error) {
      console.error("❌ Error undelegating tokens:", error);
      throw error;
    }
  }
}
