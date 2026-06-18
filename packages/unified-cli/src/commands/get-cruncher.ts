import { PublicKey } from "@solana/web3.js";
import chalk from "chalk";
import {
  CrunchAccountServiceWithContext,
  CrunchModelsService,
  clientConfigFromProgram,
  formatMicroUsdcToUsdc,
  getPayoutClaimRecordAddress,
  isAccountDoesNotExistError,
} from "@crunchdao/sdk";
import {
  EnhancedBaseCommand,
  createTable,
  createTableWithoutBorders,
  formatAddressWithLink,
  tableHeader,
  orange,
} from "@crunchdao/shared-cli";

/**
 * Command to get detailed information about a cruncher registered in a crunch competition
 */
export class GetCruncherCommand extends EnhancedBaseCommand {
  async execute(crunchName: string, cruncherWallet: string): Promise<void> {
    if (!crunchName) {
      console.error("Error: Crunch name parameter is required");
      process.exit(400);
    }

    if (!cruncherWallet) {
      console.error("Error: Cruncher wallet address parameter is required");
      process.exit(400);
    }

    // Validate cruncher wallet address
    let cruncherWalletAddress: PublicKey;
    try {
      cruncherWalletAddress = new PublicKey(cruncherWallet);
    } catch {
      console.error(`Error: Invalid cruncher wallet address: ${cruncherWallet}`);
      process.exit(400);
    }

    const crunchAccountService = CrunchAccountServiceWithContext({
      program: this.coordinatorProgram,
    });

    try {
      // Get crunch address
      const crunchAddress = crunchAccountService.getCrunchAddress(crunchName);

      // Derive the Cruncher PDA from the wallet address
      const cruncherAddress = crunchAccountService.getCruncherAddress(cruncherWalletAddress);

      // Fetch cruncher account to get the name
      let cruncherName = "Unknown";
      try {
        const cruncherAccount = await this.coordinatorProgram.account.cruncher.fetch(
          cruncherAddress
        );
        cruncherName = cruncherAccount.name;
      } catch {
        // Cruncher account might not exist, that's okay
      }

      // Fetch the payout claim record
      let claimRecord = null;
      let cruncherIndex = -1;
      try {
        const claimRecordData = await crunchAccountService.getPayoutClaimRecordForCruncher(
          crunchAddress,
          cruncherAddress
        );
        claimRecord = claimRecordData.account;
        cruncherIndex = claimRecord.cruncherIndex;
      } catch (error) {
        if (isAccountDoesNotExistError(error)) {
          console.error(
            chalk.red(
              `\n❌ Cruncher wallet ${cruncherWalletAddress.toBase58()} is not registered in crunch "${crunchName}"`
            )
          );
          process.exit(404);
        }
        throw error;
      }

      // Fetch crunch models to find models for this cruncher
      let cruncherModels: any[] = [];
      try {
        const crunchModelsService = new CrunchModelsService(
          crunchAddress,
          clientConfigFromProgram(this.coordinatorProgram)
        );
        const allModels = await crunchModelsService.getCrunchModels();
        cruncherModels = allModels.filter((model: any) => model.cruncherIndex === cruncherIndex);
      } catch (error) {
        if (!isAccountDoesNotExistError(error)) {
          console.warn("⚠️  Could not fetch crunch models");
        }
      }

      // Fetch model details
      const modelDetails = [];
      for (const activeModel of cruncherModels) {
        try {
          const modelAccount = await crunchAccountService.getModelByAddress(activeModel.modelKey);
          if (modelAccount) {
            modelDetails.push({
              id: modelAccount.id,
              address: activeModel.modelKey.toString(),
              desiredState: activeModel.desiredState,
              submissionId: modelAccount.submissionId,
            });
          }
        } catch {
          modelDetails.push({
            id: "Unknown",
            address: activeModel.modelKey.toString(),
            desiredState: activeModel.desiredState,
            submissionId: "",
          });
        }
      }

      // Fetch checkpoints and prizes
      const checkpointPrizes = [];
      let totalPrizes = 0;
      try {
        const checkpoints = await crunchAccountService.getCheckpointsForCrunch(crunchAddress);

        for (const checkpoint of checkpoints) {
          const prize = checkpoint.account.prizes.find(
            (p: any) => p.cruncherIndex === cruncherIndex
          );

          if (prize) {
            const prizeAmount = Number(prize.prize);
            totalPrizes += prizeAmount;

            checkpointPrizes.push({
              checkpointIndex: checkpoint.account.index,
              checkpointAddress: checkpoint.address.toBase58(),
              prizeAmount: prizeAmount,
              prizeAmountFormatted: formatMicroUsdcToUsdc(prizeAmount),
              claimed: prize.claimed,
              timestamp: new Date(Number(checkpoint.account.timestamp) * 1000).toISOString(),
            });
          }
        }
      } catch (error) {
        if (!isAccountDoesNotExistError(error)) {
          console.warn("⚠️  Could not fetch checkpoints");
        }
      }

      const output = {
        crunch: crunchName,
        crunchAddress: crunchAddress.toBase58(),
        cruncher: {
          name: cruncherName,
          walletAddress: cruncherWalletAddress.toBase58(),
          pdaAddress: cruncherAddress.toBase58(),
          index: cruncherIndex,
        },
        claimRecord: {
          address: getPayoutClaimRecordAddress(crunchAddress, cruncherAddress).toBase58(),
          cruncherIndex: claimRecord.cruncherIndex,
        },
        models: {
          count: modelDetails.length,
          details: modelDetails,
        },
        prizes: {
          count: checkpointPrizes.length,
          totalAmount: totalPrizes,
          totalAmountFormatted: formatMicroUsdcToUsdc(totalPrizes),
          details: checkpointPrizes,
        },
      };

      if (this.resolvedOptions.output === "json") {
        this.output(output);
      } else {
        this.displayCruncherInfo(output);
      }
    } catch (error) {
      if (error instanceof Error && error.message.includes("Account does not exist")) {
        console.error(chalk.red(`\n❌ Crunch "${crunchName}" not found`));
        process.exit(404);
      }
      throw error;
    }
  }

