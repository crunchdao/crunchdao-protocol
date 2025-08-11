export interface OutputResult<T = any> {
  success: boolean;
  data?: T;
  error?: {
    code: string;
    message: string;
    details?: any;
  };
  metadata?: {
    timestamp: string;
    command: string;
    network?: string;
  };
}

export type OutputFormat = 'json' | 'table' | 'csv' | 'yaml';

export interface OutputOptions {
  format: OutputFormat;
  quiet: boolean;
  verbose: boolean;
  exitOnError: boolean;
}