import { PublicKey } from "@solana/web3.js";
import { getAccount } from "@solana/spl-token";
import chalk from "chalk";
import {
  CrunchServiceWithContext,
  CrunchAccountServiceWithContext,
  formatMicroUsdcToUsdc,
} from "@crunchdao/sdk";
import {
  EnhancedBaseCommand,
  createTable,
  createTableWithoutBorders,
  formatAddressWithLink,
  readPrizeJsonFile,
  tableHeader,
} from "@crunchdao/shared-cli";

export class CrunchCreateHandler extends EnhancedBaseCommand {
  async execute(
    name: string,
    payoutAmount: string,
    maxModelsPerCruncher: string = "2"
  ): Promise<void> {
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
        this.displayActionComplete(`Crunch "${name}" created`, false);

        const crunchAddress = crunchAccountService.getCrunchAddress(name);

        const table = createTableWithoutBorders();
        table.push(
          [
            chalk.gray("Crunch Address:"),
            formatAddressWithLink(crunchAddress.toBase58(), this.network),
          ],
          [chalk.gray("Payout Amount:"), chalk.white(`${crunchData.payoutAmount} USDC`)],
          [
            chalk.gray("Max Models:"),
            chalk.white(`${crunchData.maxModelsPerCruncher} per cruncher`),
          ]
        );
        console.log(table.toString());

        console.log(chalk.yellow("\nNext steps:"));
        console.log(
          chalk.gray(`  1. Fund the crunch: crunch crunch deposit-reward ${name} <amount>`)
        );
        console.log(chalk.gray(`  2. Start the crunch: crunch crunch start ${name}\n`));
      }
    } catch (error) {
      this.handleCreateError(error, name);
    }
  }

  private handleCreateError(error: any, crunchName: string): never {
    if (
      error.transactionLogs &&
      error.transactionLogs.some(
        (log: string) => log.includes("already in use") && log.includes("Allocate: account Address")
      )
    ) {
      const customError = this.createEnhancedError(
        `Crunch "${crunchName}" already exists`,
        "CrunchAlreadyExistsError",
        "CRUNCH_ALREADY_EXISTS",
        { crunchName, suggestion: "Use a different name or start the existing crunch" },
        error
      );
      return this.handleError(customError);
    }
    return this.handleTransactionError(error, crunchName);
  }
}

export class CrunchStartHandler extends EnhancedBaseCommand {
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
    const isInvalidCrunchState = error?.error?.errorCode?.code === "InvalidCrunchStateToStart";

    if (isInvalidCrunchState) {
      const customError = this.createEnhancedError(
        `Cannot start crunch "${crunchName}". The crunch is not in the created state.`,
        "InvalidCrunchStateError",
        "INVALID_CRUNCH_STATE_TO_START",
        { crunchName, suggestion: "Check the crunch status using: crunch crunch get <name>" },
        error
      );
      return this.handleError(customError);
    }
    return this.handleTransactionError(error, crunchName);
  }
}

export class CrunchGetHandler extends EnhancedBaseCommand {
  async execute(crunchName: string): Promise<void> {
    try {
      const crunchAccountService = CrunchAccountServiceWithContext({
        program: this.coordinatorProgram,
      });

      const crunchAddress = crunchAccountService.getCrunchAddress(crunchName);
      const crunch = await this.coordinatorProgram.account.crunch.fetch(crunchAddress);

      let vaultBalance = "0";
      try {
        const vaultAccount = await getAccount(this.provider.connection, crunch.rewardVault);
        vaultBalance = formatMicroUsdcToUsdc(Number(vaultAccount.amount), 6);
      } catch {
        // Vault may not exist yet
      }

      const state = Object.keys(crunch.state)[0];

      if (this.resolvedOptions.output === "json") {
        this.output({
          name: crunch.name,
          address: crunchAddress.toBase58(),
          coordinator: crunch.coordinator.toBase58(),
          state,
          payoutAmount: formatMicroUsdcToUsdc(crunch.payoutAmount.toNumber(), 6),
          vaultBalance,
          maxModelsPerCruncher: crunch.maxModelsPerCruncher,
          lastCheckpointIndex: crunch.lastCheckpointIndex,
          rewardVault: crunch.rewardVault.toBase58(),
        });
      } else {
        console.log(chalk.cyan.bold(`\n📋 Crunch: ${crunchName}`));
        console.log(chalk.gray("═".repeat(60)));

        const table = createTableWithoutBorders();
        table.push(
          [tableHeader("Address:"), formatAddressWithLink(crunchAddress.toBase58(), this.network)],
          [
            tableHeader("Coordinator:"),
            formatAddressWithLink(crunch.coordinator.toBase58(), this.network),
          ],
          [tableHeader("State:"), this.formatState(state)],
          [
            tableHeader("Payout Amount:"),
            chalk.green(formatMicroUsdcToUsdc(crunch.payoutAmount.toNumber(), 6) + " USDC"),
          ],
          [tableHeader("Vault Balance:"), chalk.cyan(vaultBalance + " USDC")],
          [tableHeader("Max Models:"), chalk.white(crunch.maxModelsPerCruncher.toString())],
          [tableHeader("Checkpoints:"), chalk.white(crunch.lastCheckpointIndex.toString())],
          [
            tableHeader("Reward Vault:"),
            formatAddressWithLink(crunch.rewardVault.toBase58(), this.network),
          ]
        );
        console.log(table.toString());
      }
    } catch (error) {
      this.handleTransactionError(error, crunchName);
    }
  }

