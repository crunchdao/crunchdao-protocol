import { OutputResult, OutputOptions } from './types';

export class OutputFormatter {
  static format(result: OutputResult, options: OutputOptions): string {
    if (options.quiet && result.success) return '';
    
    return JSON.stringify(result, null, options.verbose ? 2 : 0);
  }

  static formatError(error: any): OutputResult {
    return {
      success: false,
      error: {
        code: error.code || 'UNKNOWN_ERROR',
        message: error.message || String(error),
        details: error.stack || error
      },
      metadata: {
        timestamp: new Date().toISOString(),
        command: process.argv.slice(2).join(' ')
      }
    };
  }

  static formatSuccess<T>(data: T, command: string): OutputResult<T> {
    return {
      success: true,
      data,
      metadata: {
        timestamp: new Date().toISOString(),
        command
      }
    };
  }
}