export interface OutputResult<T = any> {
  success: boolean;
  data?: T;
  error?: {
    code: string;
    message: string;
    details?: any;
    originalError?: string;
    stackTrace?: string;
  };
  metadata?: {
    timestamp: string;
    command: string;
    network?: string;
  };
}

export type OutputFormat = "json" | "human";

export interface OutputOptions {
  format: OutputFormat;
  quiet: boolean;
  verbose: boolean;
  exitOnError: boolean;
}