  private formatState(state: string): string {
    switch (state.toLowerCase()) {
      case "created":
        return chalk.blue("🔵 Created");
      case "started":
        return chalk.green("🟢 Started");
      case "ended":
        return chalk.red("🔴 Ended");
      case "drained":
        return chalk.gray("🔘 Drained");
      default:
        return chalk.white(`⚪ ${state}`);
    }
  }
}

export class CrunchDepositRewardHandler extends EnhancedBaseCommand {
  async execute(crunchName: string, amount: string): Promise<void> {
    const crunchService = CrunchServiceWithContext({
      program: this.coordinatorProgram,
    });

    const crunchAccountService = CrunchAccountServiceWithContext({
      program: this.coordinatorProgram,
    });

    try {
      const crunchAddress = crunchAccountService.getCrunchAddress(crunchName);

      await this.executeOrProposeInstructions(async () => {
        const instruction = await crunchService.depositRewardUsdcInstruction(
          crunchAddress,
          parseFloat(amount),
          this.getSigner()
        );
        return [instruction];
      }, `Deposit ${amount} USDC rewards to "${crunchName}"`);

      if (!this.isMultisigMode()) {
        this.displayActionComplete(`${amount} USDC deposited to crunch "${crunchName}"`, false);

        const table = createTableWithoutBorders();
        table.push(
          [
            chalk.gray("Crunch Address:"),
            formatAddressWithLink(crunchAddress.toBase58(), this.network),
          ],
          [chalk.gray("Amount Deposited:"), chalk.white(`${amount} USDC`)]
        );
        console.log(table.toString());
        console.log(chalk.gray("Rewards have been added to the crunch's reward vault.\n"));
      }
    } catch (error) {
      this.handleDepositError(error, crunchName);
    }
  }

  private handleDepositError(error: any, crunchName?: string): never {
    const isUsdcAtaError =
      error.transactionLogs?.some((log: string) =>
        log.includes("Program log: Error: InvalidAccountData")
      ) &&
      error.transactionLogs?.some((log: string) =>
        log.includes("TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA")
      );

    if (isUsdcAtaError) {
      const customError = this.createEnhancedError(
        `USDC Associated Token Account not found for coordinator`,
        "UsdcAtaNotFoundError",
        "USDC_ATA_NOT_FOUND",
        { suggestion: "Create a USDC token account for your wallet" },
        error
      );
      return this.handleError(customError);
    }

    const isInsufficientUsdcFunds =
      error.transactionLogs?.some((log: string) =>
        log.includes("Program log: Error: insufficient funds")
      ) &&
      error.transactionLogs?.some((log: string) =>
        log.includes("TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA")
      );

    if (isInsufficientUsdcFunds) {
      const customError = this.createEnhancedError(
        `Insufficient USDC balance in coordinator account`,
        "InsufficientUsdcFundsError",
        "INSUFFICIENT_USDC_FUNDS",
        { suggestion: "Transfer USDC tokens to your wallet" },
        error
      );
      return this.handleError(customError);
    }

    return this.handleTransactionError(error, crunchName);
  }
}

export class CrunchEndHandler extends EnhancedBaseCommand {
  async execute(crunchName: string): Promise<void> {
    const crunchService = CrunchServiceWithContext({
      program: this.coordinatorProgram,
    });

    try {
      await this.executeOrProposeInstructions(async () => {
        const { instructions } = await crunchService.endCrunchInstruction(
          crunchName,
          this.getSigner()
        );
        return instructions;
      }, `End crunch "${crunchName}"`);

      if (!this.isMultisigMode()) {
        this.displayActionComplete(`Crunch "${crunchName}" ended`, false);
        console.log(chalk.gray("The crunch is no longer accepting model submissions.\n"));
      }
    } catch (error) {
      this.handleTransactionError(error, crunchName);
    }
  }
}

