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
import { UpdateBurnMarginPercentageCommand } from "./commands/update-burn-margin-percentage";
import { UpdateFoundationMarginPercentageCommand } from "./commands/update-foundation-margin-percentage";
import { UpdateFoundationWalletCommand } from "./commands/update-foundation-wallet";
import { UpdateBurnWalletCommand } from "./commands/update-burn-wallet";
import { ListCoordinatorsCommand } from "./commands/list-coordinators";

const program = new Command();
const config = new ConfigManager();

program
  .name("crunch-admin")
  .description("Crunch Protocol Admin CLI")
  .version(packageJson.version)
  .option("-u, --url <URL_OR_MONIKER>", "URL for Solana's JSON RPC or moniker (or their first letter): [mainnet-beta, testnet, devnet, localhost]")
  .option("-w, --wallet <wallet>", "Path to wallet keypair")
  .option("-l, --loglevel <loglevel>", "Log level for program output")
  .option("-o, --output <format>", "Output format (json)")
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
  .argument("<coordinator-authority-pubkey>", "Coordinator Authority Pubkey (Base58)")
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
  .command("update-burn-margin-percentage")
  .description("Update burn margin percentage")
  .argument("<percentage>", "Burn margin percentage (0-100)")
  .action(async (percentage) => {
    const opts = program.opts();
    const cmd = new UpdateBurnMarginPercentageCommand(opts);
    await cmd.execute(parseInt(percentage));
  });

program
  .command("update-foundation-margin-percentage")
  .description("Update foundation margin percentage")
  .argument("<percentage>", "Foundation margin percentage (0-100)")
  .action(async (percentage) => {
    const opts = program.opts();
    const cmd = new UpdateFoundationMarginPercentageCommand(opts);
    await cmd.execute(parseInt(percentage));
  });

program
  .command("update-foundation-wallet")
  .description("Update foundation wallet address")
  .argument("<wallet>", "Base58 encoded public key of the foundation wallet")
  .action(async (wallet) => {
    const opts = program.opts();
    const cmd = new UpdateFoundationWalletCommand(opts);
    await cmd.execute(new PublicKey(wallet));
  });

program
  .command("update-burn-wallet")
  .description("Update burn wallet address")
  .argument("<wallet>", "Base58 encoded public key of the burn wallet")
  .action(async (wallet) => {
    const opts = program.opts();
    const cmd = new UpdateBurnWalletCommand(opts);
    await cmd.execute(new PublicKey(wallet));
  });

program
  .command("list-coordinators")
  .description("List all coordinators with their details")
  .action(async () => {
    const opts = program.opts();
    const cmd = new ListCoordinatorsCommand(opts);
    await cmd.execute();
  });

const configCmd = program
  .command("config")
  .description("Manage CLI Configuration");

configCmd
  .command("set")
  .description("Set configuration value")
  .argument("<key>", "Configuration key (url, wallet, multisigAddress, loglevel)")
  .argument("<value>", "Configuration value")
  .action(async (key, value) => {
    try {
      config.set(key, value);
      console.log(`Set ${key} = ${value}`);
    } catch (error) {
      console.error(error instanceof Error ? error.message : 'Unknown error');
      process.exit(1);
    }
  });

configCmd
  .command("show")
  .description("Show current configuration")
  .action(() => {
    const currentConfig = config.load();
    console.log(JSON.stringify(currentConfig, null, 2));
  });

configCmd
  .command("use-profile")
  .description("Use configuration profile")
  .argument("<profile>", "Profile name")
  .action(async (profile) => {
    try {
      config.useProfile(profile);
      console.log(`Switched to profile: ${profile}`);
    } catch (error) {
      console.error(error instanceof Error ? error.message : 'Unknown error');
      process.exit(1);
    }
  });

configCmd
  .command("list-profiles")
  .description("List available configuration profiles")
  .action(() => {
    const profiles = config.listProfiles();
    if (profiles.length === 0) {
      console.log("No profiles configured");
    } else {
      console.log("Available profiles:");
      profiles.forEach(profile => console.log(`  - ${profile}`));
    }
  });

configCmd
  .command("save-profile")
  .description("Save current configuration as a profile")
  .argument("<profile>", "Profile name to save")
  .action((profile) => {
    try {
      config.saveCurrentAsProfile(profile);
      console.log(`Current configuration saved as profile: ${profile}`);
    } catch (error) {
      console.error(error instanceof Error ? error.message : 'Unknown error');
      process.exit(1);
    }
  });

configCmd
  .command("init")
  .description("Initialize configuration file with defaults")
  .action(() => {
    config.initializeIfNeeded();
    console.log("Configuration initialized at ~/.crunch/config.json");
  });

program.parse(process.argv);

if (!process.argv.slice(2).length) {
  program.outputHelp();
}