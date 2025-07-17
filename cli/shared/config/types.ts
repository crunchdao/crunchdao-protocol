export interface CrunchConfig {
  network: string;
  wallet: string;
  loglevel: string;
  cruncherFeePayer: string;
  profiles: Record<string, Partial<CrunchConfig>>;
}
