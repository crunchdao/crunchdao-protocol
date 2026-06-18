import {
  formatMicroUsdcToUsdc,
  getCrunchesForCoordinatorWallet,
  getRewardVaultAuthorityAddress,
  log,
} from "@crunchdao/sdk";
import {
  EnhancedBaseCommand,
  createTable,
  formatAddressWithLink,
  tableHeader,
} from "@crunchdao/shared-cli";
import { getAccount } from "@solana/spl-token";
import { PublicKey } from "@solana/web3.js";
import chalk from "chalk";
import { Command } from "commander";
import { CheckPrizeAtasCommand } from "../../../coordinator-cli/src/commands/check-prize-atas";
import { CheckpointCommand as CheckpointFullCommand } from "../../../coordinator-cli/src/commands/checkpoint";
import { EmissionCheckpointCommand } from "../../../coordinator-cli/src/commands/emission-checkpoint";
import { MapCruncherAddressesCommand } from "../../../coordinator-cli/src/commands/map-cruncher-addresses";
import { RescueFundsCommand } from "../../../coordinator-cli/src/commands/rescue-funds";
import { SweepTokenAccountsCommand } from "../../../coordinator-cli/src/commands/sweep-token-accounts";
import {
  CrunchCheckpointCreateHandler,
  CrunchCheckpointGetCurrentHandler,
  CrunchCheckpointGetHandler,
  CrunchCreateHandler,
  CrunchDepositRewardHandler,
  CrunchDrainHandler,
  CrunchEndHandler,
  CrunchGetHandler,
  CrunchMarginHandler,
  CrunchSetFundConfigHandler,
  CrunchStartHandler,
} from "../handlers/crunch-handlers";
import {
  addGlobalOptions,
  applyStyledHelp,
  helpStyles,
  propagateGlobalOptions,
} from "../shared/help-formatter";
import { GetCruncherCommand } from "./get-cruncher";

// Seed from the coordinator program for registration state
const CRUNCH_REGISTRATION_STATE_SEED = "crunch_registration_state_2";

/**
 * List Crunches Command - uses EnhancedBaseCommand for proper SDK integration
 */
class ListCrunchesCommand extends EnhancedBaseCommand {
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

