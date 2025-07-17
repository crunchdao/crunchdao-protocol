#!/usr/bin/env node
import { Command } from "commander";
import { addConfigCommands } from "../../../shared/index";
import { RegisterCommand } from "./commands/register";
import { GetCommand } from "./commands/get";
import { GetConfigCommand } from "./commands/get-config";
import { CreateCommand } from "./commands/create";
import { StartCommand } from "./commands/start";
import { AddressCommand } from "./commands/address";
import { CrunchGetCommand } from "./commands/crunch-get";
import { RewardCommand } from "./commands/reward";
import { EndCommand } from "./commands/end";
import { MarginCommand } from "./commands/margin";
import { DrainCommand } from "./commands/drain";
import { CheckpointCommand } from "./commands/checkpoint";
import packageJson from "../package.json";

// Helper function to handle async command execution with proper exit codes
function handleAsyncCommand<T extends any[]>(commandFn: (...args: T) => Promise<void>) {
  return async (...args: T) => {
    try {
      await commandFn(...args);
    } catch (error) {
      console.error("Error:", error);
      process.exit(1);
    }
  };
}

const program = new Command();

program
  .name("crunch-coordinator")
  .description("CrunchDAO Coordinator CLI")
  .version(packageJson.version)
  .option("-n, --network <network>", "Solana network to use")
  .option("-w, --wallet <wallet>", "Path to wallet keypair")
  .option("-l, --loglevel <loglevel>", "Log level for program output")
  .option("-c, --cruncher-fee-payer <path>", "Path to cruncher fee payer keypair");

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
  .argument("<owner>", "Owner address")
  .action(
    handleAsyncCommand(async (owner) => {
      const opts = program.opts();
      const cmd = new GetCommand(opts);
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

// Crunch commands
program
  .command("create")
  .description("Create a new crunch")
  .argument("<name>", "Name of the crunch")
  .argument("<payoutAmount>", "Payout amount in USDC")
  .argument("<maxModelsPerCruncher>", "Maximum models per cruncher")
  .action(
    handleAsyncCommand(async (name, payoutAmount, maxModelsPerCruncher) => {
      const opts = program.opts();
      const cmd = new CreateCommand(opts);
      await cmd.execute(name, payoutAmount, maxModelsPerCruncher);
    })
  );

program
  .command("start")
  .description("Start a crunch")
  .argument("<crunchName>", "Name of the crunch")
  .action(
    handleAsyncCommand(async (crunchName) => {
      const opts = program.opts();
      const cmd = new StartCommand(opts);
      await cmd.execute(crunchName);
    })
  );

program
  .command("address")
  .description("Get crunch address")
  .argument("<name>", "Name of the crunch")
  .action(
    handleAsyncCommand(async (name) => {
      const opts = program.opts();
      const cmd = new AddressCommand(opts);
      await cmd.execute(name);
    })
  );

program
  .command("crunch-get")
  .description("Get crunch account details")
  .argument("<name>", "Name of the crunch")
  .action(
    handleAsyncCommand(async (name) => {
      const opts = program.opts();
      const cmd = new CrunchGetCommand(opts);
      await cmd.execute(name);
    })
  );

program
  .command("deposit-reward")
  .description("Deposit USDC rewards")
  .argument("<crunchName>", "Name of the crunch")
  .argument("<amount>", "Amount to deposit")
  .action(
    handleAsyncCommand(async (crunchName, amount) => {
      const opts = program.opts();
      const cmd = new RewardCommand(opts);
      await cmd.deposit(crunchName, amount);
    })
  );

program
  .command("end")
  .description("End a crunch")
  .argument("<crunchName>", "Name of the crunch")
  .action(
    handleAsyncCommand(async (crunchName) => {
      const opts = program.opts();
      const cmd = new EndCommand(opts);
      await cmd.execute(crunchName);
    })
  );

const marginCommand = program.command("margin").description("Margin payout operations");

marginCommand
  .command("payout")
  .description("Pay out margin")
  .argument("<crunchName>", "Name of the crunch")
  .action(
    handleAsyncCommand(async (crunchName) => {
      const opts = program.opts();
      const cmd = new MarginCommand(opts);
      await cmd.payout(crunchName);
    })
  );

program
  .command("drain")
  .description("Drain remaining USDC from crunch")
  .argument("<crunchName>", "Name of the crunch")
  .option("--network <network>", "Network for solscan links")
  .option("--show-solscan", "Show solscan links")
  .action(
    handleAsyncCommand(async (crunchName, options) => {
      const opts = program.opts();
      const cmd = new DrainCommand(opts);
      await cmd.execute(crunchName, options.network, options.showSolscan);
    })
  );

// Checkpoint commands
const checkpointCommand = program.command("checkpoint").description("Checkpoint operations");

checkpointCommand
  .command("initialize")
  .description("Initialize payout checkpoint")
  .argument("<crunchName>", "Name of the crunch")
  .argument("<prizeFileName>", "Prize file name")
  .option("--dryrun", "Run in dry run mode")
  .action(
    handleAsyncCommand(async (crunchName, prizeFileName, options) => {
      const opts = program.opts();
      const cmd = new CheckpointCommand(opts);
      await cmd.initialize(crunchName, prizeFileName, options.dryrun);
    })
  );

checkpointCommand
  .command("get-current")
  .description("Get current checkpoint")
  .argument("<crunchName>", "Name of the crunch")
  .action(
    handleAsyncCommand(async (crunchName) => {
      const opts = program.opts();
      const cmd = new CheckpointCommand(opts);
      await cmd.getCurrent(crunchName);
    })
  );

checkpointCommand
  .command("get-address")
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
