import chalk from 'chalk';
import ora from 'ora';
import { GlobalConfig } from './config';

export type CommandHandler<T extends any[] = any[]> = (
  ...args: [...T, any, GlobalConfig]
) => Promise<void>;

/**
 * Wraps command handlers with common error handling and loading indicators
 */
export function handleCommand<T extends any[]>(
  handler: CommandHandler<T>
): (...args: [...T, any]) => Promise<void> {
  return async (...args: [...T, any]) => {
    const globalConfig = new GlobalConfig();
    const options = args[args.length - 1];
    
    // Apply any runtime options
    globalConfig.applyOptions(options.parent?.opts() || {});
    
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
      
      // Execute the command
      await handler(...args, globalConfig);
      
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