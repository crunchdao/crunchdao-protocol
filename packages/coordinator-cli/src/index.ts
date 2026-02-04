#!/usr/bin/env node
import { Command } from "commander";
import { addConfigCommands } from "@crunchdao/shared-cli";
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
import { CheckPrizeAtasCommand } from "./commands/check-prize-atas";
import { EmissionCheckpointCommand } from "./commands/emission-checkpoint";
import { MapCruncherAddressesCommand } from "./commands/map-cruncher-addresses";
import { ResetHotkeyCommand } from "./commands/reset-hotkey";
import {
  InitializeModelPoolCommand,
  AddModelCommand,
  UpdateModelPoolCommand,
  ModelAdvanceCommand,
  GetModelPoolCommand,
  GetModelShardCommand,
  ListPoolModelsCommand,
} from "./commands/model-staking";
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
  .command("reset-hotkey")
  .description("Reset/regenerate the SMP hotkey for this coordinator")
  .action(
    handleAsyncCommand(async () => {
      const opts = program.opts();
      const cmd = new ResetHotkeyCommand(opts);
      await cmd.execute();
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

// Model staking commands
const modelStakingCommand = program
  .command("model-staking")
  .description("Model staking management for crunches");

modelStakingCommand
  .command("init")
  .description("Initialize a model staking pool for a crunch")
  .argument("<crunchName>", "Name of the crunch")
  .argument("<stakingThreshold>", "Minimum stake threshold")
  .argument("<cFac>", "Correlation factor (FRAC_64 format)")
  .argument("<mmFac>", "MMC factor (FRAC_64 format)")
  .action(
    handleAsyncCommand(async (crunchName, stakingThreshold, cFac, mmFac) => {
      const opts = program.opts();
      const cmd = new InitializeModelPoolCommand(opts);
      await cmd.execute(crunchName, stakingThreshold, cFac, mmFac);
    })
  );

modelStakingCommand
  .command("add-model")
  .description("Add a model to the staking pool by model ID")
  .argument("<crunchName>", "Name of the crunch")
  .argument("<modelId>", "Model ID (e.g., '9650' or 'model_user_1')")
  .action(
    handleAsyncCommand(async (crunchName, modelId) => {
      const opts = program.opts();
      const cmd = new AddModelCommand(opts);
      await cmd.execute(crunchName, modelId);
    })
  );

modelStakingCommand
  .command("update-staking-threshold")
  .description("Update the staking threshold for a model pool")
  .argument("<crunchName>", "Name of the crunch")
  .argument("<stakingThreshold>", "New staking threshold")
  .action(
    handleAsyncCommand(async (crunchName, stakingThreshold) => {
      const opts = program.opts();
      const cmd = new UpdateModelPoolCommand(opts);
      await cmd.executeStakingThreshold(crunchName, stakingThreshold);
    })
  );

modelStakingCommand
  .command("update-c-fac")
  .description("Update the correlation factor for a model pool")
  .argument("<crunchName>", "Name of the crunch")
  .argument("<cFac>", "New correlation factor (FRAC_64 format)")
  .action(
    handleAsyncCommand(async (crunchName, cFac) => {
      const opts = program.opts();
      const cmd = new UpdateModelPoolCommand(opts);
      await cmd.executeCFac(crunchName, cFac);
    })
  );

modelStakingCommand
  .command("update-mm-fac")
  .description("Update the MMC factor for a model pool")
  .argument("<crunchName>", "Name of the crunch")
  .argument("<mmFac>", "New MMC factor (FRAC_64 format)")
  .action(
    handleAsyncCommand(async (crunchName, mmFac) => {
      const opts = program.opts();
      const cmd = new UpdateModelPoolCommand(opts);
      await cmd.executeMmFac(crunchName, mmFac);
    })
  );

modelStakingCommand
  .command("advance")
  .description("Advance the model pool epoch with performance data")
  .argument("<crunchName>", "Name of the crunch")
  .argument("<performanceFile>", "Path to JSON file with model performance data")
  .action(
    handleAsyncCommand(async (crunchName, performanceFile) => {
      const opts = program.opts();
      const cmd = new ModelAdvanceCommand(opts);
      await cmd.execute(crunchName, performanceFile);
    })
  );

modelStakingCommand
  .command("get-pool")
  .description("Get model staking pool details")
  .argument("<crunchName>", "Name of the crunch")
  .action(
    handleAsyncCommand(async (crunchName) => {
      const opts = program.opts();
      const cmd = new GetModelPoolCommand(opts);
      await cmd.execute(crunchName);
    })
  );

modelStakingCommand
  .command("get-shard")
  .description("Get model staking shard details")
  .argument("<crunchName>", "Name of the crunch")
  .argument("<shardIndex>", "Shard index")
  .action(
    handleAsyncCommand(async (crunchName, shardIndex) => {
      const opts = program.opts();
      const cmd = new GetModelShardCommand(opts);
      await cmd.execute(crunchName, shardIndex);
    })
  );

modelStakingCommand
  .command("list-models")
  .description("List all models in the staking pool with their IDs")
  .argument("<crunchName>", "Name of the crunch")
  .action(
    handleAsyncCommand(async (crunchName) => {
      const opts = program.opts();
      const cmd = new ListPoolModelsCommand(opts);
      await cmd.execute(crunchName);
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
