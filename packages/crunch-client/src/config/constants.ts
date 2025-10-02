import { PublicKey } from "@solana/web3.js";

/**
 * Solana program IDs that are constant across all networks
 */
export const PROGRAM_IDS = {
  /** SPL Memo Program */
  MEMO: new PublicKey("MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr"),
  /** SPL Token Program */
  TOKEN: new PublicKey("TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"),
} as const;

/**
 * Token decimals
 */
export const TOKEN_DECIMALS = {
  USDC: 6,
} as const;
