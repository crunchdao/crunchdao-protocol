export interface CrunchConfig {
  url?: string; // Primary RPC URL setting (can be URL or moniker)
  wallet: string;
  loglevel: string;
  output?: string | null; // Output format (json)
  multisigAddress?: string; // Optional multisig address for admin operations
  apiKey?: string; // Tournament API key (admin-cli only)
  profiles: Record<string, Partial<CrunchConfig>>;
}
