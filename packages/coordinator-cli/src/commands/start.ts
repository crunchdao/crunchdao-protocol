import chalk from "chalk";
import { CrunchServiceWithContext } from "@crunchdao/sdk";
import { EnhancedBaseCommand } from "@crunchdao/shared-cli";

export class StartCommand extends EnhancedBaseCommand {
  async execute(crunchName: string): Promise<void> {
    const crunchService = CrunchServiceWithContext({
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
        this.displayActionComplete(`Crunch "${crunchName}" started`, false);
        console.log(chalk.gray("The crunch is now accepting model submissions.\n"));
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
