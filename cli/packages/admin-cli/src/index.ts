#!/usr/bin/env node
import { Command } from "commander";
import { PublicKey } from "@solana/web3.js";
import { ConfigManager } from "../../../shared/config";
import { CreateConfigCommand } from "./commands/create-config";
import { ApproveCommand } from "./commands/approve";
import { SetupMarginAtasCommand } from "./commands/setup-margin-atas";
import { UpdateClaimExpiryCommand } from "./commands/update-claim-expiry";
import packageJson from "../package.json";
import { ShowConfigCommand } from "./commands/show-config";
import { ProposeCoordinatorAuthorityCommand } from "./commands/propose-coordinator-authority";
import { AcceptCoordinatorAuthorityCommand } from "./commands/accept-coordinator-authority";

const program = new Command();
const config = new ConfigManager();

program
  .name("crunch-admin")
  .description("Crunch Protocol Admin CLI")
  .version(packageJson.version)
  .option("-n, --network <network>", "Solana network to use")
  .option("-w, --wallet <wallet>", "Path to wallet keypair")
  .option("-l, --loglevel <loglevel>", "Log level for program output")
  .option("-m, --multisig <address>", "Squads multisig address for admin operations");

program
  .command("show-coordinator-config")
  .description("Show Coordinator Contract Config")
  .action(async () => {
    const opts = program.opts();
    const cmd = new ShowConfigCommand(opts);
    await cmd.execute();
  });
  
program
  .command("propose-coordinator-authority")
  .description("Propose Coordinator Authority")
  .argument("<key>", "Base58 encoded public key")
  .action(async (configData) => {
    const opts = program.opts();
    const cmd = new ProposeCoordinatorAuthorityCommand(opts);
    await cmd.execute(new PublicKey(configData));
  });
  
program
  .command("accept-coordinator-authority")
  .description("Accept Coordinator Authority")
  .action(async (configData) => {
    const opts = program.opts();
    const cmd = new AcceptCoordinatorAuthorityCommand(opts);
    await cmd.execute();
  });

program
  .command("setup-coordinator-config")
  .description("Setup Coordinator Contract Config")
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

const configCmd = program
  .command("config")
  .description("Manage CLI Configuration");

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