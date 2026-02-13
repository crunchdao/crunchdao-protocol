#!/usr/bin/env node

import { Command } from "commander";
import chalk from "chalk";
import { addConfigCommands } from "@crunchdao/shared-cli";
import { initWorkspaceCommand } from "./commands/init";
import { coordinatorCommand } from "./commands/coordinator";
import { crunchCommand } from "./commands/crunch";
import { cruncherCommand } from "./commands/cruncher";
import { stakingCommand } from "./commands/staking";
import { GlobalConfig } from "./shared/config";
import { applyStyledHelp, helpStyles } from "./shared/help-formatter";
import { isPythonCommand, executePythonCommand } from "./python-bridge";
import { version } from "../package.json";

// ASCII Art Banner
const banner = `
${chalk.dim("   ██████╗██████╗ ██╗   ██╗███╗   ██╗ ██████╗██╗  ██╗")}
${chalk.dim("  ██╔════╝██╔══██╗██║   ██║████╗  ██║██╔════╝██║  ██║")}
${chalk.white("  ██║     ██████╔╝██║   ██║██╔██╗ ██║██║     ███████║")}
${chalk.white("  ██║     ██╔══██╗██║   ██║██║╚██╗██║██║     ██╔══██║")}
${chalk.dim("  ╚██████╗██║  ██║╚██████╔╝██║ ╚████║╚██████╗██║  ██║")}
${chalk.dim("   ╚═════╝╚═╝  ╚═╝ ╚═════╝ ╚═╝  ╚═══╝ ╚═════╝╚═╝  ╚═╝")}

  Crunch Protocol CLI ${chalk.dim("•")} ${chalk.dim(`v${version}`)}
`;

const program = applyStyledHelp(new Command());

// Global configuration setup
const globalConfig = new GlobalConfig();

// Configure main program
program
  .name("crunch-cli")
  .description("Crunch Protocol CLI")
  .version(version)
  .option("-n, --network <network>", "Solana network to use", "devnet")
  .option("-w, --wallet <path>", "Path to wallet keypair")
  .option("-u, --url <url>", "Custom RPC URL")
  .option("-m, --multisig <address>", "Squads multisig address")
  .option("-o, --output <format>", "Output format (json|table|yaml)", "table")
  .option("-v, --verbose", "Show verbose output")
  .option("-q, --quiet", "Suppress non-essential output")
  .option("-c, --config <path>", "Path to config file")
  .option("--dry-run", "Preview without executing")
  .option("--timeout <seconds>", "Command timeout in seconds", "60")
  .helpOption("-h, --help", "Display help for command")
  .configureHelp({
    sortSubcommands: true,
    subcommandTerm: (cmd) => cmd.name() + " " + cmd.usage(),
  })
  .addHelpText("before", banner)
  .addHelpText(
    "after",
    `
${helpStyles.heading("Documentation:")}
  ${helpStyles.url("https://protocol.crunchdao.com/cli")}
`
  );

// Hook to apply global options to all commands
program.hook("preAction", (thisCommand) => {
  const opts = thisCommand.opts();
  globalConfig.applyOptions(opts);
});

// Add command groups
program.addCommand(initWorkspaceCommand);
program.addCommand(coordinatorCommand);
program.addCommand(crunchCommand);
program.addCommand(cruncherCommand);
program.addCommand(stakingCommand);

// Add placeholder for Python commands (shows in help)
const modelCommand = applyStyledHelp(
  new Command("model")
    .description("Model & simulation tools (requires: pip install crunch-cli)")
    .allowUnknownOption()
    .action(() => {
      // This won't be called - Python bridge handles it
      // But provide fallback just in case
      console.log(chalk.yellow("This command requires the Python CLI."));
      console.log("Install with: " + chalk.cyan("pip install crunch-cli"));
    })
);
program.addCommand(modelCommand);

// Add shared config commands (includes profiles support)
addConfigCommands(program as any);

// Apply styled help to the config command from shared-cli
const configCmd = program.commands.find((cmd) => cmd.name() === "config");
if (configCmd) {
  applyStyledHelp(configCmd);

  // Add action to show help when called without subcommand
  configCmd.action(() => {
    configCmd.outputHelp();
  });

  // Also apply to subcommands
  configCmd.commands.forEach((subCmd) => applyStyledHelp(subCmd));
}

// Handle errors gracefully
process.on("uncaughtException", (error) => {
  console.error(chalk.red("Error:"), error.message);
  if (globalConfig.verbose) {
    console.error(error.stack);
  }
  process.exit(1);
});

process.on("unhandledRejection", (reason, promise) => {
  console.error(chalk.red("Unhandled Rejection at:"), promise, chalk.red("reason:"), reason);
  process.exit(1);
});

// Show help if no command provided (exit cleanly with code 0)
if (!process.argv.slice(2).length) {
  program.outputHelp();
  process.exit(0);
}

// Check if this is a Python command and delegate
const args = process.argv.slice(2);
const firstArg = args[0];

if (firstArg && isPythonCommand(firstArg)) {
  // Remove index action
  args.shift();

  // Delegate to Python CLI
  executePythonCommand(args)
    .then((code) => process.exit(code))
    .catch((err) => {
      console.error(chalk.red("Error:"), err.message);
      process.exit(1);
    });
} else {
  // Parse command line arguments with Commander
  program.parse(process.argv);
}
