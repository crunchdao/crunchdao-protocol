import chalk from 'chalk';
import ora from 'ora';
import { GlobalConfig } from './config';

export type CommandHandler<T extends any[] = any[]> = (
  ...args: [...T, any, GlobalConfig]
) => Promise<void>;

/**
 * Wraps command handlers with common error handling and loading indicators
 * 
 * Commander.js action callbacks receive: (...commandArgs, options, command)
 * - For commands with arguments: (arg1, arg2, ..., options, command)
 * - For commands without arguments: (options, command)
 * 
 * We extract the options and pass a GlobalConfig as the last argument to the handler.
 */
export function handleCommand<T extends any[]>(
  handler: CommandHandler<T>
): (...args: any[]) => Promise<void> {
  return async (...args: any[]) => {
    const globalConfig = new GlobalConfig();
    
    // Commander passes: (...commandArgs, options, command)
    // The last argument is always the Command object
    // The second-to-last is always the options object
    const command = args[args.length - 1];
    const options = args.length > 1 ? args[args.length - 2] : {};
    const commandArgs = args.slice(0, Math.max(0, args.length - 2));
    
    // Apply any runtime options (from parent command or current command)
    const parentOpts = command?.parent?.opts?.() || {};
    const currentOpts = typeof options === 'object' && options !== null ? options : {};
    globalConfig.applyOptions({ ...parentOpts, ...currentOpts });
    
    let spinner: ora.Ora | undefined;
    
    try {
      // Validate configuration
      const errors = globalConfig.validate();
      if (errors.length > 0) {
        console.error(chalk.red('Configuration errors:'));
        errors.forEach(error => console.error(chalk.red(`  • ${error}`)));
        process.exit(1);
      }
      
      // Show loading spinner unless quiet mode
      if (!globalConfig.verbose && globalConfig.outputFormat !== 'json') {
        spinner = ora('Processing...').start();
      }
      
      // Execute the command with: (...commandArgs, options, globalConfig)
      await handler(...commandArgs, options, globalConfig);
      
      if (spinner) {
        spinner.succeed();
      }
      
    } catch (error) {
      if (spinner) {
        spinner.fail();
      }
      
      console.error(chalk.red('Error:'), error instanceof Error ? error.message : String(error));
      
      if (globalConfig.verbose && error instanceof Error) {
        console.error(chalk.dim('Stack trace:'));
        console.error(chalk.dim(error.stack));
      }
      
      // Exit with error code
      process.exit(1);
    }
  };
}

/**
 * Executes a command in dry-run mode
 */
export function dryRun(description: string, globalConfig: GlobalConfig): void {
  if (globalConfig.outputFormat === 'json') {
    console.log(JSON.stringify({ 
      action: 'dry-run', 
      description,
      timestamp: new Date().toISOString()
    }));
  } else {
    console.log(chalk.blue('🔍 Dry Run:'), description);
  }
}

/**
 * Logs verbose information
 */
export function verboseLog(message: string, globalConfig: GlobalConfig): void {
  if (globalConfig.verbose) {
    console.log(chalk.dim(`[DEBUG] ${message}`));
  }
}