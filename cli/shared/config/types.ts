export interface CrunchConfig {
  network: string;
  wallet: string;
  loglevel: string;
  cruncherFeePayer: string;
  multisigAddress?: string; // Optional multisig address for admin operations
  profiles: Record<string, Partial<CrunchConfig>>;
}