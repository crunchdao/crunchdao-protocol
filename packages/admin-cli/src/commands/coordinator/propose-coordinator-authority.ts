import { PublicKey } from "@solana/web3.js";
import { proposeCoordinatorAuthorityInstruction } from "@crunchdao/sdk";
import { log } from "@crunchdao/sdk";
import { BaseCommand } from "@crunchdao/shared-cli";

export class ProposeCoordinatorAuthorityCommand extends BaseCommand {
  async execute(key: PublicKey): Promise<void> {
    try {
      this.displayAction("Propose coordinator authority:", key.toBase58());
      await this.executeOrProposeInstructions(async () => {
        return [
          await proposeCoordinatorAuthorityInstruction(
            this.coordinatorprogram,
            key,
            this.getSigner()
          ),
        ];
      }, `Propose coordinator authority to ${key.toBase58()}`);

      this.displayActionComplete("Propose coordinator authority", this.isMultisigMode());
    } catch (error) {
      log.error("Error getting coordinator config:", error);
    }
  }
}
