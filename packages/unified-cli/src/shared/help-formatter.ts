import { Command } from "commander";
import chalk from "chalk";

// Brand colors
const orange = chalk.hex("#eb6924"); // hsl(21, 83%, 53%) - headings
const green = chalk.hex("#0da54f"); // hsl(146, 85%, 35%) - success
const lightOrange = chalk.hex("#fad2ba"); // very light orange for commands/flags

// Export colors for use in other modules
export const colors = {
  orange,
  green,
  lightOrange,
  success: green,
  heading: orange,
  command: lightOrange,
};

/**
 * Help configuration
 */
const helpConfig = {
  helpWidth: 100,
  sortSubcommands: true,
  // Only show command name without arguments for cleaner alignment
  subcommandTerm: (cmd: Command) => cmd.name(),
};

/**
 * Apply styled help to a command - post-processes the help output
 */
export function applyStyledHelp(cmd: Command): Command {
  // Apply help config to this command
  cmd.configureHelp(helpConfig);

  // Store original helpInformation method
  const originalHelpInformation = cmd.helpInformation.bind(cmd);

  // Override helpInformation to apply styling
  cmd.helpInformation = () => {
    const helpText = originalHelpInformation();
    return styleHelpText(helpText);
  };

  return cmd;
}

/**
 * Style the help text output
 */
function styleHelpText(text: string): string {
  // First pass: collect data and clean up
  let lines = text.split("\n");

  // Remove the "help [command]" line from Commands section
  lines = lines.filter((line) => !line.match(/^\s+help\s+.*display help for command/i));

  // Clean up [options] and [command], and remove option argument placeholders
  lines = lines.map((line) => {
    let processed = line
      .replace(/\[options\]/g, "")
      .replace(/\[command\]/g, "")
      .replace(/\s+$/, "");

    // Remove <arg> from option lines
    if (/^\s+--?/.test(processed)) {
      processed = processed.replace(/(--[\w-]+)\s+<[\w-]+>/g, "$1");
    }

    return processed;
  });

  // Fixed column width for aligning descriptions
  const COLUMN_WIDTH = 24;

  // Process each line for styling and alignment
  const processedLines = lines.map((line) => {
    let processed = line;

    // Style section headers
    processed = processed
      .replace(/^(Usage:)/, orange.bold("$1"))
      .replace(/^(Options:)/, orange.bold("$1"))
      .replace(/^(Commands:)/, orange.bold("$1"))
      .replace(/^(Arguments:)/, orange.bold("$1"));

    // Style and align option lines
    const optionMatch = processed.match(/^(\s+)((-\w),\s+(--[\w-]+)|(--[\w-]+)|(-\w))(\s+)(.*)$/);
    if (optionMatch) {
      const [, indent, fullFlags, shortFlag, longFlag, longOnly, shortOnly, , desc] = optionMatch;
      let styledFlags: string;
      let flagsLength: number;

      if (shortFlag && longFlag) {
        styledFlags = lightOrange(shortFlag) + ", " + lightOrange(longFlag);
        flagsLength = shortFlag.length + 2 + longFlag.length;
      } else if (longOnly) {
        styledFlags = lightOrange(longOnly);
        flagsLength = longOnly.length;
      } else if (shortOnly) {
        styledFlags = lightOrange(shortOnly);
        flagsLength = shortOnly.length;
      } else {
        styledFlags = fullFlags;
        flagsLength = fullFlags.length;
      }

      const padding = Math.max(2, COLUMN_WIDTH - flagsLength);
      processed = indent + styledFlags + " ".repeat(padding) + desc;
    }

    // Style and align command lines - match command name followed by any args and description
    // Pattern: 2-space indent, command-name, optional args (<arg> or [arg]), whitespace, description
    const cmdMatch = processed.match(
      /^( {2})([\w-]+)((?:\s+(?:<[\w-]+>|\[[\w-]+\]))*)(\s{2,})(.+)$/
    );
    if (cmdMatch) {
      const [, indent, name, args, , desc] = cmdMatch;
      const styledName = lightOrange(name);
      // Style both required <arg> and optional [arg]
      const styledArgs = args
        ? args.replace(/<([\w-]+)>/g, green("<$1>")).replace(/\[([\w-]+)\]/g, chalk.dim("[$1]"))
        : "";

      // Calculate visible length (without ANSI codes)
      const termLength = name.length + args.length;
      const padding = Math.max(2, COLUMN_WIDTH - termLength);
      processed = indent + styledName + styledArgs + " ".repeat(padding) + desc;
    }

    // Style remaining argument placeholders
    processed = processed.replace(/<([\w-]+)>/g, green("<$1>"));
    processed = processed.replace(/\[([\w-]+)\]/g, chalk.dim("[$1]"));

    return processed;
  });

  return processedLines.join("\n");
}

/**
 * Create styled section headers for custom help text
 */
export const helpStyles = {
  heading: (text: string) => orange.bold(text),
  command: (text: string) => lightOrange(text),
  argument: (text: string) => green(text),
  option: (text: string) => lightOrange(text),
  description: (text: string) => chalk.dim(text),
  example: (text: string) => text,
  comment: (text: string) => chalk.dim(text),
  url: (text: string) => chalk.underline(text),
  success: (text: string) => green(text),
};

/**
 * Format an example command for help text
 */
export function formatExample(command: string, comment?: string): string {
  // Style the command parts
  const styledCommand = command.replace(
    /^(crunch\s+)([\w-]+)(\s+)([\w-]+)?(.*)$/,
    (_, crunch, cmd, sp1, subcmd, rest) => {
      let result = chalk.dim("$") + " " + crunch + lightOrange(cmd);
      if (subcmd) {
        result += sp1 + lightOrange(subcmd);
      }
      if (rest) {
        // Style arguments and values in the rest
        const styledRest = rest
          .replace(/<([\w-]+)>/g, chalk.green("<$1>"))
          .replace(/\[([\w-]+)\]/g, chalk.dim("[$1]"))
          .replace(/"([^"]+)"/g, chalk.yellow('"$1"'));
        result += styledRest;
      }
      return result;
    }
  );

  if (comment) {
    return chalk.dim("# " + comment) + "\n  " + styledCommand;
  }
  return styledCommand;
}

/**
 * Add global options to a command so they appear in help
 * These options are parsed from the parent but need to be defined
 * on subcommands to show up in their help output
 */
export function addGlobalOptions(cmd: Command): Command {
  return cmd
    .option("-n, --network <network>", "Solana network to use", "devnet")
    .option("-w, --wallet <path>", "Path to wallet keypair")
    .option("-u, --url <url>", "Custom RPC URL")
    .option("-m, --multisig <address>", "Squads multisig address")
    .option("-o, --output <format>", "Output format (json|table|yaml)", "table")
    .option("-v, --verbose", "Show verbose output")
    .option("-q, --quiet", "Suppress non-essential output")
    .helpOption("-h, --help", "Display help for command");
}

/**
 * Recursively add global options to all subcommands so they
 * appear in each subcommand's --help output.
 */
export function propagateGlobalOptions(cmd: Command): Command {
  for (const sub of cmd.commands) {
    addGlobalOptions(sub);
    propagateGlobalOptions(sub);
  }
  return cmd;
}
