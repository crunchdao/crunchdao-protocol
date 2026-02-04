import { Command } from "commander";
import chalk from "chalk";
import { PublicKey } from "@solana/web3.js";
import { getAccount } from "@solana/spl-token";
import {
  BaseCommand,
  createTable,
  formatAddressWithLink,
  tableHeader,
} from "@crunchdao/shared-cli";
import { getCrunchesForCoordinatorWallet, formatMicroUsdcToUsdc, log } from "@crunchdao/sdk";
import { applyStyledHelp, colors, helpStyles, addGlobalOptions } from "../shared/help-formatter";

// Seed from the coordinator program for registration state
const CRUNCH_REGISTRATION_STATE_SEED = "crunch_registration_state_2";

/**
 * List Crunches Command - uses BaseCommand for proper SDK integration
 */
class ListCrunchesCommand extends BaseCommand {
  private formatStatus(status: string): string {
    switch (status.toLowerCase()) {
      case "created":
        return chalk.blue("🔵 Created");
      case "started":
        return chalk.green("🟢 Started");
      case "ended":
        return chalk.red("🔴 Ended");
      case "drained":
        return chalk.gray("🔘 Drained");
      default:
        return chalk.white(`⚪ ${status}`);
    }
  }

  private displayCrunchesInfo(crunches: any[], coordinatorAddress: string) {
    console.log(chalk.cyan.bold(`\nCrunches for Coordinator: ${coordinatorAddress}`));
    console.log(chalk.gray("═".repeat(80)));

    if (crunches.length === 0) {
      console.log(chalk.yellow("No crunches found for this coordinator"));
      return;
    }

    const crunchesTable = createTable({ colWidths: [5, 20, 15, 15, 15, 10, 20, 20, 20] });
    crunchesTable.push([
      tableHeader("#"),
      tableHeader("Name"),
      tableHeader("Status"),
      tableHeader("Payout"),
      tableHeader("Vault Balance"),
      tableHeader("Max Models"),
      tableHeader("Crunch Address"),
      tableHeader("Reward Vault"),
      tableHeader("Vault Authority"),
    ]);

    crunches.forEach((crunch, index) => {
      crunchesTable.push([
        chalk.white((index + 1).toString()),
        chalk.cyan(crunch.name),
        this.formatStatus(crunch.state),
        chalk.green(`${crunch.payoutAmount} USDC`),
        chalk.magenta(`${crunch.vaultBalance} USDC`),
        chalk.white(crunch.maxModels.toString()),
        formatAddressWithLink(crunch.crunchAddress, this.network),
        formatAddressWithLink(crunch.rewardVault, this.network),
        formatAddressWithLink(crunch.rewardVaultAuthority, this.network),
      ]);
    });

    console.log(crunchesTable.toString());
  }

  private displayAllCrunchesTable(crunches: any[]): void {
    console.log(chalk.cyan.bold(`\n📋 All Crunches System-wide`));
    console.log(chalk.gray("═".repeat(140)));

    if (crunches.length === 0) {
      console.log(chalk.yellow("No crunches found in the system"));
      return;
    }

    const table = createTable({
      colWidths: [25, 50, 12, 12, 12, 12, 50],
      head: [
        tableHeader("Name"),
        tableHeader("Coordinator"),
        tableHeader("State"),
        tableHeader("Crunchers"),
        tableHeader("Checkpoint"),
        tableHeader("Max Models"),
        tableHeader("Address"),
      ],
    });

    for (const crunch of crunches) {
      table.push([
        chalk.white(crunch.name),
        formatAddressWithLink(crunch.coordinator, this.network),
        this.formatStatus(crunch.state),
        crunch.registeredCrunchers !== null
          ? chalk.white(crunch.registeredCrunchers.toString())
          : chalk.gray("N/A"),
        chalk.white(crunch.lastCheckpointIndex.toString()),
        chalk.white(crunch.maxModelsPerCruncher.toString()),
        formatAddressWithLink(crunch.address, this.network),
      ]);
    }

    console.log(table.toString());
    console.log(chalk.gray(`\nTotal: ${crunches.length} crunches`));
  }

