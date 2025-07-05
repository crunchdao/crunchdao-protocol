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