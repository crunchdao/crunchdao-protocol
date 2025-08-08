export interface CrunchConfig {
  network: string;
  wallet: string;
  loglevel: string;
  backendServiceUrl: string;
  profiles: Record<string, Partial<CrunchConfig>>;
}
