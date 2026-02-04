import { Command, Help } from 'commander';
import chalk from 'chalk';

// Brand colors
const orange = chalk.hex('#eb6924');  // hsl(21, 83%, 53%) - headings
const green = chalk.hex('#0da54f');   // hsl(146, 85%, 35%) - success
const lightOrange = chalk.hex('#fad2ba'); // very light orange for commands/flags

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
  let lines = text.split('\n');
  
  // Remove the "help [command]" line from Commands section
  lines = lines.filter(line => !line.match(/^\s+help\s+.*display help for command/i));
  
  // Clean up [options] and [command], and remove option argument placeholders
  lines = lines.map(line => {
    let processed = line
      .replace(/\[options\]/g, '')
      .replace(/\[command\]/g, '')
      .replace(/\s+$/, '');
    
    // Remove <arg> from option lines
    if (/^\s+--?/.test(processed)) {
      processed = processed.replace(/(--[\w-]+)\s+<[\w-]+>/g, '$1');
    }
    
    return processed;
  });
  
  // Second pass: calculate column widths for alignment
  const COLUMN_WIDTH = 22; // Fixed column width for terms
  
  // Third pass: apply styling and fix alignment
  const processedLines = lines.map(line => {
    let processed = line;
    
    // Style section headers
    processed = processed
      .replace(/^(Usage:)/, orange.bold('$1'))
      .replace(/^(Options:)/, orange.bold('$1'))
      .replace(/^(Commands:)/, orange.bold('$1'))
      .replace(/^(Arguments:)/, orange.bold('$1'));
    
    // Style and align option lines
    const optionMatch = processed.match(/^(\s+)((-\w),\s+(--[\w-]+)|(--[\w-]+)|(-\w))(\s+)(.*)$/);
    if (optionMatch) {
      const [, indent, fullFlags, shortFlag, longFlag, longOnly, shortOnly, , desc] = optionMatch;
      let styledFlags: string;
      let flagsLength: number;
      
      if (shortFlag && longFlag) {
        // -n, --network format
        styledFlags = lightOrange(shortFlag) + ', ' + lightOrange(longFlag);
        flagsLength = shortFlag.length + 2 + longFlag.length;
      } else if (longOnly) {
        // --dry-run format
        styledFlags = lightOrange(longOnly);
        flagsLength = longOnly.length;
      } else if (shortOnly) {
        // -h format
        styledFlags = lightOrange(shortOnly);
        flagsLength = shortOnly.length;
      } else {
        styledFlags = fullFlags;
        flagsLength = fullFlags.length;
      }
      
      const padding = Math.max(2, COLUMN_WIDTH - flagsLength);
      processed = indent + styledFlags + ' '.repeat(padding) + desc;
    }
    
    // Style and align command lines (2 spaces indent, then command name)
    const cmdMatch = processed.match(/^(  )([\w-]+)((?:\s+<[\w-]+>)*)(\s+)(.*)$/);
    if (cmdMatch) {
      const [, indent, name, args, , desc] = cmdMatch;
      const styledName = lightOrange(name);
      const styledArgs = args ? args.replace(/<([\w-]+)>/g, green('<$1>')) : '';
      const termLength = name.length + (args ? args.length : 0);
      const padding = Math.max(2, COLUMN_WIDTH - termLength);
      processed = indent + styledName + styledArgs + ' '.repeat(padding) + desc;
    }
    
    // Style remaining argument placeholders
    processed = processed.replace(/<([\w-]+)>/g, green('<$1>'));
    
    return processed;
  });
  
  return processedLines.join('\n');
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
  const styledCommand = command
    .replace(/^(crunch\s+)([\w-]+)(\s+)([\w-]+)?(.*)$/, (_, crunch, cmd, sp1, subcmd, rest) => {
      let result = chalk.dim('$') + ' ' + crunch + lightOrange(cmd);
      if (subcmd) {
        result += sp1 + lightOrange(subcmd);
      }
      if (rest) {
        // Style arguments and values in the rest
        const styledRest = rest
          .replace(/<([\w-]+)>/g, chalk.green('<$1>'))
          .replace(/\[([\w-]+)\]/g, chalk.dim('[$1]'))
          .replace(/"([^"]+)"/g, chalk.yellow('"$1"'));
        result += styledRest;
      }
      return result;
    });

  if (comment) {
    return chalk.dim('# ' + comment) + '\n  ' + styledCommand;
  }
  return styledCommand;
}
