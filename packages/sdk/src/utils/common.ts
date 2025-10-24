export const usdcInLowestDenomination = (payoutAmount: number) => payoutAmount * 10 ** 6;

export const usdcInLowestDenominationToNumber = (payoutAmount: number) => payoutAmount / 10 ** 6;

/**
 * Formats a microUSDC amount (lowest denominator) to a human-readable USDC string
 * @param microUsdcAmount Amount in microUSDC (e.g., 1500000 for 1.5 USDC)
 * @param decimals Number of decimal places to show (default: 6)
 * @param showUnit Whether to append " USDC" to the result (default: true)
 * @returns Formatted string (e.g., "1.500000 USDC")
 */
export const formatMicroUsdcToUsdc = (
  microUsdcAmount: number,
  decimals: number = 6,
  showUnit: boolean = true
): string => {
  const usdcAmount = (microUsdcAmount / 10 ** 6).toFixed(decimals);
  return showUnit ? `${usdcAmount} USDC` : usdcAmount;
};

export const isAccountDoesNotExistError = (error: any): boolean => {
  return error instanceof Error && error.message.includes("Account does not exist");
};

/**
 * Cross-platform assertion function that works in both Node.js and browser
 * @param condition - Condition to check
 * @param message - Optional error message
 * @throws Error if condition is falsy
 */
export function assert(condition: unknown, message?: string): asserts condition {
  if (!condition) {
    throw new Error(message || "Assertion failed");
  }
}
