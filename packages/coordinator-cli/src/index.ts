#!/usr/bin/env node
import { Command } from "commander";
import { addConfigCommands } from "@crunchdao/shared-cli";
import { initCrunch } from "./commands/init";
import { RegisterCommand } from "./commands/register";
import { GetCommand } from "./commands/get";
import { GetConfigCommand } from "./commands/get-config";
import { SetEmissionConfigCommand } from "./commands/set-emission-config";
import { SetCrunchFundConfigCommand } from "./commands/set-crunch-fund-config";
import { CreateCommand } from "./commands/create";
import { StartCommand } from "./commands/start";
import { GetCrunchCommand } from "./commands/get-crunch";
import { GetCruncherCommand } from "./commands/get-cruncher";
import { DepositRewardCommand } from "./commands/deposit-reward";
import { EndCommand } from "./commands/end";
import { MarginCommand } from "./commands/margin";
import { DrainCommand } from "./commands/drain";
import { SweepTokenAccountsCommand } from "./commands/sweep-token-accounts";
import { CheckpointCommand } from "./commands/checkpoint";
import { ListCrunchesCommand } from "./commands/list-crunches";
import { ListCoordinatorsCommand } from "./commands/list-coordinators";
import { CheckPrizeAtasCommand } from "./commands/check-prize-atas";
import { EmissionCheckpointCommand } from "./commands/emission-checkpoint";
import { MapCruncherAddressesCommand } from "./commands/map-cruncher-addresses";
import { ResetHotkeyCommand } from "./commands/reset-hotkey";
import { SetCertificateCommand } from "./commands/set-certificate";
import { GetCertificateCommand } from "./commands/get-certificate";
import packageJson from "../package.json";
import chalk from "chalk";

const program = new Command();

// Helper function to handle async command execution with proper exit codes
function handleAsyncCommand<T extends any[]>(commandFn: (...args: T) => Promise<void>) {
  return async (...args: T) => {
    try {
      await commandFn(...args);
    } catch (error) {
      const opts = program.opts();
      if (opts.output == "json") {
        const message = error instanceof Error ? error.message : String(error);
        console.log(JSON.stringify({ error: message }, null, 2));
      } else {
        const errorMessage = chalk.red(
          `⚠️  Unexpected error: ${error instanceof Error ? error.message : String(error)}`
        );
        console.log(errorMessage);
      }
      process.exit(1);
    }
  };
}

program
  .name("crunch-coordinator")
  .description("CrunchDAO Coordinator CLI")
  .version(packageJson.version)
  .option(
    "-u, --url <URL_OR_MONIKER>",
    "URL for Solana's JSON RPC or moniker (or their first letter): [mainnet-beta, testnet, devnet, localhost]"
  )
  .option("-m, --multisig <address>", "Squads multisig address for coordinator operations")
  .option("-w, --wallet <wallet>", "Path to wallet keypair")
  .option("-l, --loglevel <loglevel>", "Log level for program output")
  .option("-o, --output <format>", "Output format (json)")
  .option("-q, --quiet", "Quiet mode - minimal output")
  .option("-v, --verbose", "Verbose mode - detailed output");

program
  .command("init")
  .description("Initialize a new crunch coordinator workspace from template")
  .argument("<name>", "Challenge slug, e.g. btc-trader")
  .option("-f, --force", "Overwrite existing target workspace")
  .option("-o, --output <dir>", "Output directory (default: current directory)")
  .action((name, options) => {
    initCrunch(name, options);
  });

program
  .command("register")
  .description("Register coordinator")
  .argument("<name>", "Coordinator name")
  .action(
    handleAsyncCommand(async (name) => {
      const opts = program.opts();
      const cmd = new RegisterCommand(opts);
      await cmd.execute(name);
    })
  );

program
  .command("get")
  .description("Get coordinator details")
  .argument("[owner]", "Owner address (optional, defaults to current wallet)")
  .action(
    handleAsyncCommand(async (owner) => {
      const opts = program.opts();
      const cmd = new GetCommand(opts);
      await cmd.execute(owner);
    })
  );

program
  .command("list")
  .description("List all coordinators")
  .action(
    handleAsyncCommand(async () => {
      const opts = program.opts();
      const cmd = new ListCoordinatorsCommand(opts);
      await cmd.execute();
    })
  );

program
  .command("reset-hotkey")
  .description("Reset/regenerate the SMP hotkey for this coordinator")
  .action(
    handleAsyncCommand(async () => {
      const opts = program.opts();
      const cmd = new ResetHotkeyCommand(opts);
      await cmd.execute();
    })
  );

// Certificate subcommand group: crunch-coordinator cert get|set
const certCommand = program.command("cert").description("Manage coordinator certificate");

certCommand
  .command("set")
  .description(
    "Set the coordinator certificate public key hash (SHA-256 of DER-encoded public key)"
  )
  .argument("<certPubkeyDer>", "Base64-encoded DER public key of the certificate")
  .option("-s, --slot <slot>", "Certificate slot: 0 for primary, 1 for secondary (default: 0)", "0")
  .action(
    handleAsyncCommand(async (certPubkeyDer, options) => {
      const opts = program.opts();
      const cmd = new SetCertificateCommand(opts);
      await cmd.execute(certPubkeyDer, options.slot);
    })
  );

