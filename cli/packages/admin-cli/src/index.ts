#!/usr/bin/env node
import { Command } from "commander";
import { PublicKey } from "@solana/web3.js";
import { ConfigManager } from "../../../shared/config";
import { CreateConfigCommand } from "./commands/coordinator/create-config";
import { ApproveCommand } from "./commands/approve";
import { SetupMarginAtasCommand } from "./commands/setup-margin-atas";
import { UpdateClaimExpiryCommand } from "./commands/update-claim-expiry";
import packageJson from "../package.json";
import { ShowConfigCommand } from "./commands/show-config";
import { ProposeCoordinatorAuthorityCommand } from "./commands/coordinator/propose-coordinator-authority";
import { AcceptCoordinatorAuthorityCommand } from "./commands/accept-coordinator-authority";
import { UpdateBurnMarginPercentageCommand } from "./commands/update-burn-margin-percentage";
import { UpdateFoundationMarginPercentageCommand } from "./commands/update-foundation-margin-percentage";
import { UpdateFoundationWalletCommand } from "./commands/update-foundation-wallet";
import { UpdateBurnWalletCommand } from "./commands/update-burn-wallet";
import { ListCoordinatorsCommand } from "./commands/coordinator/list-coordinators";

// Coordinator commands
import { CoordinatorUpgradeCommand } from "./commands/coordinator/upgrade";

// Staking commands
import { StakingPoolSetupCommand } from "./commands/staking/setup-config";
import { CreatePoolCommand } from "./commands/staking/create-pool";
import { SlashStakingPoolCommand } from "./commands/staking/slash-pool";
import { StakingUpgradeCommand } from "./commands/staking/upgrade";

// Token commands
import { SetupTokenCommand } from "./commands/token/setup";
import { SetTokenMetadataCommand } from "./commands/token/set-metadata";
import { TransferTokenAuthorityCommand } from "./commands/token/transfer-authority";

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
  .action(async () => {
    const opts = program.opts();
    const cmd = new AcceptCoordinatorAuthorityCommand(opts);
    await cmd.execute();
  });

// Crunch management commands
const coordinatorCommand = program.command("coordinator").description("Coordinator Management");

coordinatorCommand
  .command("setup-config")
  .description("Setup Coordinator Contract Config")
  .argument("<config>", "Configuration JSON string")
  .action(async (configData) => {
    const opts = program.opts();
    const cmd = new CreateConfigCommand(opts);
    await cmd.execute(configData);
  });

coordinatorCommand
  .command("approve")
  .description("Approve coordinator")
  .argument("<coordinator-authority-pubkey>", "Coordinator Authority Pubkey (Base58)")
  .action(async (coordinatorAddress) => {
    const opts = program.opts();
    const cmd = new ApproveCommand(opts);
    await cmd.execute(coordinatorAddress);
  });

coordinatorCommand
  .command("list")
  .description("List all coordinators with their details")
  .action(async () => {
    const opts = program.opts();
    const cmd = new ListCoordinatorsCommand(opts);
    await cmd.execute();
  });

coordinatorCommand
  .command("upgrade")
  .description("Upgrade Coordinator Program")
  .argument("<buffer>", "Buffer address containing the new program")
  .argument("<spill-address>", "Address to receive rent refund")
  .option("--idl-buffer <address>", "Optional IDL buffer address for IDL upgrade")
  .action(async (buffer, spillAddress, options) => {
    const opts = program.opts();
    const cmd = new CoordinatorUpgradeCommand(opts);
    await cmd.execute({ buffer, spillAddress, idlBuffer: options.idlBuffer });
  });

// Staking pool management commands
const stakingPoolCommands = program.command("staking").description("Staking Management");

stakingPoolCommands
  .command("setup-config")
  .description("Setup Staking Contract Config")
  .argument("<config>", "Configuration JSON string")
  .action(async (configData) => {
    const opts = program.opts();
    const cmd = new StakingPoolSetupCommand(opts);
    await cmd.execute(configData);
  });

stakingPoolCommands
  .command("create")
  .description("Setup Staking Pool for Coordinator")
  .argument("<coordinator-account>", "Coordinator Account Address (Base58)")
  .action(async (configData) => {
    const opts = program.opts();
    const cmd = new CreatePoolCommand(opts);
    await cmd.execute(configData);
  });

stakingPoolCommands
  .command("slash")
  .description("Slash Staking Pool")
  .argument("<coordinator-account>", "Coordinator Account Address (Base58)")
  .action(async (configData) => {
    const opts = program.opts();
    const cmd = new SlashStakingPoolCommand(opts);
    await cmd.execute(configData);
  });

stakingPoolCommands
  .command("upgrade")
  .description("Upgrade Staking Program")
  .argument("<buffer>", "Buffer address containing the new program")
  .argument("<spill-address>", "Address to receive rent refund")
  .option("--idl-buffer <address>", "Optional IDL buffer address for IDL upgrade")
  .action(async (buffer, spillAddress, options) => {
    const opts = program.opts();
    const cmd = new StakingUpgradeCommand(opts);
    await cmd.execute({ buffer, spillAddress, idlBuffer: options.idlBuffer });
  });

// CRNCH token management commands
const tokenCommand = program.command("token").description("Token Management");

tokenCommand
  .command("setup")
  .description("Setup Token")
  .action(async () => {
    const opts = program.opts();
    const cmd = new SetupTokenCommand(opts);
    await cmd.execute();
  });

tokenCommand
  .command("set-metadata")
  .description("Setup Token Metadata")
  .argument("<metadata>", "Token Metadata JSON string")
  .action(async (configData) => {
    const opts = program.opts();
    const cmd = new SetTokenMetadataCommand(opts);
    await cmd.execute(configData);
  });

tokenCommand
  .command("transfer-authority-to-multisig")
  .description("Setup Token")
  .action(async () => {
    const opts = program.opts();
    const cmd = new TransferTokenAuthorityCommand(opts);
    await cmd.execute();
  });


// Main parameters commands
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