  private displayCruncherInfo(data: any): void {
    console.log(chalk.cyan.bold(`\nCruncher Information`));
    console.log(chalk.gray("═".repeat(80)));

    // Crunch info
    console.log(orange("\nCrunch:"));
    console.log(`  Name: ${chalk.white(data.crunch)}`);
    console.log(`  Address: ${formatAddressWithLink(data.crunchAddress, this.network)}`);

    // Cruncher info
    console.log(orange("\nCruncher:"));
    const cruncherTable = createTableWithoutBorders();
    cruncherTable.push(
      [tableHeader("Name:"), chalk.white(data.cruncher.name)],
      [tableHeader("Wallet:"), formatAddressWithLink(data.cruncher.walletAddress, this.network)],
      [tableHeader("PDA:"), formatAddressWithLink(data.cruncher.pdaAddress, this.network)],
      [tableHeader("Index:"), chalk.cyan(data.cruncher.index.toString())]
    );
    console.log(cruncherTable.toString());

    // Claim record
    console.log(orange("\nPayout Claim Record:"));
    const claimTable = createTableWithoutBorders();
    claimTable.push(
      [tableHeader("Address:"), formatAddressWithLink(data.claimRecord.address, this.network)],
      [tableHeader("Cruncher Index:"), chalk.cyan(data.claimRecord.cruncherIndex.toString())]
    );
    console.log(claimTable.toString());

    // Models
    console.log(orange("\nModels:"));
    if (data.models.count === 0) {
      console.log(chalk.gray("  No models registered"));
    } else {
      console.log(chalk.white(`  Total: ${chalk.cyan(data.models.count.toString())}`));

      const modelsTable = createTable({ colWidths: [20, 30, 15, 15] });
      modelsTable.push([
        tableHeader("Model ID"),
        tableHeader("Address"),
        tableHeader("State"),
        tableHeader("Submission"),
      ]);

      for (const model of data.models.details) {
        modelsTable.push([
          chalk.white(model.id || "Unknown"),
          formatAddressWithLink(model.address, this.network),
          chalk.cyan(model.desiredState),
          chalk.gray(model.submissionId || "-"),
        ]);
      }

      console.log(modelsTable.toString());
    }

    // Prizes
    console.log(orange("\nPrizes from Checkpoints:"));
    if (data.prizes.count === 0) {
      console.log(chalk.gray("  No prizes assigned yet"));
    } else {
      console.log(
        chalk.white(
          `  Total: ${chalk.green(data.prizes.totalAmountFormatted)} USDC (${
            data.prizes.count
          } checkpoint${data.prizes.count > 1 ? "s" : ""})`
        )
      );

      const prizesTable = createTable({ colWidths: [10, 30, 15, 10, 20] });
      prizesTable.push([
        tableHeader("CP #"),
        tableHeader("Address"),
        tableHeader("Prize"),
        tableHeader("Claimed"),
        tableHeader("Date"),
      ]);

      for (const prize of data.prizes.details) {
        prizesTable.push([
          chalk.cyan(prize.checkpointIndex.toString()),
          formatAddressWithLink(prize.checkpointAddress, this.network),
          chalk.green(prize.prizeAmountFormatted + " USDC"),
          prize.claimed ? chalk.green("✓") : chalk.red("✗"),
          chalk.gray(new Date(prize.timestamp).toLocaleDateString()),
        ]);
      }

      console.log(prizesTable.toString());
    }

    console.log(chalk.gray("\n" + "═".repeat(80)));
  }
}
