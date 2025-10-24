/**
 * CRUNCH token has 8 decimal places
 */
const CRUNCH_DECIMALS = 8;
const CRUNCH_LAMPORTS_PER_TOKEN = 10 ** CRUNCH_DECIMALS;

/**
 * Format CRUNCH amount from lamports to human-readable string
 * @param lamports - Amount in lamports (smallest unit)
 * @param decimals - Number of decimal places to display (default: 2)
 * @returns Formatted string
 */
export function formatCrunch(lamports: bigint | number, decimals: number = 2): string {
  const amount = Number(lamports) / CRUNCH_LAMPORTS_PER_TOKEN;
  return amount.toFixed(decimals);
}

/**
 * Parse CRUNCH amount from human-readable to lamports
 * @param amount - Human-readable amount
 * @returns Amount in lamports (bigint)
 */
export function parseCrunch(amount: number): bigint {
  return BigInt(Math.floor(amount * CRUNCH_LAMPORTS_PER_TOKEN));
}
