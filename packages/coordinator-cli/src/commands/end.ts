import chalk from "chalk";
import { CrunchServiceWithContext, CrunchAccountServiceWithContext } from "@crunchdao/sdk";
import {
  EnhancedBaseCommand,
  createTableWithoutBorders,
  formatAddressWithLink,
} from "@crunchdao/shared-cli";

export class EndCommand extends EnhancedBaseCommand {
  private getCrunchService() {
    return CrunchServiceWithContext({
      program: this.coordinatorProgram,
    });
  }

  private getCrunchAccountService() {
    return CrunchAccountServiceWithContext({
      program: this.coordinatorProgram,
    });
  }

  async execute(crunchName: string): Promise<void> {
    try {
      const crunchService = this.getCrunchService();
      const crunchAccountService = this.getCrunchAccountService();

      await this.executeOrProposeInstructions(async () => {
        return await crunchService.endCrunchInstructions(crunchName, this.getSigner());
      }, `End crunch "${crunchName}" (includes payout margin distribution)`);

      if (!this.isMultisigMode()) {
        const crunchAddress = crunchAccountService.getCrunchAddress(crunchName);

        console.log(chalk.green.bold("\n✅ Crunch Ended Successfully\n"));

        const table = createTableWithoutBorders();
        table.push(
          [chalk.yellow("Name:"), chalk.white(crunchName)],
          [chalk.yellow("State:"), chalk.magenta("Ended")],
          [chalk.yellow("Address:"), formatAddressWithLink(crunchAddress.toBase58(), this.network)]
        );
        console.log(table.toString());

        console.log(
          chalk.gray("\nMargin distribution has been processed. Use 'margin payout' if needed.")
        );
      }
    } catch (error) {
      this.handleEndError(error, crunchName);
    }
  }

  private handleEndError(error: any, crunchName: string): never {
    // Check for invalid crunch state to end error
    const isInvalidCrunchStateToEnd = error?.error?.errorCode?.code === "InvalidCrunchStateToEnd";

    if (isInvalidCrunchStateToEnd) {
      const customError = this.createEnhancedError(
        `Cannot end crunch "${crunchName}". The crunch is not in the started state (it may already be ended, not started yet, or in another state).`,
        "InvalidCrunchStateToEndError",
        "INVALID_CRUNCH_STATE_TO_END",
        {
          crunchName,
          errorCode: error.error?.errorCode?.code || "InvalidCrunchStateToEnd",
          errorNumber: error.error?.errorCode?.number,
        },
        error
      );

      return this.handleError(customError);
    }

    // Fall back to generic transaction error handling
    return this.handleTransactionError(error, crunchName);
  }
}