export class CrunchMarginHandler extends EnhancedBaseCommand {
  async execute(crunchName: string): Promise<void> {
    const crunchService = CrunchServiceWithContext({
      program: this.coordinatorProgram,
    });

    try {
      await this.executeOrProposeInstructions(async () => {
        const instruction = await crunchService.marginPayoutInstruction(
          crunchName,
          this.getSigner()
        );
        return [instruction];
      }, `Process margin payout for "${crunchName}"`);

      if (!this.isMultisigMode()) {
        this.displayActionComplete(`Margin payout processed for "${crunchName}"`, false);
      }
    } catch (error) {
      this.handleTransactionError(error, crunchName);
    }
  }
}

export class CrunchDrainHandler extends EnhancedBaseCommand {
  async execute(crunchName: string): Promise<void> {
    const crunchService = CrunchServiceWithContext({
      program: this.coordinatorProgram,
    });

    try {
      await this.executeOrProposeInstructions(async () => {
        const instruction = await crunchService.drainCrunchInstruction(
          crunchName,
          this.getSigner()
        );
        return [instruction];
      }, `Drain crunch "${crunchName}"`);

      if (!this.isMultisigMode()) {
        this.displayActionComplete(`Crunch "${crunchName}" drained`, false);
      }
    } catch (error) {
      this.handleTransactionError(error, crunchName);
    }
  }
}

export class CrunchCheckpointCreateHandler extends EnhancedBaseCommand {
  async execute(crunchName: string, prizeFileName: string, dryrun: boolean = false): Promise<void> {
    const crunchService = CrunchServiceWithContext({
      program: this.coordinatorProgram,
    });

    try {
      const prizes = readPrizeJsonFile(prizeFileName);

      console.log(chalk.cyan("🔄 Preparing prizes..."));
      const preparedPrizes = await crunchService.checkpointPreparePrizes(crunchName, prizes);
      console.log(chalk.green(`✅ Prepared ${preparedPrizes.length} prizes`));

      if (dryrun) {
        console.log(chalk.yellow("\n🔍 Dry run - no transaction will be sent\n"));
        const totalPayout = preparedPrizes.reduce((sum, p) => sum + p.prize, 0);
        console.log(`Total payout: ${formatMicroUsdcToUsdc(totalPayout)} USDC`);
        return;
      }

      const totalPayout = preparedPrizes.reduce((sum, p) => sum + p.prize, 0);
      const detailedMemo = `Create checkpoint for "${crunchName}" with ${
        preparedPrizes.length
      } prizes (${formatMicroUsdcToUsdc(totalPayout)} total)`;

      await this.executeOrProposeInstructions(
        async () => {
          return await crunchService.checkpointCreate(crunchName, preparedPrizes, this.getSigner());
        },
        detailedMemo,
        { useMultisigBatch: true }
      );

      if (!this.isMultisigMode()) {
        this.displayActionComplete(`Checkpoint created for "${crunchName}"`, false);
        console.log(chalk.gray(`Processed ${preparedPrizes.length} prizes\n`));
      }
    } catch (error) {
      this.handleTransactionError(error, crunchName);
    }
  }
}

export class CrunchCheckpointGetCurrentHandler extends EnhancedBaseCommand {
  async execute(crunchName: string): Promise<void> {
    try {
      const crunchAccountService = CrunchAccountServiceWithContext({
        program: this.coordinatorProgram,
      });

      const crunchAddress = crunchAccountService.getCrunchAddress(crunchName);
      const checkpoint = await crunchAccountService.getCurrentCheckpoint(crunchAddress);

      if (!checkpoint) {
        console.log(chalk.yellow(`No checkpoint found for crunch "${crunchName}"`));
        return;
      }

      const data = this.transformCheckpoint(checkpoint);

      if (this.resolvedOptions.output === "json") {
        this.output(data);
      } else {
        this.displayCheckpoint(data, crunchName, true);
      }
    } catch (error) {
      this.handleTransactionError(error, crunchName);
    }
  }

  private transformCheckpoint(checkpoint: any) {
    return {
      address: checkpoint.address.toBase58(),
      index: checkpoint.account.index,
      status: Object.keys(checkpoint.account.status)[0],
      timestamp: new Date(Number(checkpoint.account.timestamp) * 1000).toISOString(),
      totalPrizes: checkpoint.account.prizes.length,
      prizes: checkpoint.account.prizes.map((p: any) => ({
        prize: formatMicroUsdcToUsdc(Number(p.prize)),
        cruncherIndex: p.cruncherIndex,
        claimed: p.claimed,
      })),
    };
  }

