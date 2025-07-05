#!/usr/bin/env node
import { Command } from "commander";
import { ConfigManager } from "./lib/config";
import { CreateCommand } from "./commands/create";
import { StartCommand } from "./commands/start";
import { AddressCommand } from "./commands/address";
import { CheckpointCommand } from "./commands/checkpoint";

const program = new Command();
const config = new ConfigManager();

program
  .name("crunch-crunch")
  .description("CrunchDAO Crunch Management CLI")
  .version("1.0.0")
  .option("-n, --network <network>", "Solana network to use")
  .option("-w, --wallet <wallet>", "Path to wallet keypair")
  .option("-l, --loglevel <loglevel>", "Log level for program output")
  .option("-d, --dryrun", "Do not execute the transaction")
  .option("-s, --solscan", "Show solscan links");

program
  .command("create")
  .description("Create a new crunch")
  .argument("<name>", "Crunch name")
  .argument("<payout-amount>", "Payout amount")
  .argument("<max-models>", "Max models per cruncher")
  .action(async (name, payoutAmount, maxModels) => {
    const opts = program.opts();
    const cmd = new CreateCommand(opts);
    await cmd.execute(name, payoutAmount, maxModels);
  });

program
  .command("start")
  .description("Start a crunch")
  .argument("<crunch-name>", "Crunch name")
  .action(async (crunchName) => {
    const opts = program.opts();
    const cmd = new StartCommand(opts);
    await cmd.execute(crunchName);
  });

program
  .command("address")
  .description("Get crunch address")
  .argument("<name>", "Crunch name")
  .action(async (name) => {
    const opts = program.opts();
    const cmd = new AddressCommand(opts);
    await cmd.execute(name);
  });

const checkpointCmd = program
  .command("checkpoint")
  .description("Checkpoint operations");

checkpointCmd
  .command("initialize")
  .description("Initialize checkpoint")
  .argument("<crunch-name>", "Crunch name")
  .argument("<prize-file>", "Prize file path")
  .action(async (crunchName, prizeFile) => {
    const opts = program.opts();
    const cmd = new CheckpointCommand(opts);
    await cmd.initialize(crunchName, prizeFile, opts.dryrun);
  });

checkpointCmd
  .command("current")
  .description("Get current checkpoint")
  .argument("<crunch-name>", "Crunch name")
  .action(async (crunchName) => {
    const opts = program.opts();
    const cmd = new CheckpointCommand(opts);
    await cmd.getCurrent(crunchName);
  });

checkpointCmd
  .command("address")
  .description("Get checkpoint address")
  .argument("<crunch-name>", "Crunch name")
  .argument("<checkpoint-index>", "Checkpoint index")
  .action(async (crunchName, checkpointIndex) => {
    const opts = program.opts();
    const cmd = new CheckpointCommand(opts);
    await cmd.getAddress(crunchName, checkpointIndex);
  });

program
  .command("config")
  .description("Manage configuration")
  .option("--set <key> <value>", "Set configuration value")
  .option("--show", "Show current configuration")
  .option("--use-profile <profile>", "Use configuration profile")
  .action(async (options) => {
    if (options.set) {
      const [key, value] = options.set;
      config.set(key, value);
      console.log(`Set ${key} = ${value}`);
    } else if (options.show) {
      console.log(JSON.stringify(config.load(), null, 2));
    } else if (options.useProfile) {
      config.useProfile(options.useProfile);
      console.log(`Using profile: ${options.useProfile}`);
    }
  });

program.parse(process.argv);

if (!process.argv.slice(2).length) {
  program.outputHelp();
}