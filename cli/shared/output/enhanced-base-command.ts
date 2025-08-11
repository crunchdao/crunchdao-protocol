import { BaseCommand } from '../commands/base-command';
import { OutputHandler } from './handler';
import { OutputOptions } from './types';

export abstract class EnhancedBaseCommand extends BaseCommand {
  protected outputHandler: OutputHandler;

  constructor(options: any) {
    super(options);
    
    const outputOptions: OutputOptions = {
      format: options.format || 'json',
      quiet: options.quiet || false,
      verbose: options.verbose || false,
      exitOnError: true
    };
    
    this.outputHandler = new OutputHandler(outputOptions);
  }

  protected output<T>(data: T, command?: string): void {
    this.outputHandler.output(data, command);
  }

  protected handleError(error: any): never {
    return this.outputHandler.error(error);
  }

  protected success(message: string, data?: any): void {
    this.outputHandler.success(message, data);
  }

  protected warn(message: string, data?: any): void {
    this.outputHandler.warn(message, data);
  }
}