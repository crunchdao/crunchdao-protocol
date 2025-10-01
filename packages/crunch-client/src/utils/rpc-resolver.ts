/**
 * RPC URL resolver that matches Solana CLI behavior
 * Supports both network monikers and custom RPC URLs
 */

export const RPC_URLS = {
  // Full network names
  'mainnet-beta': 'https://api.mainnet-beta.solana.com',
  'testnet': 'https://api.testnet.solana.com', 
  'devnet': 'https://api.devnet.solana.com',
  'localhost': 'http://127.0.0.1:8899',
  
  // Short aliases (first letter)
  'm': 'https://api.mainnet-beta.solana.com',
  't': 'https://api.testnet.solana.com',
  'd': 'https://api.devnet.solana.com', 
  'l': 'http://127.0.0.1:8899',
  
  // Legacy compatibility 
  'mainnet': 'https://api.mainnet-beta.solana.com',
  'localnet': 'http://127.0.0.1:8899',
};

/**
 * Resolves a URL or moniker to a full RPC endpoint
 * @param urlOrMoniker - Can be a full URL, network moniker, or single letter
 * @returns The resolved RPC URL
 */
export function resolveRpcUrl(urlOrMoniker: string): string {
  if (!urlOrMoniker) {
    return RPC_URLS['mainnet-beta'];
  }

  // If it's already a URL (starts with http), return as-is
  if (urlOrMoniker.startsWith('http://') || urlOrMoniker.startsWith('https://')) {
    return urlOrMoniker;
  }

  // Convert to lowercase for case-insensitive matching
  const normalized = urlOrMoniker.toLowerCase();
  
  // Check if it's a known moniker
  if (normalized in RPC_URLS) {
    return RPC_URLS[normalized as keyof typeof RPC_URLS];
  }

  // If not recognized, treat as custom URL and add https if needed
  if (!urlOrMoniker.includes('://')) {
    return `https://${urlOrMoniker}`;
  }

  return urlOrMoniker;
}

/**
 * Gets the network name from a URL or moniker for display purposes
 * @param urlOrMoniker - The URL or moniker
 * @returns Network name for display (mainnet, devnet, testnet, localhost, or custom)
 */
export function getNetworkFromUrl(urlOrMoniker: string): string {
  if (!urlOrMoniker) {
    return 'mainnet';
  }

  const normalized = urlOrMoniker.toLowerCase();
  
  // Check direct moniker matches
  if (normalized === 'mainnet-beta' || normalized === 'mainnet' || normalized === 'm') {
    return 'mainnet';
  }
  if (normalized === 'devnet' || normalized === 'd') {
    return 'devnet';
  }
  if (normalized === 'testnet' || normalized === 't') {
    return 'testnet';
  }
  if (normalized === 'localhost' || normalized === 'localnet' || normalized === 'l') {
    return 'localnet';
  }

  // Check if URL contains network indicators
  if (urlOrMoniker.includes('mainnet')) {
    return 'mainnet';
  }
  if (urlOrMoniker.includes('devnet')) {
    return 'devnet';
  }
  if (urlOrMoniker.includes('testnet')) {
    return 'testnet';
  }
  if (urlOrMoniker.includes('localhost') || urlOrMoniker.includes('127.0.0.1')) {
    return 'localnet';
  }

  // Default to mainnet for custom URLs
  return 'mainnet';
}

/**
 * Gets available RPC monikers for help text
 */
export function getAvailableRpcMonikers(): string[] {
  return ['mainnet-beta (m)', 'devnet (d)', 'testnet (t)', 'localhost (l)'];
}

/**
 * Validates if a URL looks like a valid RPC endpoint
 * @param url - The URL to validate
 * @returns True if it looks like a valid RPC URL
 */
export function isValidRpcUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}