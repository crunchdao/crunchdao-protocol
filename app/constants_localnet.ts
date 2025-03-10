import { PublicKey } from "@solana/web3.js";
import { loadKeypair } from "./utils/keys";

export const AUTHORITY_PATH = "./accounts/deploy-keypair.json";
export const AUTHORITY_KEYPAIR = loadKeypair(AUTHORITY_PATH);

export const CRNCH_TOKEN = new PublicKey(
  "7xuuBso1daCzwfLTLZXHconfRM5XrpdjnoqMGJABjZa8",
);
export const USDC_TOKEN = new PublicKey(
  "2tZtnL8SK1S7FGhqbgc6SyMRSKeVxXypRzBSybEG79Et",
);

export const COORDINATOR_PUBKEY = new PublicKey(
  "BDMcR8C3yXVJeW233RPmQarkND7XMcHU7RYunSc6b5w6",
);
export const COORDINATOR_KEYPAIR = loadKeypair("./accounts/coordinator.json");

export const COORDINATOR_KEYPAIR_FOR_STAKING = loadKeypair(
  "./accounts/staking_coordinator.json",
);

export const COORDINATOR_HACKER_KEYPAIR = loadKeypair(
  "./accounts/coordinator-hacker.json",
);

export const USER_HACKER_UNREGISTERED_KEYPAIR = loadKeypair(
  "./accounts/user-unregistered.json",
);

export const USER_PUBKEY = new PublicKey(
  "AKo4w2NtYWBH36DiWvduwLHvM3WvA7wNSmS4QJ3m9adG",
);
export const USER_KEYPAIR = loadKeypair("./accounts/user.json");

export const RPC_NODE = "https://localhost:8899";

export const USER_WITHOUTSOL_KEYPAIR = loadKeypair(
  "./accounts/user-withoutsol.json",
);
