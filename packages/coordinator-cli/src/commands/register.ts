import chalk from "chalk";
import { registerCoordinatorInstruction, getCoordinatorAddress } from "@crunchdao/sdk";
import {
  EnhancedBaseCommand,
  createTableWithoutBorders,
  formatAddressWithLink,
} from "@crunchdao/shared-cli";

export class RegisterCommand extends EnhancedBaseCommand {
  async execute(name: string): Promise<void> {
    try {
      await this.executeOrProposeInstructions(async () => {
        return [
          await registerCoordinatorInstruction(this.coordinatorProgram, name, this.getSigner()),
        ];
      }, `Registering coordinator ${name}`);

      if (!this.isMultisigMode()) {
        this.displayActionComplete(`Coordinator "${name}" registered`, false);

        // Display additional info
        const signer = this.getSigner();
        const coordinatorAddress = getCoordinatorAddress(signer);

        const table = createTableWithoutBorders();
        table.push(
          [
            chalk.gray("Coordinator Address:"),
            formatAddressWithLink(coordinatorAddress.toBase58(), this.network),
          ],
          [chalk.gray("Owner:"), formatAddressWithLink(signer.toBase58(), this.network)],
          [chalk.gray("Status:"), chalk.yellow("Pending Approval")]
        );
        console.log(table.toString());
        console.log(
          chalk.gray("The coordinator must be approved by admin before it can create crunches.\n")
        );
      }
    } catch (error) {
      this.handleRegisterError(name, error);
    }
  }

  private handleRegisterError(name: string, error: any): never {
    // Check for coordinator already registered error
    if (
      error.transactionLogs &&
      error.transactionLogs.some(
        (log: string) => log.includes("already in use") && log.includes("Allocate: account Address")
      )
    ) {
      const coordinatorAddress = this.provider.wallet.publicKey.toBase58();

      const customError = new Error(
        `Coordinator already registered for address ${coordinatorAddress}`
      );
      customError.name = "CoordinatorAlreadyRegisteredError";
      (customError as any).code = "COORDINATOR_ALREADY_REGISTERED";
      (customError as any).details = {
        coordinatorAddress,
        coordinatorName: name,
        originalError: error.message || String(error),
      };

      return this.handleError(customError);
    }

    // Fall back to generic transaction error handling
    return this.handleTransactionError(error);
  }
}
