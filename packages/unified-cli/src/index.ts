#!/usr/bin/env node

import { Command } from "commander";
import chalk from "chalk";
import { addConfigCommands } from "@crunchdao/shared-cli";
import { coordinatorCommand } from "./commands/coordinator";
import { crunchCommand } from "./commands/crunch";
import { cruncherCommand } from "./commands/cruncher";
import { stakingCommand } from "./commands/staking";
import { GlobalConfig } from "./shared/config";
import { applyStyledHelp, helpStyles } from "./shared/help-formatter";
import {
  discoverExtensions,
  findExtension,
  executeExtension,
  formatExtensionList,
  suggestSimilarCommands,
} from "./extensions";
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
  .name("crunch")
  .description("Crunch Protocol CLI")
  .version(version)
  .option("-n, --network <network>", "Solana network to use", "devnet")
  .option("-w, --wallet <path>", "Path to wallet keypair")
  .option("-u, --url <url>", "Custom RPC URL")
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
program.addCommand(coordinatorCommand);
program.addCommand(crunchCommand);
program.addCommand(cruncherCommand);
program.addCommand(stakingCommand);

// Add shared config commands (includes profiles support)
addConfigCommands(program);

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

// Add extensions command
const extensionsCommand = applyStyledHelp(
  new Command("extensions")
    .description("List and manage CLI extensions")
    .addCommand(
      applyStyledHelp(
        new Command("list")
          .description("List all available extensions")
          .action(() => {
            const extensions = discoverExtensions();
            console.log();
            console.log(chalk.bold("Available Extensions:"));
            console.log();
            console.log(formatExtensionList(extensions));

            if (extensions.length === 0) {
              console.log(chalk.dim("  Install extensions via:"));
              console.log(chalk.dim("    npm install -g crunch-<extension>"));
              console.log(chalk.dim("    pip install crunch-cli  (for Python extensions)"));
              console.log();
            }
          })
      )
    )
    .addCommand(
      applyStyledHelp(
        new Command("info")
          .argument("<name>", "Extension name")
          .description("Show information about an extension")
          .action((name: string) => {
            const ext = findExtension(name);
            if (!ext) {
              console.log(chalk.red(`Extension '${name}' not found`));
              process.exit(1);
            }
            console.log();
            console.log(chalk.bold(`Extension: ${ext.name}`));
            console.log(`  ${chalk.dim("Path:")}    ${ext.path}`);
            console.log(`  ${chalk.dim("Source:")}  ${ext.source}`);
            console.log(`  ${chalk.dim("Command:")} crunch ${ext.name} [args...]`);
            console.log();
          })
      )
    )
    .action(() => {
      // Default: list extensions
      const extensions = discoverExtensions();
      console.log();
      console.log(chalk.bold("Available Extensions:"));
      console.log();
      console.log(formatExtensionList(extensions));
    })
);

program.addCommand(extensionsCommand);

// Get list of builtin commands for suggestions
const builtinCommands = program.commands.map((cmd) => cmd.name());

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

/**
 * Git-style extension handling
 *
 * If the first argument looks like a command (not starting with -)
 * and it's not a builtin command, look for a crunch-<command> extension.
 */
