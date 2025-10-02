/**
 * Shortens a Solana address for display purposes
 * @param address - The full Solana address
 * @param prefixLength - Number of characters to show at the start (default: 8)
 * @param suffixLength - Number of characters to show at the end (default: 8)
 * @returns Shortened address in format "12345678...87654321"
 */
export function shortenAddress(
  address: string,
  prefixLength: number = 4,
  suffixLength: number = 4
): string {
  if (address.length <= prefixLength + suffixLength + 3) {
    return address;
  }
  return `${address.slice(0, prefixLength)}...${address.slice(-suffixLength)}`;
}

/**
 * Creates a Solscan explorer URL for a given address and network
 * @param address - The Solana address
 * @param network - The network (mainnet, devnet, localnet)
 * @returns Full Solscan URL
 */
export function getExplorerUrl(address: string, network: string = "mainnet"): string {
  const baseUrl = "https://explorer.solana.com";
  let networkParam = network === "mainnet" ? "" : `?cluster=${network}`;
  if (network === "localnet") {
    networkParam = `?cluster=custom&customUrl=http://localhost:8899`;
  }
  return `${baseUrl}/address/${address}${networkParam}`;
}

/**
 * Creates a Solana Explorer URL for a given transaction signature and network
 * @param txSignature - The transaction signature
 * @param network - The network (mainnet, devnet, localnet)
 * @returns Full Solana Explorer URL for transaction
 */
export function getTransactionExplorerUrl(
  txSignature: string,
  network: string = "mainnet"
): string {
  const baseUrl = "https://explorer.solana.com";
  const networkParam = network === "mainnet" ? "" : `?cluster=${network}`;
  return `${baseUrl}/tx/${txSignature}${networkParam}`;
}
