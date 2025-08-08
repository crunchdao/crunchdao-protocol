import { NETWORKS } from "../providers";

// Backend service URLs for each network environment
export const BACKEND_SERVICES = {
  localnet: "http://localhost:3001",
  devnet: "https://api.crunchdao.com", // TODO: Replace with actual devnet backend URL
  mainnet: "https://api-mainnet.crunchdao.com", // TODO: Replace with actual mainnet backend URL
};

export function resolveNetworkEndpoint(network: string): string {
  const endpoint = NETWORKS[network as keyof typeof NETWORKS];
  if (!endpoint) {
    throw new Error(
      `Unknown network: ${network}. Valid networks: ${Object.keys(NETWORKS).join(", ")}`
    );
  }
  return endpoint;
}

export function resolveBackendServiceUrl(network: string): string {
  const backendUrl = BACKEND_SERVICES[network as keyof typeof BACKEND_SERVICES];
  if (!backendUrl) {
    throw new Error(
      `Unknown network: ${network}. Valid networks: ${Object.keys(BACKEND_SERVICES).join(", ")}`
    );
  }
  return backendUrl;
}

export function isValidNetwork(network: string): boolean {
  return network in NETWORKS;
}

export function getAvailableNetworks(): string[] {
  return Object.keys(NETWORKS);
}