async function handleExtensions(): Promise<boolean> {
  const args = process.argv.slice(2);
  if (args.length === 0) return false;

  // Find the first non-option argument (the command)
  let commandIndex = 0;
  for (let i = 0; i < args.length; i++) {
    if (!args[i].startsWith("-")) {
      commandIndex = i;
      break;
    }
    // Skip the value of options that take arguments
    if (["-n", "--network", "-w", "--wallet", "-u", "--url", "-o", "--output", "-c", "--config", "--timeout"].includes(args[i])) {
      i++; // Skip next arg (the value)
    }
  }

  const potentialCommand = args[commandIndex];
  if (!potentialCommand || potentialCommand.startsWith("-")) return false;

  // Check if it's a builtin command
  if (builtinCommands.includes(potentialCommand)) return false;

  // Look for an extension
  const extension = findExtension(potentialCommand);
  if (!extension) return false;

  // Found an extension! Extract global options and pass the rest to the extension
  const globalOpts: string[] = [];
  const extensionArgs: string[] = [];
  let parsingGlobal = true;

  for (let i = 0; i < args.length; i++) {
    if (args[i] === potentialCommand) {
      parsingGlobal = false;
      continue; // Skip the command name itself
    }

    if (parsingGlobal) {
      globalOpts.push(args[i]);
      // Handle options with values
      if (["-n", "--network", "-w", "--wallet", "-u", "--url", "-o", "--output", "-c", "--config", "--timeout"].includes(args[i])) {
        i++;
        if (i < args.length) globalOpts.push(args[i]);
      }
    } else {
      extensionArgs.push(args[i]);
    }
  }

  // Apply global options to config
  const opts = program.opts();
  globalConfig.applyOptions(opts);

  const verbose = args.includes("-v") || args.includes("--verbose");
  const timeoutOpt = args.find((_, i) => args[i - 1] === "--timeout" || args[i - 1] === "-t");
  const timeout = timeoutOpt ? parseInt(timeoutOpt) : undefined;

  if (verbose) {
    console.log(chalk.dim(`[crunch] Delegating to extension: ${extension.name}`));
  }

  try {
    // Pass global options as environment variables for extensions
    const envOverrides: Record<string, string> = {};
    for (let i = 0; i < globalOpts.length; i++) {
      switch (globalOpts[i]) {
        case "-n":
        case "--network":
          envOverrides.CRUNCH_NETWORK = globalOpts[++i] || "";
          break;
        case "-w":
        case "--wallet":
          envOverrides.CRUNCH_WALLET = globalOpts[++i] || "";
          break;
        case "-u":
        case "--url":
          envOverrides.CRUNCH_URL = globalOpts[++i] || "";
          break;
        case "-o":
        case "--output":
          envOverrides.CRUNCH_OUTPUT = globalOpts[++i] || "";
          break;
        case "-v":
        case "--verbose":
          envOverrides.CRUNCH_VERBOSE = "1";
          break;
        case "-q":
        case "--quiet":
          envOverrides.CRUNCH_QUIET = "1";
          break;
        case "--dry-run":
          envOverrides.CRUNCH_DRY_RUN = "1";
          break;
      }
    }

    // Set environment variables for the extension
    Object.assign(process.env, envOverrides);

    const exitCode = await executeExtension(extension, extensionArgs, { verbose, timeout });
    process.exit(exitCode);
  } catch (error) {
    console.error(chalk.red(`Extension error: ${(error as Error).message}`));
    process.exit(1);
  }

  return true;
}

// Try extension handling first
handleExtensions().then((handled) => {
  if (handled) return;

  // Set up custom unknown command handler with suggestions
  program.on("command:*", (operands: string[]) => {
    const unknownCommand = operands[0];

    // Check if there's an extension for this command
    const extension = findExtension(unknownCommand);
    if (extension) {
      // This shouldn't happen as handleExtensions should catch it, but just in case
      console.log(chalk.yellow(`Note: Found extension 'crunch-${unknownCommand}' but failed to execute.`));
    }

    console.error(chalk.red(`\nError: Unknown command '${unknownCommand}'\n`));

    const suggestions = suggestSimilarCommands(unknownCommand, builtinCommands);
    if (suggestions.length > 0) {
      console.log(chalk.yellow("Did you mean:"));
      suggestions.forEach((s) => console.log(`  ${chalk.cyan(`crunch ${s}`)}`));
      console.log();
    }

    console.log(chalk.dim("Run 'crunch --help' to see available commands"));
    console.log(chalk.dim("Run 'crunch extensions list' to see available extensions\n"));

    process.exit(1);
  });

  // Parse command line arguments
  program.parse(process.argv);
});
