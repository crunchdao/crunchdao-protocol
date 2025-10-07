#!/usr/bin/env node
import { Command } from "commander";
import { InitConfigCommand } from "./commands/init-config";
import packageJson from "../package.json";
import { addConfigCommands } from "@crunchdao/shared-cli/commands";

const program = new Command();

program
  .name("crunch-staking")
  .description("Crunch Protocol Staking CLI")
  .version(packageJson.version)
  .option(
    "-u, --url <URL_OR_MONIKER>",
    "URL for Solana's JSON RPC or moniker (or their first letter): [mainnet-beta, testnet, devnet, localhost]"
  )
  .option("-w, --wallet <wallet>", "Path to wallet keypair")
  .option("-l, --loglevel <loglevel>", "Log level for program output")
  .option("-o, --output <format>", "Output format (json)");

program
  .command("init-config")
  .description("Initialize staking configuration")
  .action(async () => {
    const opts = program.opts();
    const cmd = new InitConfigCommand(opts);
    await cmd.execute();
  });

// Add shared config commands
addConfigCommands(program);

program.parse(process.argv);

if (!process.argv.slice(2).length) {
  program.outputHelp();
}