certCommand
  .command("get")
  .description("Get the coordinator certificate details")
  .argument("[owner]", "Owner address (optional, defaults to current wallet)")
  .action(
    handleAsyncCommand(async (owner) => {
      const opts = program.opts();
      const cmd = new GetCertificateCommand(opts);
      await cmd.execute(owner);
    })
  );

program
  .command("get-config")
  .description("Get coordinator config")
  .action(
    handleAsyncCommand(async () => {
      const opts = program.opts();
      const cmd = new GetConfigCommand(opts);
      await cmd.execute();
    })
  );

program
  .command("set-emission-config")
  .description("Set emission config percentages for coordinator")
  .argument("<coordinatorPct>", "Coordinator percentage (e.g., 50 for 50%)")
  .argument("<stakerPct>", "Staker percentage (e.g., 40 for 40%)")
  .argument("<crunchFundPct>", "Crunch Fund percentage (e.g., 10 for 10%)")
  .action(
    handleAsyncCommand(async (coordinatorPct, stakerPct, crunchFundPct) => {
      const opts = program.opts();
      const cmd = new SetEmissionConfigCommand(opts);
      await cmd.execute(coordinatorPct, stakerPct, crunchFundPct);
    })
  );

// Crunches management commands
const crunchesCommand = program.command("crunches").description("Crunches management");

crunchesCommand
  .command("list")
  .description("List crunches for a coordinator or all crunches system-wide")
  .argument("[wallet]", "Coordinator wallet address (optional, defaults to current wallet)")
  .option("--all", "List all crunches across all coordinators (system-wide)")
  .action(
    handleAsyncCommand(async (wallet, options) => {
      const opts = program.opts();
      const cmd = new ListCrunchesCommand(opts);
      await cmd.execute(wallet, options);
    })
  );

// Crunch management commands
const crunchCommand = program.command("crunch").description("Crunch competition management");

crunchCommand
  .command("create")
  .description("Create a new crunch competition")
  .argument("<name>", "Name of the crunch")
  .argument("<payoutAmount>", "Payout amount in USDC")
  .argument("[maxModelsPerCruncher]", "Maximum models per cruncher", "2")
  .action(
    handleAsyncCommand(async (name, payoutAmount, maxModelsPerCruncher) => {
      const opts = program.opts();
      const cmd = new CreateCommand(opts);
      await cmd.execute(name, payoutAmount, maxModelsPerCruncher);
    })
  );

crunchCommand
  .command("start")
  .description("Start a crunch competition")
  .argument("<crunchName>", "Name of the crunch to start")
  .action(
    handleAsyncCommand(async (crunchName) => {
      const opts = program.opts();
      const cmd = new StartCommand(opts);
      await cmd.execute(crunchName);
    })
  );

crunchCommand
  .command("get")
  .description("Get crunch competition details")
  .argument("<name>", "Name of the crunch")
  .action(
    handleAsyncCommand(async (name) => {
      const opts = program.opts();
      const cmd = new GetCrunchCommand(opts);
      await cmd.execute(name);
    })
  );

crunchCommand
  .command("get-cruncher")
  .description("Get cruncher details for a specific crunch")
  .argument("<crunchName>", "Name of the crunch")
  .argument("<cruncherWallet>", "Cruncher wallet address (Base58)")
  .action(
    handleAsyncCommand(async (crunchName, cruncherWallet) => {
      const opts = program.opts();
      const cmd = new GetCruncherCommand(opts);
      await cmd.execute(crunchName, cruncherWallet);
    })
  );

crunchCommand
  .command("deposit-reward")
  .description("Deposit reward USDC to a crunch")
  .argument("<crunchName>", "Name of the crunch")
  .argument("<amount>", "Amount in USDC to deposit")
  .action(
    handleAsyncCommand(async (crunchName, amount) => {
      const opts = program.opts();
      const cmd = new DepositRewardCommand(opts);
      await cmd.deposit(crunchName, amount);
    })
  );

crunchCommand
  .command("end")
  .description("End a crunch competition")
  .argument("<crunchName>", "Name of the crunch to end")
  .action(
    handleAsyncCommand(async (crunchName) => {
      const opts = program.opts();
      const cmd = new EndCommand(opts);
      await cmd.execute(crunchName);
    })
  );

crunchCommand
  .command("margin")
  .description("Payout margin for a crunch")
  .argument("<crunchName>", "Name of the crunch")
  .action(
    handleAsyncCommand(async (crunchName) => {
      const opts = program.opts();
      const cmd = new MarginCommand(opts);
      await cmd.payout(crunchName);
    })
  );

crunchCommand
  .command("drain")
  .description("Drain USDC from a crunch")
  .argument("<crunchName>", "Name of the crunch")
  .action(
    handleAsyncCommand(async (crunchName) => {
      const opts = program.opts();
      const cmd = new DrainCommand(opts);
      await cmd.execute(crunchName);
    })
  );

