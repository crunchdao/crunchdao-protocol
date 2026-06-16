import { CrunchServiceWithContext } from "@crunchdao/sdk";
import { EnhancedBaseCommand } from "@crunchdao/shared-cli";
import chalk from "chalk";

export class RescueFundsCommand extends EnhancedBaseCommand {
  async execute(crunchName: string, closeStrayAccount: boolean): Promise<void> {
    const crunchService = CrunchServiceWithContext({
      program: this.coordinatorProgram,
    });

    try {
      await this.executeOrProposeInstructions(async () => {
        const instruction = await crunchService.rescueFunds(
          crunchName,
          closeStrayAccount,
          this.getSigner()
        );
        return [instruction];
      }, `Rescue funds from crunch "${crunchName}"`);

      if (!this.isMultisigMode()) {
        this.displayActionComplete(`Funds rescued from crunch "${crunchName}"`, false);
        if (closeStrayAccount) {
          console.log(chalk.gray("Stray token account has been closed and rent recovered.\n"));
        }
      }
    } catch (error) {
      this.handleTransactionError(error, crunchName);
    }
  }
}
