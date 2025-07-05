#!/usr/bin/env node
import { Command } from "commander";
import { ConfigManager } from "./lib/config";
import { CreateConfigCommand } from "./commands/create-config";
import { CreatePoolCommand } from "./commands/create-pool";
import { GetConfigCommand } from "./commands/get-config";

const program = new Command();
const config = new ConfigManager();

program
  .name("crunch-staking")
  .description("CrunchDAO Staking CLI")
  .version("1.0.0")
  .option("-n, --network <network>", "Solana network to use")
  .option("-w, --wallet <wallet>", "Path to wallet keypair")
  .option("-l, --loglevel <loglevel>", "Log level for program output");

program
  .command("create-config")
  .description("Create staking config")
  .argument("<config>", "Configuration JSON string")
  .action(async (configData) => {
    const opts = program.opts();
    const cmd = new CreateConfigCommand(opts);
    await cmd.execute(configData);
  });

program
  .command("create-pool")
  .description("Create staking pool")
  .argument("<staking_account>", "Staking account address")
  .action(async (stakingAccount) => {
    const opts = program.opts();
    const cmd = new CreatePoolCommand(opts);
    await cmd.execute(stakingAccount);
  });

program
  .command("get-config")
  .description("Get staking config")
  .action(async () => {
    const opts = program.opts();
    const cmd = new GetConfigCommand(opts);
    await cmd.execute();
  });

const configCmd = program
  .command("config")
  .description("Manage configuration");

configCmd
  .command("set")
  .description("Set configuration value")
  .argument("<key>", "Configuration key")
  .argument("<value>", "Configuration value")
  .action(async (key, value) => {
    config.set(key, value);
    console.log(`Set ${key} = ${value}`);
  });

configCmd
  .command("show")
  .description("Show current configuration")
  .action(async () => {
    console.log(JSON.stringify(config.load(), null, 2));
  });

configCmd
  .command("use-profile")
  .description("Use configuration profile")
  .argument("<profile>", "Profile name")
  .action(async (profile) => {
    config.useProfile(profile);
    console.log(`Using profile: ${profile}`);
  });

program.parse(process.argv);

if (!process.argv.slice(2).length) {
  program.outputHelp();
}