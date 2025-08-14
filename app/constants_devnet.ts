import { PublicKey } from "@solana/web3.js";
import { loadKeypair } from "./utils/keys";
export const AUTHORITY_PATH = "./accounts/deploy-keypair.json";
export const AUTHORITY_KEYPAIR = loadKeypair(AUTHORITY_PATH);

export const MULTISIG_AUTHORITY = new PublicKey("3SHcgiWakTgqbSR7GjvGjC1CmvEfDsreHRvvJjNCmW3E");

// DkYwuEdYbadFCgxbBBiRJWTidvKv5sfzjJpf8VR3wwAL = Mulstisig account
// CfXdyjEe8uRwxYfuPbpYjUCRMENgxC67GFhGCKaiprnQ = multisig wallet (phil)
// FJy77e8XftjGwczuXgHk9FfTmnx4RJkjEXcoaRY5WXzA = vault

// Buffer: 7PrCDzm6uyd1wJKZQbS58QrvHmdmfYDjRwS78xzzdPMj

export const CRNCH_TOKEN = new PublicKey(
  "C4L4irVHGyuj9KvqaeuFwq6cVmkDw473RwGobM9cnfvC" // https://solana.fm/address/C4L4irVHGyuj9KvqaeuFwq6cVmkDw473RwGobM9cnfvC?cluster=devnet-alpha
);

export const USDC_TOKEN = new PublicKey("B9yyYFe3S6i2LVrZeEpXtyVVMUr4vzrQquzzb7pLsNhy");

export const RPC_NODE =
  "https://devnet.helius-rpc.com/?api-key=4d96182e-e611-482d-b8dc-c29b19dc8f7a";
