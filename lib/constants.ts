import { PublicKey } from "@solana/web3.js";

/**
 * Solana program IDs that are constant across all networks
 */
export const PROGRAM_IDS = {
  /** SPL Memo Program */
  MEMO: new PublicKey("MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr"),
} as const;