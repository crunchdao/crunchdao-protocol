import { PublicKey } from "@solana/web3.js";
import { updateFoundationWalletInstruction } from "../../../../../lib/services/coordinator.service";
import log from "@crunchdao/shared-cli/utils/logging";
import { BaseCommand } from "@crunchdao/shared-cli/commands/base-command";

export class UpdateFoundationWalletCommand extends BaseCommand {
  async execute(foundationWallet: PublicKey): Promise<void> {
    try {
      this.displayAction(`Updating foundation wallet to:`, foundationWallet.toBase58());
      // This instruction should be allowed to be executed directly or as a proposal in multisig mode
      await this.executeOrProposeInstructions(async () => {
        return [
          await updateFoundationWalletInstruction(this.program, foundationWallet, this.getSigner()),
        ];
      }, `Update foundation wallet to ${foundationWallet.toBase58()}`);
      this.displayActionComplete("Update foundation wallet", this.isMultisigMode());
    } catch (error) {
      log.error("❌ Error updating foundation wallet:", error);
      throw error;
    }
  }
}
