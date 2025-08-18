export interface CrunchConfig {
  url?: string; // Primary RPC URL setting (can be URL or moniker)
  wallet: string;
  loglevel: string;
  multisigAddress?: string; // Optional multisig address for admin operations
  profiles: Record<string, Partial<CrunchConfig>>;
}