crunchCommand
  .command("sweep-token-accounts")
  .description("Sweep tokens from incorrect accounts to the reward vault")
  .argument("<crunchName>", "Name of the crunch")
  .action(
    handleAsyncCommand(async (crunchName) => {
      const opts = program.opts();
      const cmd = new SweepTokenAccountsCommand(opts);
      await cmd.execute(crunchName);
    })
  );

crunchCommand
  .command("checkpoint-create")
  .description("Create a checkpoint for payout")
  .argument("<crunchName>", "Name of the crunch")
  .argument("<prizeFileName>", "Path to prize JSON file")
  .option("--dryrun", "Perform a dry run without executing")
  .action(
    handleAsyncCommand(async (crunchName, prizeFileName, options) => {
      const opts = program.opts();
      const cmd = new CheckpointCommand(opts);
      await cmd.create(crunchName, prizeFileName, options.dryrun);
    })
  );

crunchCommand
  .command("checkpoint-get-current")
  .description("Get current checkpoint")
  .argument("<crunchName>", "Name of the crunch")
  .action(
    handleAsyncCommand(async (crunchName) => {
      const opts = program.opts();
      const cmd = new CheckpointCommand(opts);
      await cmd.getCurrent(crunchName);
    })
  );

crunchCommand
  .command("checkpoint-get")
  .description("Get checkpoint by index")
  .argument("<crunchName>", "Name of the crunch")
  .argument("<checkpointIndex>", "Checkpoint index")
  .action(
    handleAsyncCommand(async (crunchName, checkpointIndex) => {
      const opts = program.opts();
      const cmd = new CheckpointCommand(opts);
      await cmd.getByIndex(crunchName, checkpointIndex);
    })
  );

crunchCommand
  .command("checkpoint-get-address")
  .description("Get checkpoint address")
  .argument("<crunchName>", "Name of the crunch")
  .argument("<checkpointIndex>", "Checkpoint index")
  .action(
    handleAsyncCommand(async (crunchName, checkpointIndex) => {
      const opts = program.opts();
      const cmd = new CheckpointCommand(opts);
      await cmd.getAddress(crunchName, checkpointIndex);
    })
  );

crunchCommand
  .command("check-prize-atas")
  .description("Check if crunchers in prize file have USDC Associated Token Accounts")
  .argument("<crunchName>", "Name of the crunch")
  .argument("<prizeFileName>", "Path to prize JSON file")
  .option("-c, --create", "Create missing USDC Associated Token Accounts")
  .action(
    handleAsyncCommand(async (crunchName, prizeFileName, options) => {
      const opts = program.opts();
      const cmd = new CheckPrizeAtasCommand(opts);
      await cmd.execute(crunchName, prizeFileName, options.create || false);
    })
  );

crunchCommand
  .command("set-fund-config")
  .description(
    "Set crunch fund configuration percentages for cruncher, dataprovider, and compute provider rewards (must sum to 100%)"
  )
  .argument("<crunchName>", "Name of the crunch")
  .argument("<cruncherPct>", "Percentage for crunchers (0-100)")
  .argument("<dataproviderPct>", "Percentage for data providers (0-100)")
  .argument("<computeProviderPct>", "Percentage for compute providers (0-100)")
  .action(
    handleAsyncCommand(async (crunchName, cruncherPct, dataproviderPct, computeProviderPct) => {
      const opts = program.opts();
      const cmd = new SetCrunchFundConfigCommand(opts);
      await cmd.execute(crunchName, cruncherPct, dataproviderPct, computeProviderPct);
    })
  );

crunchCommand
  .command("emission-checkpoint-add")
  .description("Add an emission checkpoint to the coordinator pool")
  .argument("<emissionFile>", "Path to emission JSON file")
  .action(
    handleAsyncCommand(async (emissionFile) => {
      const opts = program.opts();
      const cmd = new EmissionCheckpointCommand(opts);
      await cmd.add(emissionFile);
    })
  );

crunchCommand
  .command("map-cruncher-addresses")
  .description(
    "Map cruncher wallets into the coordinator pool address index (order must match creation order)"
  )
  .argument("<crunchAddress>", "Crunch address (Pubkey)")
  .argument("<wallets...>", "Cruncher wallet addresses in mapping order")
  .action(
    handleAsyncCommand(async (crunchAddress, wallets) => {
      const opts = program.opts();
      const cmd = new MapCruncherAddressesCommand(opts);
      await cmd.execute(crunchAddress, wallets);
    })
  );

// Add shared config commands
addConfigCommands(program);

// Global error handlers
process.on("uncaughtException", (error) => {
  console.error("Uncaught exception:", error);
  process.exit(1);
});

process.on("unhandledRejection", (reason) => {
  console.error("Unhandled rejection:", reason);
  process.exit(1);
});

program.parse(process.argv);

if (!process.argv.slice(2).length) {
  program.outputHelp();
}
