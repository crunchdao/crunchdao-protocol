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
      const signer = this.getSigner();
      await this.executeOrProposeInstructions(async () => {
        return [await registerCoordinatorInstruction(this.coordinatorProgram, name, signer)];
      }, `Register coordinator "${name}"`);

      if (!this.isMultisigMode()) {
        const coordinatorAddress = getCoordinatorAddress(signer);

        console.log(chalk.green.bold("\n✅ Coordinator Registered Successfully\n"));

        const table = createTableWithoutBorders();
        table.push(
          [chalk.yellow("Name:"), chalk.white(name)],
          [chalk.yellow("State:"), chalk.blue("Pending Approval")],
          [
            chalk.yellow("Address:"),
            formatAddressWithLink(coordinatorAddress.toBase58(), this.network),
          ],
          [chalk.yellow("Owner:"), formatAddressWithLink(signer.toBase58(), this.network)]
        );
        console.log(table.toString());

        console.log(
          chalk.gray("\nOnce approved by admin, this coordinator can create and manage crunches.")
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
