#!/usr/bin/env node
import { Command } from "commander";
import { ConfigManager } from "./lib/config";
import { RegisterCommand } from "./commands/register";
import { GetCommand } from "./commands/get";
import { GetConfigCommand } from "./commands/get-config";

const program = new Command();
const config = new ConfigManager();

program
  .name("crunch-coordinator")
  .description("CrunchDAO Coordinator CLI")
  .version("1.0.0")
  .option("-n, --network <network>", "Solana network to use")
  .option("-w, --wallet <wallet>", "Path to wallet keypair")
  .option("-l, --loglevel <loglevel>", "Log level for program output");

program
  .command("register")
  .description("Register coordinator")
  .argument("<name>", "Coordinator name")
  .action(async (name) => {
    const opts = program.opts();
    const cmd = new RegisterCommand(opts);
    await cmd.execute(name);
  });

program
  .command("get")
  .description("Get coordinator details")
  .argument("<owner>", "Owner address")
  .action(async (owner) => {
    const opts = program.opts();
    const cmd = new GetCommand(opts);
    await cmd.execute(owner);
  });

program
  .command("get-config")
  .description("Get coordinator config")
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