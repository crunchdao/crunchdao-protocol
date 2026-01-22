import chalk from "chalk";
import { acceptStakingAdminAuthorityInstruction, log } from "@crunchdao/sdk";
import {
  BaseCommand,
  createTableWithoutBorders,
  formatAddressWithLink,
} from "@crunchdao/shared-cli";

export class AcceptStakingAuthorityCommand extends BaseCommand {
  async execute(): Promise<void> {
    try {
      const signer = this.getSigner();

      this.displayAction("Accept Staking Authority");

      await this.executeOrProposeInstructions(async () => {
        return [await acceptStakingAdminAuthorityInstruction(this.stakingProgram, signer)];
      }, "Accept staking authority transfer");

      if (!this.isMultisigMode()) {
        console.log(chalk.green.bold("\n✅ Staking Authority Accepted Successfully\n"));

        const table = createTableWithoutBorders();
        table.push([
          chalk.yellow("New Authority:"),
          formatAddressWithLink(signer.toBase58(), this.network),
        ]);
        console.log(table.toString());

        console.log(chalk.gray("\nYou are now the admin authority for the staking program."));
      } else {
        this.displayActionComplete("Accept staking authority", true);
      }
    } catch (error) {
      log.error("Error accepting staking authority:", error);
      this.handleError(error);
    }
  }
}
