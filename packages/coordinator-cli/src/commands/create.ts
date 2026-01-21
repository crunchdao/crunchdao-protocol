import chalk from "chalk";
import { PublicKey } from "@solana/web3.js";
import { CrunchServiceWithContext, CrunchAccountServiceWithContext } from "@crunchdao/sdk";
import {
  EnhancedBaseCommand,
  createTableWithoutBorders,
  formatAddressWithLink,
} from "@crunchdao/shared-cli";

export class CreateCommand extends EnhancedBaseCommand {
  async execute(name: string, payoutAmount: string, maxModelsPerCruncher: string): Promise<void> {
    const crunchService = CrunchServiceWithContext({
      program: this.coordinatorProgram,
    });

    const crunchAccountService = CrunchAccountServiceWithContext({
      program: this.coordinatorProgram,
    });

    const crunchData = {
      name,
      payoutAmount: parseInt(payoutAmount) || 10,
      maxModelsPerCruncher: parseInt(maxModelsPerCruncher) || 2,
    };

    try {
      await this.executeOrProposeInstructions(async () => {
        return [await crunchService.createCrunchInstruction(crunchData, this.getSigner())];
      }, `Create crunch "${name}" (payout: ${crunchData.payoutAmount} USDC, max models: ${crunchData.maxModelsPerCruncher})`);

      if (!this.isMultisigMode()) {
        const crunchAddress = crunchAccountService.getCrunchAddress(name);

        // Derive reward vault PDA: seeds = ["crunch_vault", crunch.key()]
        const [rewardVault] = PublicKey.findProgramAddressSync(
          [Buffer.from("crunch_vault"), crunchAddress.toBuffer()],
          this.coordinatorProgram.programId
        );

        console.log(chalk.green.bold("\n✅ Crunch Created Successfully\n"));

        const table = createTableWithoutBorders();
        table.push(
          [chalk.yellow("Name:"), chalk.white(name)],
          [chalk.yellow("State:"), chalk.blue("Created")],
          [chalk.yellow("Address:"), formatAddressWithLink(crunchAddress.toBase58(), this.network)],
          [
            chalk.yellow("Reward Vault:"),
            formatAddressWithLink(rewardVault.toBase58(), this.network),
          ],
          [chalk.yellow("Payout:"), chalk.white(`${crunchData.payoutAmount} USDC`)],
          [
            chalk.yellow("Max Models:"),
            chalk.white(`${crunchData.maxModelsPerCruncher} per cruncher`),
          ]
        );
        console.log(table.toString());

        console.log(
          chalk.gray("\nUse 'crunch start " + name + "' to start accepting submissions.")
        );
      }
    } catch (error) {
      this.handleCreateError(error, name);
    }
  }

  private handleCreateError(error: any, crunchName: string): never {
    // Check for crunch already exists error
    if (
      error.transactionLogs &&
      error.transactionLogs.some(
        (log: string) => log.includes("already in use") && log.includes("Allocate: account Address")
      )
    ) {
      // Extract the crunch address from the transaction logs
      const addressMatch = error.transactionLogs
        .find((log: string) => log.includes("already in use"))
        ?.match(/address: ([A-Za-z0-9]{32,44})/);
      const crunchAddress = addressMatch ? addressMatch[1] : "unknown";

      const customError = this.createEnhancedError(
        `Crunch "${crunchName}" already exists at address ${crunchAddress}`,
        "CrunchAlreadyExistsError",
        "CRUNCH_ALREADY_EXISTS",
        {
          crunchName,
          crunchAddress,
          suggestion: "Use a different name or start the existing crunch",
        },
        error
      );

      return this.handleError(customError);
    }

    // Fall back to generic transaction error handling
    return this.handleTransactionError(error, crunchName);
  }
}
