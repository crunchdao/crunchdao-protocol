import { PublicKey } from "@solana/web3.js";
import { proposeCoordinatorAuthorityInstruction } from "@crunchdao/crunch-client";
import log from "@crunchdao/shared-cli/utils/logging";
import { BaseCommand } from "@crunchdao/shared-cli/commands/base-command";

export class ProposeCoordinatorAuthorityCommand extends BaseCommand {
  async execute(key: PublicKey): Promise<void> {
    try {
      this.displayAction("Propose coordinator authority:", key.toBase58());
      await this.executeOrProposeInstructions(async () => {
        return [await proposeCoordinatorAuthorityInstruction(this.program, key, this.getSigner())];
      }, `Propose coordinator authority to ${key.toBase58()}`);

      this.displayActionComplete("Propose coordinator authority", this.isMultisigMode());
    } catch (error) {
      log.error("Error getting coordinator config:", error);
    }
  }
}
