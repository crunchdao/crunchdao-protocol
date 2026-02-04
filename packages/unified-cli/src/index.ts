#!/usr/bin/env node

import { Command } from 'commander';
import chalk from 'chalk';
import { adminCommand } from './commands/admin';
import { coordinatorCommand } from './commands/coordinator';
import { cruncherCommand } from './commands/cruncher';
import { stakingCommand } from './commands/staking';
import { competitionCommand } from './commands/competition';
import { governanceCommand } from './commands/governance';
import { tokenCommand } from './commands/token';
import { configCommand } from './commands/config';
import { GlobalConfig } from './shared/config';
import { version } from '../package.json';

const program = new Command();

// Global configuration setup
const globalConfig = new GlobalConfig();

// Configure main program
program
  .name('crunch')
  .description('CrunchDAO Protocol CLI')
  .version(version)
  .option('-n, --network <network>', 'Solana network (mainnet-beta|testnet|devnet|localhost)', 'devnet')
  .option('-w, --wallet <path>', 'Path to wallet keypair file')
  .option('-u, --url <url>', 'Custom RPC URL (overrides network)')
  .option('-o, --output <format>', 'Output format (json|table|yaml)', 'table')
  .option('-v, --verbose', 'Enable verbose logging')
  .option('-q, --quiet', 'Suppress non-error output')
  .option('-c, --config <path>', 'Path to config file')
  .option('--dry-run', 'Show what would be executed without running')
  .option('--timeout <seconds>', 'Command timeout in seconds', '60')
  .configureHelp({
    sortSubcommands: true,
    subcommandTerm: (cmd) => cmd.name() + ' ' + cmd.usage(),
  })
  .addHelpText('after', `
${chalk.bold('GETTING STARTED:')}
  # Configure your environment
  crunch config set network devnet
  crunch config set wallet ~/.config/solana/devnet.json
  
  # Check your setup
  crunch config show
  
  # Register as a coordinator
  crunch coordinator register "MyCoordinator"
  
  # Or register as a cruncher  
  crunch cruncher register <coordinator-address> "MyBot"

${chalk.bold('EXAMPLES:')}
  crunch competition list
  crunch staking positions
  crunch cruncher model list "DataSci2024"

${chalk.bold('DOCUMENTATION:')}
  https://docs.crunchdao.com/cli
`);

// Hook to apply global options to all commands
program.hook('preAction', (thisCommand) => {
  const opts = thisCommand.opts();
  globalConfig.applyOptions(opts);
});

// Add command groups
program.addCommand(adminCommand);
program.addCommand(coordinatorCommand);
program.addCommand(cruncherCommand);
program.addCommand(stakingCommand);
program.addCommand(competitionCommand);
program.addCommand(governanceCommand);
program.addCommand(tokenCommand);
program.addCommand(configCommand);

// Handle errors gracefully
process.on('uncaughtException', (error) => {
  console.error(chalk.red('Error:'), error.message);
  if (globalConfig.verbose) {
    console.error(error.stack);
  }
  process.exit(1);
});

process.on('unhandledRejection', (reason, promise) => {
  console.error(chalk.red('Unhandled Rejection at:'), promise, chalk.red('reason:'), reason);
  process.exit(1);
});

// Parse command line arguments
program.parse(process.argv);

// Show help if no command provided
if (!process.argv.slice(2).length) {
  program.outputHelp();
}