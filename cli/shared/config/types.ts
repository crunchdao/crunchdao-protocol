export interface CrunchConfig {
  network: string;
  wallet: string;
  loglevel: string;
  profiles: Record<string, Partial<CrunchConfig>>;
}