  private async executeAllCrunches(): Promise<void> {
    log.info("Fetching all Crunch accounts...");

    const crunchAccounts = await this.coordinatorProgram.account.crunch.all();

    if (crunchAccounts.length === 0) {
      console.log(chalk.yellow("\nNo crunch accounts found."));
      return;
    }

    crunchAccounts.sort((a, b) => a.account.name.localeCompare(b.account.name));

    const crunchesWithRegistration = await Promise.all(
      crunchAccounts.map(async (crunchAccount) => {
        const [registrationStatePda] = PublicKey.findProgramAddressSync(
          [Buffer.from(CRUNCH_REGISTRATION_STATE_SEED), crunchAccount.publicKey.toBuffer()],
          this.coordinatorProgram.programId
        );

        let nextIndex: number | null = null;
        try {
          const registrationState =
            await this.coordinatorProgram.account.crunchRegistrationState.fetch(
              registrationStatePda
            );
          nextIndex = registrationState.nextIndex;
        } catch {
          nextIndex = null;
        }

        return {
          address: crunchAccount.publicKey.toBase58(),
          name: crunchAccount.account.name,
          coordinator: crunchAccount.account.coordinator.toBase58(),
          state: Object.keys(crunchAccount.account.state)[0],
          lastCheckpointIndex: crunchAccount.account.lastCheckpointIndex,
          maxModelsPerCruncher: crunchAccount.account.maxModelsPerCruncher,
          registeredCrunchers: nextIndex,
        };
      })
    );

    if (this.resolvedOptions.output === "json") {
      this.output({
        totalCrunches: crunchesWithRegistration.length,
        crunches: crunchesWithRegistration,
      });
    } else {
      this.displayAllCrunchesTable(crunchesWithRegistration);
    }

    log.info(`Found ${crunchesWithRegistration.length} crunch accounts`);
  }

  async execute(ownerWallet?: string, options?: { all?: boolean }): Promise<void> {
    if (options?.all) {
      return this.executeAllCrunches();
    }

    try {
      const walletAddress = ownerWallet ? new PublicKey(ownerWallet) : this.getSigner();

      const crunches = await getCrunchesForCoordinatorWallet(
        this.coordinatorProgram,
        walletAddress
      );

      const crunchList = await Promise.all(
        crunches.map(async (crunch) => {
          const [rewardVaultAuthority] = PublicKey.findProgramAddressSync(
            [Buffer.from("crunch_deposit_authority"), crunch.publicKey.toBuffer()],
            this.coordinatorProgram.programId
          );

          let vaultBalance = "0";
          try {
            const vaultAccount = await getAccount(
              this.provider.connection,
              crunch.account.rewardVault
            );
            vaultBalance = formatMicroUsdcToUsdc(Number(vaultAccount.amount), 0, false);
          } catch (error) {
            log.debug(`Failed to fetch vault balance for ${crunch.account.name}:`, error);
          }

          return {
            name: crunch.account.name,
            state: Object.keys(crunch.account.state)[0],
            payoutAmount: formatMicroUsdcToUsdc(crunch.account.payoutAmount.toNumber(), 0, false),
            vaultBalance,
            maxModels: crunch.account.maxModelsPerCruncher,
            coordinatorAddress: crunch.account.coordinator.toBase58(),
            crunchAddress: crunch.publicKey.toBase58(),
            rewardVault: crunch.account.rewardVault.toBase58(),
            rewardVaultAuthority: rewardVaultAuthority.toBase58(),
            coordinator: formatAddressWithLink(crunch.account.coordinator.toBase58(), this.network),
          };
        })
      );

      const enhancedOutput = {
        coordinatorAddress: walletAddress.toBase58(),
        totalCrunches: crunchList.length,
        crunches: crunchList,
      };

      if (this.resolvedOptions.output === "json") {
        this.output(enhancedOutput);
      } else {
        if (crunchList.length === 0) {
          console.log(chalk.yellow("\nNo crunches found for this coordinator"));
          console.log(chalk.gray(`Coordinator: ${walletAddress.toBase58()}`));
        } else {
          this.displayCrunchesInfo(crunchList, walletAddress.toBase58());
        }
      }
    } catch (error) {
      log.error("Error fetching crunches:", error);
      this.handleError(error);
    }
  }
}

export const crunchCommand = addGlobalOptions(
  applyStyledHelp(new Command("crunch"))
    .description("Crunch competition management")
    .addHelpText(
      "after",
      `
${helpStyles.heading("Documentation:")}
  ${helpStyles.url("https://protocol.crunchdao.com/cli/crunch")}
`
    )
).action(() => {
  crunchCommand.outputHelp();
});

// List command - fully implemented
crunchCommand
  .command("list")
  .description("List crunches")
  .argument("[wallet]", "Coordinator wallet address")
  .option("--all", "List all crunches system-wide")
  .action(async (wallet: string | undefined, options: any, command: any) => {
    const parentOpts = command.parent?.parent?.opts() || {};
    const cmd = new ListCrunchesCommand({
      url: parentOpts.url || parentOpts.network,
      wallet: parentOpts.wallet,
      output: parentOpts.output,
      quiet: parentOpts.quiet,
    });
    await cmd.execute(wallet, options);
  });

// Create command
crunchCommand
  .command("create")
  .description("Create a new crunch competition")
  .argument("<name>", "Name of the crunch")
  .argument("<payoutAmount>", "Payout amount in USDC")
  .argument("[maxModelsPerCruncher]", "Maximum models per cruncher", "2")
  .action(async (name: string, payoutAmount: string, maxModelsPerCruncher: string) => {
    console.log(colors.success(`✅ Created crunch: ${name} with payout ${payoutAmount} USDC`));
    console.log(chalk.dim("(Full implementation requires SDK integration)"));
  });

