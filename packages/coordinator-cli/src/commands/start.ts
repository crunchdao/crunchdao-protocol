import chalk from "chalk";
import { CrunchServiceWithContext, CrunchAccountServiceWithContext } from "@crunchdao/sdk";
import {
  EnhancedBaseCommand,
  createTableWithoutBorders,
  formatAddressWithLink,
} from "@crunchdao/shared-cli";

export class StartCommand extends EnhancedBaseCommand {
  async execute(crunchName: string): Promise<void> {
    const crunchService = CrunchServiceWithContext({
      program: this.coordinatorProgram,
    });

    const crunchAccountService = CrunchAccountServiceWithContext({
      program: this.coordinatorProgram,
    });

    try {
      await this.executeOrProposeInstructions(async () => {
        const { instructions } = await crunchService.startCrunchInstruction(
          crunchName,
          this.getSigner()
        );
        return instructions;
      }, `Start crunch "${crunchName}"`);

      if (!this.isMultisigMode()) {
        const crunchAddress = crunchAccountService.getCrunchAddress(crunchName);

        console.log(chalk.green.bold("\n✅ Crunch Started Successfully\n"));

        const table = createTableWithoutBorders();
        table.push(
          [chalk.yellow("Name:"), chalk.white(crunchName)],
          [chalk.yellow("State:"), chalk.cyan("Started")],
          [chalk.yellow("Address:"), formatAddressWithLink(crunchAddress.toBase58(), this.network)]
        );
        console.log(table.toString());

        console.log(chalk.gray("\nThe crunch is now active and accepting model submissions."));
      }
    } catch (error) {
      this.handleStartError(error, crunchName);
    }
  }

  private handleStartError(error: any, crunchName: string): never {
    // Check for invalid crunch state to start error - multiple detection methods
    const isInvalidCrunchState = error?.error?.errorCode.code === "InvalidCrunchStateToStart";

    if (isInvalidCrunchState) {
      const customError = this.createEnhancedError(
        `Cannot start crunch "${crunchName}". The crunch is not in the created state (it may already be started, ended, or in another state).`,
        "InvalidCrunchStateError",
        "INVALID_CRUNCH_STATE_TO_START",
        {
          crunchName,
          errorCode: error.error?.errorCode?.code || "InvalidCrunchStateToStart",
          errorNumber: error.error?.errorCode?.number || 6008,
          suggestion: "Check the crunch status using: crunch get <name>",
        },
        error
      );

      return this.handleError(customError);
    }

    // Fall back to generic transaction error handling
    return this.handleTransactionError(error, crunchName);
  }
}
