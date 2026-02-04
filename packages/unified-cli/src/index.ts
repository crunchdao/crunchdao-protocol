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
import { applyStyledHelp, helpStyles, formatExample } from './shared/help-formatter';
import { version } from '../package.json';

// ASCII Art Banner
const banner = `
${chalk.dim('   ██████╗██████╗ ██╗   ██╗███╗   ██╗ ██████╗██╗  ██╗')}
${chalk.dim('  ██╔════╝██╔══██╗██║   ██║████╗  ██║██╔════╝██║  ██║')}
${chalk.white('  ██║     ██████╔╝██║   ██║██╔██╗ ██║██║     ███████║')}
${chalk.white('  ██║     ██╔══██╗██║   ██║██║╚██╗██║██║     ██╔══██║')}
${chalk.dim('  ╚██████╗██║  ██║╚██████╔╝██║ ╚████║╚██████╗██║  ██║')}
${chalk.dim('   ╚═════╝╚═╝  ╚═╝ ╚═════╝ ╚═╝  ╚═══╝ ╚═════╝╚═╝  ╚═╝')}

  Crunch Protocol CLI ${chalk.dim('•')} ${chalk.dim(`v${version}`)}
`;

const program = applyStyledHelp(new Command());

// Global configuration setup
const globalConfig = new GlobalConfig();

// Configure main program
program
  .name('crunch')
  .description('Crunch Protocol CLI')
  .version(version)
  .option('-n, --network <network>', 'Solana network to use', 'devnet')
  .option('-w, --wallet <path>', 'Path to wallet keypair')
  .option('-u, --url <url>', 'Custom RPC URL')
  .option('-o, --output <format>', 'Output format (json|table|yaml)', 'table')
  .option('-v, --verbose', 'Show verbose output')
  .option('-q, --quiet', 'Suppress non-essential output')
  .option('-c, --config <path>', 'Path to config file')
  .option('--dry-run', 'Preview without executing')
  .option('--timeout <seconds>', 'Command timeout in seconds', '60')
  .configureHelp({
    sortSubcommands: true,
    subcommandTerm: (cmd) => cmd.name() + ' ' + cmd.usage(),
  })
  .addHelpText('before', banner)
  .addHelpText('after', `
${helpStyles.heading('Getting Started:')}
  ${formatExample('crunch config set network devnet', 'Set network')}
  ${formatExample('crunch config set wallet ~/.config/solana/devnet.json', 'Set wallet')}
  ${formatExample('crunch config show', 'View configuration')}

${helpStyles.heading('Examples:')}
  ${formatExample('crunch staking positions', 'View staking positions')}
  ${formatExample('crunch staking rewards', 'View claimable rewards')}
  ${formatExample('crunch coordinator register "MyCoordinator"', 'Register as coordinator')}

${helpStyles.heading('Documentation:')}
  ${helpStyles.url('https://protocol.crunchdao.com/cli')}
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

// Show help if no command provided (exit cleanly with code 0)
if (!process.argv.slice(2).length) {
  program.outputHelp();
  process.exit(0);
}

// Parse command line arguments
program.parse(process.argv);