  private displayCheckpoint(data: any, crunchName: string, isCurrent: boolean) {
    const title = isCurrent
      ? `Current Checkpoint for: ${crunchName}`
      : `Checkpoint #${data.index} for: ${crunchName}`;
    console.log(chalk.cyan.bold(`\n📋 ${title}`));
    console.log(chalk.gray("═".repeat(60)));

    const table = createTableWithoutBorders();
    table.push(
      [tableHeader("Address:"), formatAddressWithLink(data.address, this.network)],
      [tableHeader("Index:"), chalk.white(data.index.toString())],
      [tableHeader("Status:"), chalk.white(data.status)],
      [tableHeader("Created:"), chalk.white(data.timestamp)],
      [tableHeader("Total Prizes:"), chalk.green(data.totalPrizes.toString())]
    );
    console.log(table.toString());

    if (data.prizes.length > 0) {
      console.log(chalk.cyan.bold("\nPrizes (first 10):"));
      const prizesTable = createTable({ colWidths: [5, 15, 15, 10] });
      prizesTable.push([
        tableHeader("#"),
        tableHeader("Amount"),
        tableHeader("Cruncher Idx"),
        tableHeader("Claimed"),
      ]);

      data.prizes.slice(0, 10).forEach((p: any, i: number) => {
        prizesTable.push([
          chalk.white((i + 1).toString()),
          chalk.green(p.prize + " USDC"),
          chalk.white(p.cruncherIndex.toString()),
          p.claimed ? chalk.green("✓") : chalk.red("✗"),
        ]);
      });

      if (data.prizes.length > 10) {
        prizesTable.push([
          chalk.gray("..."),
          chalk.gray(`+${data.prizes.length - 10} more`),
          "",
          "",
        ]);
      }

      console.log(prizesTable.toString());
    }
  }
}

export class CrunchCheckpointGetHandler extends EnhancedBaseCommand {
  async execute(crunchName: string, checkpointIndex: string): Promise<void> {
    try {
      const crunchAccountService = CrunchAccountServiceWithContext({
        program: this.coordinatorProgram,
      });

      const crunchAddress = crunchAccountService.getCrunchAddress(crunchName);
      const checkpointAddress = crunchAccountService.getCheckpointAddress(
        crunchAddress,
        parseInt(checkpointIndex)
      );

      const checkpointAccount = await this.coordinatorProgram.account.checkpoint.fetch(
        checkpointAddress
      );

      const data = {
        address: checkpointAddress.toBase58(),
        index: checkpointAccount.index,
        status: Object.keys(checkpointAccount.status)[0],
        timestamp: new Date(Number(checkpointAccount.timestamp) * 1000).toISOString(),
        totalPrizes: checkpointAccount.prizes.length,
        prizes: checkpointAccount.prizes.map((p: any) => ({
          prize: formatMicroUsdcToUsdc(Number(p.prize)),
          cruncherIndex: p.cruncherIndex,
          claimed: p.claimed,
        })),
      };

      if (this.resolvedOptions.output === "json") {
        this.output(data);
      } else {
        console.log(chalk.cyan.bold(`\n📋 Checkpoint #${checkpointIndex} for: ${crunchName}`));
        console.log(chalk.gray("═".repeat(60)));

        const table = createTableWithoutBorders();
        table.push(
          [tableHeader("Address:"), formatAddressWithLink(data.address, this.network)],
          [tableHeader("Index:"), chalk.white(data.index.toString())],
          [tableHeader("Status:"), chalk.white(data.status)],
          [tableHeader("Created:"), chalk.white(data.timestamp)],
          [tableHeader("Total Prizes:"), chalk.green(data.totalPrizes.toString())]
        );
        console.log(table.toString());
      }
    } catch (error) {
      this.handleTransactionError(error, crunchName);
    }
  }
}

export class CrunchSetFundConfigHandler extends EnhancedBaseCommand {
  async execute(
    crunchName: string,
    cruncherPct: string,
    dataproviderPct: string,
    computeProviderPct: string
  ): Promise<void> {
    const crunchService = CrunchServiceWithContext({
      program: this.coordinatorProgram,
    });

    const config = {
      cruncherPct: parseInt(cruncherPct),
      dataproviderPct: parseInt(dataproviderPct),
      computeProviderPct: parseInt(computeProviderPct),
    };

    if (config.cruncherPct + config.dataproviderPct + config.computeProviderPct !== 100) {
      console.log(chalk.red("Error: Percentages must sum to 100"));
      return;
    }

    try {
      await this.executeOrProposeInstructions(async () => {
        const instruction = await crunchService.setFundConfigInstruction(
          crunchName,
          config,
          this.getSigner()
        );
        return [instruction];
      }, `Set fund config for "${crunchName}" (${config.cruncherPct}/${config.dataproviderPct}/${config.computeProviderPct})`);

      if (!this.isMultisigMode()) {
        this.displayActionComplete(`Fund config set for "${crunchName}"`, false);
        console.log(
          chalk.gray(
            `Cruncher: ${config.cruncherPct}%, Data: ${config.dataproviderPct}%, Compute: ${config.computeProviderPct}%\n`
          )
        );
      }
    } catch (error) {
      this.handleTransactionError(error, crunchName);
    }
  }
}
