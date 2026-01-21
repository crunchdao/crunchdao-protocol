import chalk from "chalk";
import { PublicKey } from "@solana/web3.js";
import { proposeRewardProgramAuthorityInstruction, log } from "@crunchdao/sdk";
import {
  BaseCommand,
  createTableWithoutBorders,
  formatAddressWithLink,
} from "@crunchdao/shared-cli";

export class ProposePoolAuthorityCommand extends BaseCommand {
  async execute(proposedAuthority: string): Promise<void> {
    try {
      const proposedAuthorityKey = new PublicKey(proposedAuthority);
      const signer = this.getSigner();

      this.displayAction("Propose Pool Authority", proposedAuthorityKey.toBase58());

      await this.executeOrProposeInstructions(async () => {
        return [
          await proposeRewardProgramAuthorityInstruction(
            this.coordinatorPoolProgram,
            proposedAuthorityKey,
            signer
          ),
        ];
      }, `Propose pool authority to ${proposedAuthorityKey.toBase58()}`);

      if (!this.isMultisigMode()) {
        console.log(chalk.green.bold("\n✅ Pool Authority Proposed Successfully\n"));

        const table = createTableWithoutBorders();
        table.push(
          [
            chalk.yellow("Proposed Authority:"),
            formatAddressWithLink(proposedAuthorityKey.toBase58(), this.network),
          ],
          [chalk.yellow("Current Signer:"), formatAddressWithLink(signer.toBase58(), this.network)]
        );
        console.log(table.toString());

        console.log(
          chalk.gray(
            "\nThe proposed authority must call 'accept-pool-authority' to complete the transfer."
          )
        );
      } else {
        this.displayActionComplete("Propose pool authority", true);
      }
    } catch (error) {
      log.error("Error proposing pool authority:", error);
      this.handleError(error);
    }
  }
}
