#!/usr/bin/env node
import { Command } from "commander";
import { ConfigManager } from "./lib/config";
import { CreateConfigCommand } from "./commands/create-config";
import { ApproveCommand } from "./commands/approve";
import { SetupMarginAtasCommand } from "./commands/setup-margin-atas";
import { UpdateClaimExpiryCommand } from "./commands/update-claim-expiry";

const program = new Command();
const config = new ConfigManager();

program
  .name("crunch-admin")
  .description("CrunchDAO Admin CLI")
  .version("1.0.0")
  .option("-n, --network <network>", "Solana network to use")
  .option("-w, --wallet <wallet>", "Path to wallet keypair")
  .option("-l, --loglevel <loglevel>", "Log level for program output");

program
  .command("create-config")
  .description("Create coordinator config")
  .argument("<config>", "Configuration JSON string")
  .action(async (configData) => {
    const opts = program.opts();
    const cmd = new CreateConfigCommand(opts);
    await cmd.execute(configData);
  });

program
  .command("approve")
  .description("Approve coordinator")
  .argument("<coordinator>", "Coordinator address")
  .action(async (coordinatorAddress) => {
    const opts = program.opts();
    const cmd = new ApproveCommand(opts);
    await cmd.execute(coordinatorAddress);
  });

program
  .command("setup-margin-atas")
  .description("Setup margin ATAs")
  .action(async () => {
    const opts = program.opts();
    const cmd = new SetupMarginAtasCommand(opts);
    await cmd.execute();
  });

program
  .command("update-claim-expiry")
  .description("Update claim expiry seconds")
  .argument("<expiry>", "Expiry time in seconds")
  .action(async (expiry) => {
    const opts = program.opts();
    const cmd = new UpdateClaimExpiryCommand(opts);
    await cmd.execute(expiry);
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