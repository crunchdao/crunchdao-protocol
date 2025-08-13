import { NETWORKS } from "../providers";

// Multisig addresses for each network environment
export const MULTISIG_ADDRESSES = {
  localnet: process.env.LOCALNET_MULTISIG || null, // Optional for local testing
  devnet: process.env.DEVNET_MULTISIG || null,     // Your devnet multisig
  mainnet: process.env.MAINNET_MULTISIG || null,   // Your production multisig
};

export function resolveNetworkEndpoint(network: string): string {
  const endpoint = NETWORKS[network as keyof typeof NETWORKS];
  if (!endpoint) {
    throw new Error(`Unknown network: ${network}. Valid networks: ${Object.keys(NETWORKS).join(', ')}`);
  }
  return endpoint;
}

export function isValidNetwork(network: string): boolean {
  return network in NETWORKS;
}

export function getAvailableNetworks(): string[] {
  return Object.keys(NETWORKS);
}

export function resolveMultisigAddress(network: string): string | null {
  return MULTISIG_ADDRESSES[network as keyof typeof MULTISIG_ADDRESSES] || null;
}