// Start command
crunchCommand
  .command("start")
  .description("Start a crunch competition")
  .argument("<crunchName>", "Name of the crunch")
  .action(async (crunchName: string) => {
    console.log(colors.success(`✅ Started crunch: ${crunchName}`));
    console.log(chalk.dim("(Full implementation requires SDK integration)"));
  });

// Get command
crunchCommand
  .command("get")
  .description("Get crunch competition details")
  .argument("<name>", "Name of the crunch")
  .action(async (name: string) => {
    console.log(chalk.bold(`Crunch: ${name}`));
    console.log(chalk.dim("(Full implementation requires SDK integration)"));
  });

// Get cruncher command
crunchCommand
  .command("get-cruncher")
  .description("Get cruncher details for a crunch")
  .argument("<crunchName>", "Name of the crunch")
  .argument("<cruncherWallet>", "Cruncher wallet address")
  .action(async (crunchName: string, cruncherWallet: string) => {
    console.log(chalk.bold(`Cruncher in ${crunchName}:`));
    console.log(chalk.dim("(Full implementation requires SDK integration)"));
  });

// Deposit reward command
crunchCommand
  .command("deposit-reward")
  .description("Deposit reward USDC to a crunch")
  .argument("<crunchName>", "Name of the crunch")
  .argument("<amount>", "Amount in USDC")
  .action(async (crunchName: string, amount: string) => {
    console.log(colors.success(`✅ Deposited ${amount} USDC to ${crunchName}`));
    console.log(chalk.dim("(Full implementation requires SDK integration)"));
  });

// End command
crunchCommand
  .command("end")
  .description("End a crunch competition")
  .argument("<crunchName>", "Name of the crunch")
  .action(async (crunchName: string) => {
    console.log(colors.success(`✅ Ended crunch: ${crunchName}`));
    console.log(chalk.dim("(Full implementation requires SDK integration)"));
  });

// Margin command
crunchCommand
  .command("margin")
  .description("Payout margin for a crunch")
  .argument("<crunchName>", "Name of the crunch")
  .action(async (crunchName: string) => {
    console.log(colors.success(`✅ Margin payout for: ${crunchName}`));
    console.log(chalk.dim("(Full implementation requires SDK integration)"));
  });

// Drain command
crunchCommand
  .command("drain")
  .description("Drain USDC from a crunch")
  .argument("<crunchName>", "Name of the crunch")
  .action(async (crunchName: string) => {
    console.log(colors.success(`✅ Drained: ${crunchName}`));
    console.log(chalk.dim("(Full implementation requires SDK integration)"));
  });

// Checkpoint create command
crunchCommand
  .command("checkpoint-create")
  .description("Create a checkpoint for payout")
  .argument("<crunchName>", "Name of the crunch")
  .argument("<prizeFileName>", "Path to prize JSON file")
  .option("--dryrun", "Perform a dry run")
  .action(async (crunchName: string, prizeFileName: string, options?: any) => {
    console.log(colors.success(`✅ Checkpoint created for: ${crunchName}`));
    console.log(chalk.dim("(Full implementation requires SDK integration)"));
  });

// Checkpoint get current command
crunchCommand
  .command("checkpoint-get-current")
  .description("Get current checkpoint")
  .argument("<crunchName>", "Name of the crunch")
  .action(async (crunchName: string) => {
    console.log(chalk.bold(`Current checkpoint for ${crunchName}:`));
    console.log(chalk.dim("(Full implementation requires SDK integration)"));
  });

// Checkpoint get command
crunchCommand
  .command("checkpoint-get")
  .description("Get checkpoint by index")
  .argument("<crunchName>", "Name of the crunch")
  .argument("<checkpointIndex>", "Checkpoint index")
  .action(async (crunchName: string, checkpointIndex: string) => {
    console.log(chalk.bold(`Checkpoint ${checkpointIndex} for ${crunchName}:`));
    console.log(chalk.dim("(Full implementation requires SDK integration)"));
  });

// Set fund config command
crunchCommand
  .command("set-fund-config")
  .description("Set crunch fund configuration")
  .argument("<crunchName>", "Name of the crunch")
  .argument("<cruncherPct>", "Cruncher percentage")
  .argument("<dataproviderPct>", "Data provider percentage")
  .argument("<computeProviderPct>", "Compute provider percentage")
  .action(
    async (
      crunchName: string,
      cruncherPct: string,
      dataproviderPct: string,
      computeProviderPct: string
    ) => {
      console.log(colors.success(`✅ Fund config set for ${crunchName}`));
      console.log(chalk.dim("(Full implementation requires SDK integration)"));
    }
  );
