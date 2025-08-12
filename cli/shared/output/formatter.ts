import { OutputResult, OutputOptions } from './types';

export class OutputFormatter {
  static format(result: OutputResult, options: OutputOptions): string {
    if (options.quiet && result.success) return '';
    
    return JSON.stringify(result, null, options.verbose ? 2 : 0);
  }

  static formatError(error: any, verbose: boolean = false): OutputResult {
    const errorResult: OutputResult = {
      success: false,
      error: {
        code: error.code || 'UNKNOWN_ERROR',
        message: error.message || String(error),
        details: error.details || (verbose ? error.stack || error : error.message || String(error))
      },
      metadata: {
        timestamp: new Date().toISOString(),
        command: process.argv.slice(2).join(' ')
      }
    };

    // Add original error and full stack trace when verbose is enabled
    if (verbose && error.originalError) {
      errorResult.error.originalError = error.originalError;
    }
    
    if (verbose) {
      // Prioritize original stack trace, fall back to current error stack
      errorResult.error.stackTrace = error.originalStack || error.stack;
    }

    return errorResult;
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