    const crunchesTable = createTable({
      colWidths: [5, 20, 15, 15, 15, 10, 20, 20, 20],
    });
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
          const rewardVaultAuthority = getRewardVaultAuthorityAddress(crunch.publicKey);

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

// Helper function to get options from command context
function getOpts(cmd: Command) {
  const opts = cmd.optsWithGlobals();
  return {
    url: opts.url || opts.network,
    wallet: opts.wallet,
    multisig: opts.multisig,
    output: opts.output,
    quiet: opts.quiet,
  };
}

// List command - fully implemented
crunchCommand
  .command("list")
  .description("List crunches")
  .argument("[wallet]", "Coordinator wallet address")
  .option("--all", "List all crunches system-wide")
  .action(async function (this: Command, wallet: string | undefined, options: any) {
    const cmd = new ListCrunchesCommand(getOpts(this));
    await cmd.execute(wallet, options);
  });

// Create command
crunchCommand
  .command("create")
  .description("Create a new crunch competition")
  .argument("<name>", "Name of the crunch")
  .argument("<payoutAmount>", "Payout amount in USDC")
  .argument("[maxModelsPerCruncher]", "Maximum models per cruncher", "2")
  .action(async function (
    this: Command,
    name: string,
    payoutAmount: string,
    maxModelsPerCruncher: string
  ) {
    const cmd = new CrunchCreateHandler(getOpts(this));
    await cmd.execute(name, payoutAmount, maxModelsPerCruncher);
  });

// Start command
crunchCommand
  .command("start")
  .description("Start a crunch competition")
  .argument("<crunchName>", "Name of the crunch")
  .action(async function (this: Command, crunchName: string) {
    const cmd = new CrunchStartHandler(getOpts(this));
    await cmd.execute(crunchName);
  });

// Get command
crunchCommand
  .command("get")
  .description("Get crunch competition details")
  .argument("<name>", "Name of the crunch")
  .action(async function (this: Command, name: string) {
    const cmd = new CrunchGetHandler(getOpts(this));
    await cmd.execute(name);
  });

// Get cruncher command
crunchCommand
  .command("get-cruncher")
  .description("Get cruncher details for a crunch")
  .argument("<crunchName>", "Name of the crunch")
  .argument("<cruncherWallet>", "Cruncher wallet address")
  .action(async function (this: Command, crunchName: string, cruncherWallet: string) {
    const cmd = new GetCruncherCommand(getOpts(this));
    await cmd.execute(crunchName, cruncherWallet);
  });

// Deposit reward command
crunchCommand
  .command("deposit-reward")
  .description("Deposit reward USDC to a crunch")
  .argument("<crunchName>", "Name of the crunch")
  .argument("<amount>", "Amount in USDC")
  .action(async function (this: Command, crunchName: string, amount: string) {
    const cmd = new CrunchDepositRewardHandler(getOpts(this));
    await cmd.execute(crunchName, amount);
  });

// End command
crunchCommand
  .command("end")
  .description("End a crunch competition")
  .argument("<crunchName>", "Name of the crunch")
  .action(async function (this: Command, crunchName: string) {
    const cmd = new CrunchEndHandler(getOpts(this));
    await cmd.execute(crunchName);
  });

// Margin command
crunchCommand
  .command("margin")
  .description("Payout margin for a crunch")
  .argument("<crunchName>", "Name of the crunch")
  .action(async function (this: Command, crunchName: string) {
    const cmd = new CrunchMarginHandler(getOpts(this));
    await cmd.execute(crunchName);
  });

// Drain command
crunchCommand
  .command("drain")
  .description("Drain USDC from a crunch")
  .argument("<crunchName>", "Name of the crunch")
  .action(async function (this: Command, crunchName: string) {
    const cmd = new CrunchDrainHandler(getOpts(this));
    await cmd.execute(crunchName);
  });

// Checkpoint create command
crunchCommand
  .command("checkpoint-create")
  .description("Create a checkpoint for payout")
  .argument("<crunchName>", "Name of the crunch")
  .argument("<prizeFileName>", "Path to prize JSON file")
  .option("--dryrun", "Perform a dry run")
  .action(async function (
    this: Command,
    crunchName: string,
    prizeFileName: string,
    options: { dryrun?: boolean }
  ) {
    const cmd = new CrunchCheckpointCreateHandler(getOpts(this));
    await cmd.execute(crunchName, prizeFileName, options.dryrun);
  });

// Checkpoint get current command
crunchCommand
  .command("checkpoint-get-current")
  .description("Get current checkpoint")
  .argument("<crunchName>", "Name of the crunch")
  .action(async function (this: Command, crunchName: string) {
    const cmd = new CrunchCheckpointGetCurrentHandler(getOpts(this));
    await cmd.execute(crunchName);
  });

// Checkpoint get command
crunchCommand
  .command("checkpoint-get")
  .description("Get checkpoint by index")
  .argument("<crunchName>", "Name of the crunch")
  .argument("<checkpointIndex>", "Checkpoint index")
  .action(async function (this: Command, crunchName: string, checkpointIndex: string) {
    const cmd = new CrunchCheckpointGetHandler(getOpts(this));
    await cmd.execute(crunchName, checkpointIndex);
  });

// Set fund config command
crunchCommand
  .command("set-fund-config")
  .description("Set crunch fund configuration (percentages must sum to 100)")
  .argument("<crunchName>", "Name of the crunch")
  .argument("<cruncherPct>", "Cruncher percentage")
  .argument("<dataproviderPct>", "Data provider percentage")
  .argument("<computeProviderPct>", "Compute provider percentage")
  .action(async function (
    this: Command,
    crunchName: string,
    cruncherPct: string,
    dataproviderPct: string,
    computeProviderPct: string
  ) {
    const cmd = new CrunchSetFundConfigHandler(getOpts(this));
    await cmd.execute(crunchName, cruncherPct, dataproviderPct, computeProviderPct);
  });

// Sweep token accounts command
crunchCommand
  .command("sweep-token-accounts")
  .description("Sweep tokens from incorrect accounts to the reward vault")
  .argument("<crunchName>", "Name of the crunch")
  .action(async function (this: Command, crunchName: string) {
    const cmd = new SweepTokenAccountsCommand(getOpts(this));
    await cmd.execute(crunchName);
  });

// Checkpoint get address command
crunchCommand
  .command("checkpoint-get-address")
  .description("Get checkpoint address")
  .argument("<crunchName>", "Name of the crunch")
  .argument("<checkpointIndex>", "Checkpoint index")
  .action(async function (this: Command, crunchName: string, checkpointIndex: string) {
    const cmd = new CheckpointFullCommand(getOpts(this));
    await cmd.getAddress(crunchName, checkpointIndex);
  });

// Check prize ATAs command
crunchCommand
  .command("check-prize-atas")
  .description("Check if crunchers in prize file have USDC Associated Token Accounts")
  .argument("<crunchName>", "Name of the crunch")
  .argument("<prizeFileName>", "Path to prize JSON file")
  .option("-c, --create", "Create missing USDC Associated Token Accounts")
  .action(async function (
    this: Command,
    crunchName: string,
    prizeFileName: string,
    options: { create?: boolean }
  ) {
    const cmd = new CheckPrizeAtasCommand(getOpts(this));
    await cmd.execute(crunchName, prizeFileName, options.create || false);
  });

// Emission checkpoint add command
crunchCommand
  .command("emission-checkpoint-add")
  .description("Add an emission checkpoint to the coordinator pool")
  .argument("<emissionFile>", "Path to emission JSON file")
  .action(async function (this: Command, emissionFile: string) {
    const cmd = new EmissionCheckpointCommand(getOpts(this));
    await cmd.add(emissionFile);
  });

// Map cruncher addresses command
crunchCommand
  .command("map-cruncher-addresses")
  .description("Map cruncher wallets into the coordinator pool address index")
  .argument("<crunchAddress>", "Crunch address (Pubkey)")
  .argument("<wallets...>", "Cruncher wallet addresses in mapping order")
  .action(async function (this: Command, crunchAddress: string, wallets: string[]) {
    const cmd = new MapCruncherAddressesCommand(getOpts(this));
    await cmd.execute(crunchAddress, wallets);
  });

crunchCommand
  .command("rescue-funds")
  .description("Rescue funds from incorrect accounts to the reward vault")
  .argument("<crunchName>", "Name of the crunch")
  .option("-c, --close-stray-account", "Close stray USDC Associated Token Accounts")
  .action(async function (
    this: Command,
    crunchName: string,
    options: { closeStrayAccount?: boolean }
  ) {
    const cmd = new RescueFundsCommand(getOpts(this));
    await cmd.execute(crunchName, options.closeStrayAccount || false);
  });

propagateGlobalOptions(crunchCommand);
