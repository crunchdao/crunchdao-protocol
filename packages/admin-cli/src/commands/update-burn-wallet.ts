import { PublicKey } from "@solana/web3.js";
import { updateBurnWalletInstruction } from "../../../../../lib/services/coordinator.service";
import log from "@crunchdao/shared-cli/utils/logging";
import { BaseCommand } from "@crunchdao/shared-cli/commands/base-command";

export class UpdateBurnWalletCommand extends BaseCommand {
  async execute(burnWallet: PublicKey): Promise<void> {
    try {
      this.displayAction(`Updating burn wallet to ${burnWallet.toBase58()}`);
      // This instruction should be allowed to be executed directly or as a proposal in multisig mode
      await this.executeOrProposeInstructions(async () => {
        return [await updateBurnWalletInstruction(this.program, burnWallet, this.getSigner())];
      }, `Update burn wallet to ${burnWallet.toBase58()}`);
      this.displayActionComplete("Updating burn wallet", this.isMultisigMode());
    } catch (error) {
      log.error("❌ Error updating burn wallet:", error);
      throw error;
    }
  }
}
