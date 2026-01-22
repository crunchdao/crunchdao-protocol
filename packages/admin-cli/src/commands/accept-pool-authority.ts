import chalk from "chalk";
import { acceptRewardProgramAuthorityInstruction, log } from "@crunchdao/sdk";
import {
  BaseCommand,
  createTableWithoutBorders,
  formatAddressWithLink,
} from "@crunchdao/shared-cli";

export class AcceptPoolAuthorityCommand extends BaseCommand {
  async execute(): Promise<void> {
    try {
      const signer = this.getSigner();

      this.displayAction("Accept Pool Authority");

      await this.executeOrProposeInstructions(async () => {
        return [await acceptRewardProgramAuthorityInstruction(this.coordinatorPoolProgram, signer)];
      }, "Accept pool authority transfer");

      if (!this.isMultisigMode()) {
        console.log(chalk.green.bold("\n✅ Pool Authority Accepted Successfully\n"));

        const table = createTableWithoutBorders();
        table.push([
          chalk.yellow("New Authority:"),
          formatAddressWithLink(signer.toBase58(), this.network),
        ]);
        console.log(table.toString());

        console.log(
          chalk.gray("\nYou are now the reward program authority for the coordinator pool.")
        );
      } else {
        this.displayActionComplete("Accept pool authority", true);
      }
    } catch (error) {
      log.error("Error accepting pool authority:", error);
      this.handleError(error);
    }
  }
}
