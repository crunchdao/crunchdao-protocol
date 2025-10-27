/**
 * CRUNCH token has 8 decimal places
 */
// TODO: Change CRUNCH_DECIMALS to 6 (see PR description: "All CRNCH amounts properly formatted with 8 decimals, but this should go to 6 very soon.")
const CRUNCH_DECIMALS = 8;
const CRUNCH_LAMPORTS_PER_TOKEN = 10 ** CRUNCH_DECIMALS;

/**
 * Format CRUNCH amount from lamports to human-readable string
 * @param lamports - Amount in lamports (smallest unit)
 * @param decimals - Number of decimal places to display (default: 2)
 * @param useThousandsSeparator - Whether to use thousands separator (default: true)
 * @returns Formatted string with dot as decimal separator
 */
export function formatCrunch(
  lamports: bigint | number,
  decimals: number = 2,
  useThousandsSeparator: boolean = true
): string {
  const amount = Number(lamports) / CRUNCH_LAMPORTS_PER_TOKEN;

  if (useThousandsSeparator) {
    // Use Intl.NumberFormat with explicit locale to ensure "." as decimal separator
    // We use 'en-US' to guarantee dot notation regardless of system locale
    return new Intl.NumberFormat("en-US", {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    }).format(amount);
  }

  // For non-separator version, use toFixed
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

/**
 * Get the number of decimals for CRUNCH token
 */
export function getCrunchDecimals(): number {
  return CRUNCH_DECIMALS;
}

/**
 * Get the lamports per CRUNCH token
 */
export function getCrunchLamportsPerToken(): number {
  return CRUNCH_LAMPORTS_PER_TOKEN;
}
